import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { addBoard, addUser, canDo, createDatabase, queryAs } from './database.js'

const INVITE = 'select invite_member($1, $2, $3)'
const ANSWER = 'select answer_invite($1, $2)'

let db, users, board

beforeEach(async () => {
  if (!db) {
    db = await createDatabase()
    users = {}
    for (const name of ['owner', 'editor', 'viewer', 'friend', 'stranger']) {
      users[name] = await addUser(db, `${name}@example.com`)
    }
  }
  // Every test starts with a new board that has an editor and a viewer.
  await db.exec('delete from boards')
  board = (await addBoard(db, users.owner)).board
  for (const role of ['editor', 'viewer']) {
    await db.query('insert into board_members (board_id, user_id, role) values ($1, $2, $3)', [board, users[role], role])
  }
})

const invite = (email, role = 'editor', by = users.owner) => queryAs(db, by, INVITE, [board, email, role])
const invitesFor = (userId) => queryAs(db, userId, 'select * from my_invites()')
const seesBoard = (userId) => canDo(db, userId, 'select 1 from boards where id = $1', [board])

test('accepting an invite gives exactly the role that was offered', async () => {
  await invite('  Friend@Example.com ', 'viewer')
  assert.equal(await seesBoard(users.friend), false)

  const [waiting] = await invitesFor(users.friend)
  assert.deepEqual(
    [waiting.board_title, waiting.role, waiting.invited_by],
    ['Board', 'viewer', 'owner@example.com'],
  )
  await queryAs(db, users.friend, ANSWER, [waiting.id, true])

  assert.equal(await seesBoard(users.friend), true)
  assert.equal(await canDo(db, users.friend, "update lists set title = 'x' returning id"), false)
  assert.equal((await invitesFor(users.friend)).length, 0)
  await assert.rejects(queryAs(db, users.friend, ANSWER, [waiting.id, true]), /no longer available/)
})

test('declining an invite gives no access', async () => {
  await invite('friend@example.com')
  const [waiting] = await invitesFor(users.friend)
  await queryAs(db, users.friend, ANSWER, [waiting.id, false])
  assert.equal(await seesBoard(users.friend), false)
  assert.equal((await invitesFor(users.friend)).length, 0)
})

test('only the owner can invite, and only the owner sees or cancels invites', async () => {
  for (const name of ['editor', 'viewer', 'stranger']) {
    await assert.rejects(invite('friend@example.com', 'editor', users[name]), /Only the board's owner/)
  }
  await assert.rejects(queryAs(db, null, INVITE, [board, 'friend@example.com', 'editor']), /permission denied/)

  await invite('friend@example.com')
  for (const name of ['editor', 'viewer', 'friend', 'stranger']) {
    assert.equal(await canDo(db, users[name], 'select 1 from board_invites'), false, name)
    assert.equal(await canDo(db, users[name], 'delete from board_invites returning id'), false, name)
  }
  assert.equal(await canDo(db, users.owner, 'select 1 from board_invites'), true)
  assert.equal(await canDo(db, users.owner, 'delete from board_invites returning id'), true)
})

test("nobody can see or answer someone else's invite", async () => {
  await invite('friend@example.com')
  const [waiting] = await invitesFor(users.friend)
  for (const name of ['owner', 'editor', 'stranger']) {
    assert.equal((await invitesFor(users[name])).length, 0, name)
    await assert.rejects(queryAs(db, users[name], ANSWER, [waiting.id, true]), /no longer available/)
  }
  for (const sql of ['select * from my_invites()', `select answer_invite('${waiting.id}', true)`]) {
    await assert.rejects(queryAs(db, null, sql), /permission denied/)
  }
  assert.equal((await invitesFor(users.friend)).length, 1)
})

test('invites can only be made through the function', async () => {
  const sql = "insert into board_invites (board_id, email, role) values ($1, 'friend@example.com', 'editor') returning id"
  assert.equal(await canDo(db, users.owner, sql, [board]), false)
  await invite('friend@example.com', 'viewer')
  assert.equal(await canDo(db, users.owner, "update board_invites set role = 'editor' returning id"), false)
})

test("inviting an unknown email looks the same as a known one, and waits for them to join", async () => {
  assert.deepEqual(await invite('new@example.com'), await invite('friend@example.com'))
  const newcomer = await addUser(db, 'new@example.com')
  assert.equal((await invitesFor(newcomer)).length, 1)
})

test('an invite is hidden from someone who has not confirmed their email', async () => {
  await invite('pending@example.com')
  const pending = await addUser(db, 'pending@example.com')
  const [waiting] = await invitesFor(pending)
  await db.query('update auth.users set email_confirmed_at = null where id = $1', [pending])
  assert.equal((await invitesFor(pending)).length, 0)
  await assert.rejects(queryAs(db, pending, ANSWER, [waiting.id, true]), /no longer available/)
})

test('a cancelled invite cannot be accepted', async () => {
  await invite('friend@example.com')
  const [waiting] = await invitesFor(users.friend)
  await queryAs(db, users.owner, 'delete from board_invites where id = $1', [waiting.id])
  await assert.rejects(queryAs(db, users.friend, ANSWER, [waiting.id, true]), /no longer available/)
})

test('pointless or broken invites are refused', async () => {
  await assert.rejects(invite('owner@example.com'), /already own/)
  await assert.rejects(invite('Editor@example.com'), /already on this board/)
  await assert.rejects(invite('not-an-email'), /full email address/)
  await assert.rejects(invite('friend@example.com', 'owner'), /check constraint/)
})

test('inviting the same person again changes the role', async () => {
  await invite('friend@example.com', 'editor')
  await invite('friend@example.com', 'viewer')
  assert.deepEqual((await invitesFor(users.friend)).map((row) => row.role), ['viewer'])
})
