import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { addBoard, addUser, createDatabase, queryAs, runFiles, sqlFiles } from './database.js'

const TABLES = ['boards', 'lists', 'cards', 'labels', 'card_labels', 'checklist_items']
const DENIED = /row-level security|permission denied/

async function countRows(db) {
  const counts = {}
  for (const table of TABLES) {
    counts[table] = (await db.query(`select count(*)::int as n from ${table}`)).rows[0].n
  }
  return counts
}

let db, owner, stranger, mine, theirs

before(async () => {
  db = await createDatabase()
  owner = await addUser(db, 'owner@example.com')
  stranger = await addUser(db, 'stranger@example.com')
  mine = await addBoard(db, owner)
  theirs = await addBoard(db, stranger)
})

test('every table has row level security switched on', async () => {
  const { rows } = await db.query(
    "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
  )
  assert.deepEqual(rows, [])
})

for (const table of TABLES) {
  test(`${table}: people see only their own, and logged-out visitors see nothing`, async () => {
    assert.equal((await queryAs(db, owner, `select * from ${table}`)).length, 1)
    await assert.rejects(queryAs(db, null, `select * from ${table}`), DENIED)
  })

  test(`${table}: a stranger's rows can't be deleted`, async () => {
    const rows = await queryAs(
      db, owner, `delete from ${table} where user_id = $1 returning user_id`, [stranger],
    )
    assert.equal(rows.length, 0)
  })
}

test("a stranger's rows can't be changed", async () => {
  const changes = [
    ["update boards set title = 'x' where id = $1 returning id", theirs.board],
    ["update lists set title = 'x' where id = $1 returning id", theirs.list],
    ["update cards set title = 'x' where id = $1 returning id", theirs.card],
    ['update checklist_items set done = true where id = $1 returning id', theirs.item],
  ]
  for (const [sql, id] of changes) assert.equal((await queryAs(db, owner, sql, [id])).length, 0)
})

test("nothing can be added to a stranger's board", async () => {
  const inserts = [
    ["insert into lists (board_id, title, position) values ($1, 'x', 1)", [theirs.board]],
    ["insert into cards (list_id, title, position) values ($1, 'x', 1)", [theirs.list]],
    ["insert into labels (board_id, name, color) values ($1, 'x', 'red')", [theirs.board]],
    ["insert into checklist_items (card_id, title, position) values ($1, 'x', 1)", [theirs.card]],
    ['insert into card_labels (card_id, label_id) values ($1, $2)', [theirs.card, mine.label]],
    ['insert into card_labels (card_id, label_id) values ($1, $2)', [mine.card, theirs.label]],
  ]
  for (const [sql, params] of inserts) await assert.rejects(queryAs(db, owner, sql, params), DENIED)
  await assert.rejects(
    queryAs(db, owner, 'update cards set list_id = $1 where id = $2', [theirs.list, mine.card]),
    /within their own board/,
  )
})

test('nobody can choose who owns a row', async () => {
  for (const table of TABLES) {
    await assert.rejects(queryAs(db, owner, `update ${table} set user_id = $1`, [stranger]), DENIED)
  }
})

test("deleting an account keeps their work on other people's boards", async () => {
  const db = await createDatabase()
  const owner = await addUser(db, 'owner@example.com')
  const helper = await addUser(db, 'helper@example.com')
  await addBoard(db, owner)
  await addBoard(db, helper)
  // Pretend the helper made everything on the owner's board.
  for (const table of TABLES.slice(1)) await db.query(`update ${table} set user_id = $1`, [helper])

  await db.query('delete from auth.users where id = $1', [helper])
  for (const count of Object.values(await countRows(db))) assert.equal(count, 1)

  await db.query('delete from auth.users where id = $1', [owner])
  for (const count of Object.values(await countRows(db))) assert.equal(count, 0)
})

test('upgrading from Level 1 keeps every row', async () => {
  const levelOne = sqlFiles.filter((name) => name < '07')
  const db = await createDatabase(levelOne)
  const owner = await addUser(db, 'owner@example.com')
  await addBoard(db, owner)
  await addBoard(db, owner)
  const dump = async () => {
    const rows = {}
    for (const table of TABLES) rows[table] = await queryAs(db, owner, `select * from ${table} order by 1, 2`)
    return rows
  }
  const before = await dump()
  await runFiles(db, sqlFiles.filter((name) => name >= '07'))
  const after = await dump()
  for (const table of TABLES) {
    assert.equal(after[table].length, 2)
    // Later steps may add columns, but must not change what was there.
    after[table].forEach((row, i) => assert.deepEqual({ ...row, ...before[table][i] }, row))
  }
})
