import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { addBoard, addUser, canDo, createDatabase, queryAs } from './database.js'

const REMOVE = 'delete from board_members where board_id = $1 and user_id = $2 returning role'
const SET_ROLE = 'update board_members set role = $3 where board_id = $1 and user_id = $2 returning role'

let db, users, board

beforeEach(async () => {
  if (!db) {
    db = await createDatabase()
    users = { visitor: null }
    for (const name of ['owner', 'editor', 'viewer', 'stranger']) {
      users[name] = await addUser(db, `${name}@example.com`)
    }
  }
  await db.exec('delete from boards')
  board = (await addBoard(db, users.owner)).board
  for (const role of ['editor', 'viewer']) {
    await db.query('insert into board_members (board_id, user_id, role) values ($1, $2, $3)', [board, users[role], role])
  }
})

test('members see everyone on the board; others see nobody', async () => {
  const sql = 'select email, role from board_people($1)'
  for (const name of ['owner', 'editor', 'viewer']) {
    assert.deepEqual(await queryAs(db, users[name], sql, [board]), [
      { email: 'owner@example.com', role: 'owner' },
      { email: 'editor@example.com', role: 'editor' },
      { email: 'viewer@example.com', role: 'viewer' },
    ])
  }
  assert.deepEqual(await queryAs(db, users.stranger, sql, [board]), [])
  await assert.rejects(queryAs(db, null, sql, [board]), /permission denied/)
})

test('only the owner can remove someone else', async () => {
  for (const name of ['editor', 'stranger', 'visitor']) {
    assert.equal(await canDo(db, users[name], REMOVE, [board, users.viewer]), false, name)
  }
  assert.equal(await canDo(db, users.viewer, REMOVE, [board, users.editor]), false)
  assert.equal(await canDo(db, users.owner, REMOVE, [board, users.viewer]), true)
})

test('members can leave, and lose access straight away', async () => {
  for (const name of ['editor', 'viewer']) {
    await queryAs(db, users[name], REMOVE, [board, users[name]])
    for (const table of ['boards', 'lists', 'cards', 'labels', 'card_labels', 'checklist_items', 'board_members']) {
      assert.equal(await canDo(db, users[name], `select 1 from ${table}`), false, `${name}: ${table}`)
    }
  }
  assert.equal(await canDo(db, users.owner, 'select 1 from cards'), true)
})

test('nobody but the owner can change a role, not even their own', async () => {
  for (const name of ['editor', 'viewer', 'stranger', 'visitor']) {
    for (const target of ['editor', 'viewer']) {
      assert.equal(await canDo(db, users[name], SET_ROLE, [board, users[target], 'editor']), false, name)
    }
  }
})

test('a new role works straight away', async () => {
  const edit = (name) => canDo(db, users[name], "update cards set title = 'x' returning id")
  await queryAs(db, users.owner, SET_ROLE, [board, users.viewer, 'editor'])
  await queryAs(db, users.owner, SET_ROLE, [board, users.editor, 'viewer'])
  assert.equal(await edit('viewer'), true)
  assert.equal(await edit('editor'), false)
})

test('a member can never become an owner, and members cannot be swapped or moved', async () => {
  await assert.rejects(queryAs(db, users.owner, SET_ROLE, [board, users.editor, 'owner']), /check constraint/)
  assert.equal(await canDo(db, users.owner, 'update board_members set user_id = $1 returning role', [users.stranger]), false)
  assert.equal(await canDo(db, users.owner, 'update board_members set board_id = $1 returning role', [board]), false)
})

test("owning one board gives no power over another board's members", async () => {
  await addBoard(db, users.editor)
  assert.equal(await canDo(db, users.editor, REMOVE, [board, users.viewer]), false)
  assert.equal(await canDo(db, users.editor, SET_ROLE, [board, users.viewer, 'editor']), false)
})
