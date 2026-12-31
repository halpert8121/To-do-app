// A temporary Postgres database for the tests. It never touches the real one.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'

const FOLDER = new URL('../supabase/', import.meta.url)
export const sqlFiles = readdirSync(FOLDER).filter((name) => name.endsWith('.sql')).sort()

export async function createDatabase(files = sqlFiles) {
  const db = new PGlite()
  // The parts of Supabase that our SQL relies on.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique,
      email_confirmed_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$
      select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid
    $$;
    grant usage on schema auth, public to anon, authenticated;
    create schema realtime;
    create table realtime.messages (
      topic text, extension text, event text, payload jsonb, private boolean
    );
    alter table realtime.messages enable row level security;
    create function realtime.topic() returns text language sql stable as $$
      select current_setting('realtime.topic', true)
    $$;
    create function realtime.send(payload jsonb, event text, topic text, private boolean default true)
    returns void language sql as $$
      insert into realtime.messages (topic, extension, event, payload, private)
      values (topic, 'broadcast', event, payload, private)
    $$;
    grant usage on schema realtime to anon, authenticated;
    grant select, insert on realtime.messages to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
  `)
  await runFiles(db, files)
  return db
}

export async function runFiles(db, files) {
  for (const file of files) await db.exec(readFileSync(new URL(file, FOLDER), 'utf8'))
}

export async function addUser(db, email) {
  const { rows } = await db.query('insert into auth.users (email) values ($1) returning id', [email])
  return rows[0].id
}

// Runs one query the way the app would: as a logged-in user, or logged out if userId is null.
export function queryAs(db, userId, sql, params = []) {
  return db.transaction(async (tx) => {
    const claims = userId ? JSON.stringify({ sub: userId }) : ''
    await tx.query("select set_config('request.jwt.claims', $1, true)", [claims])
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
    return (await tx.query(sql, params)).rows
  })
}

// Tries a query as a user and undoes it. True means it was allowed and reached at least one row.
export async function canDo(db, userId, sql, params = []) {
  let rows
  try {
    await db.transaction(async (tx) => {
      const claims = userId ? JSON.stringify({ sub: userId }) : ''
      await tx.query("select set_config('request.jwt.claims', $1, true)", [claims])
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
      rows = (await tx.query(sql, params)).rows
      await tx.rollback()
    })
  } catch (error) {
    // 42501 is "not allowed". Anything else is a mistake in the test or a broken rule.
    if (error.code === '42501') return false
    throw error
  }
  return rows.length > 0
}

// Makes a board with one of everything on it, the way the app does.
export async function addBoard(db, userId) {
  const insert = async (sql, params) => (await queryAs(db, userId, sql, params))[0].id
  const board = await insert("insert into boards (title) values ('Board') returning id")
  const list = await insert(
    "insert into lists (board_id, title, position) values ($1, 'List', 1) returning id",
    [board],
  )
  const card = await insert(
    "insert into cards (list_id, title, position) values ($1, 'Card', 1) returning id",
    [list],
  )
  const label = await insert(
    "insert into labels (board_id, name, color) values ($1, 'Label', 'red') returning id",
    [board],
  )
  await queryAs(db, userId, 'insert into card_labels (card_id, label_id) values ($1, $2)', [card, label])
  const item = await insert(
    "insert into checklist_items (card_id, title, position) values ($1, 'Item', 1) returning id",
    [card],
  )
  return { board, list, card, label, item }
}
