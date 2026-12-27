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
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
    create function auth.uid() returns uuid language sql stable as $$
      select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid
    $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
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
