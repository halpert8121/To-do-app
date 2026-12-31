import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { addBoard, addUser, canDo, createDatabase, queryAs } from './database.js'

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
  board = await addBoard(db, users.owner)
  for (const role of ['editor', 'viewer']) {
    await db.query('insert into board_members (board_id, user_id, role) values ($1, $2, $3)', [board.board, users[role], role])
  }
  await db.exec('delete from realtime.messages')
})

const topic = async () =>
  (await db.query("select 'board:' || id || ':' || live_key as topic from boards where id = $1", [board.board])).rows[0].topic
const messages = async () => (await db.query('select topic, event, payload, private from realtime.messages')).rows

// Does what Supabase does when a WebSocket joins a channel: checks if a message there can be read.
async function canListen(userId, channel, extension = 'broadcast') {
  await db.query("select set_config('realtime.topic', $1, false)", [channel])
  await db.query('insert into realtime.messages (topic, extension) values ($1, $2)', [channel, extension])
  const allowed = await canDo(db, userId, 'select 1 from realtime.messages')
  await db.query("delete from realtime.messages where event is null")
  return allowed
}

test('only members can join a board channel', async () => {
  const channel = await topic()
  for (const name of ['owner', 'editor', 'viewer']) assert.equal(await canListen(users[name], channel), true, name)
  for (const name of ['stranger', 'visitor']) assert.equal(await canListen(users[name], channel), false, name)
})

test('knowing the board id is not enough, and made-up channels are refused', async () => {
  for (const channel of [`board:${board.board}`, `board:${board.board}:${crypto.randomUUID()}`, 'anything', '']) {
    assert.equal(await canListen(users.owner, channel), false, channel)
  }
  assert.equal(await canListen(users.owner, await topic(), 'presence'), false)
})

test('nobody can send messages from the app', async () => {
  const channel = await topic()
  await db.query("select set_config('realtime.topic', $1, false)", [channel])
  const sql = "insert into realtime.messages (topic, extension) values ($1, 'broadcast') returning topic"
  for (const [name, id] of Object.entries(users)) assert.equal(await canDo(db, id, sql, [channel]), false, name)
})

test('every kind of change is announced once, without any board data in it', async () => {
  const changes = [
    ["update boards set title = 'secret' where id = $1", [board.board]],
    ["insert into lists (board_id, title, position) values ($1, 'secret', 2)", [board.board]],
    ["update lists set title = 'secret' where id = $1", [board.list]],
    ["insert into cards (list_id, title, position) values ($1, 'secret', 2)", [board.list]],
    ["update cards set title = 'secret' where board_test(list_id, $1)", [board.list]],
    ["insert into labels (board_id, name, color) values ($1, 'secret', 'red')", [board.board]],
    ['delete from card_labels where card_id = $1', [board.card]],
    ['update checklist_items set done = true where id = $1', [board.item]],
    ["insert into checklist_items (card_id, title, position) values ($1, 'secret', 2)", [board.card]],
    ['delete from checklist_items where id = $1', [board.item]],
    ['delete from labels where id = $1', [board.label]],
    ['delete from cards where id = $1', [board.card]],
    ['delete from lists where id = $1', [board.list]],
  ]
  for (const [sql, params] of changes) {
    await db.exec('delete from realtime.messages')
    await queryAs(db, users.owner, sql.replace('board_test(list_id, $1)', 'list_id = $1'), params)
    assert.deepEqual(await messages(), [{ topic: await topic(), event: 'changed', payload: {}, private: true }], sql)
  }
})

test('deleting a board is announced on the channel it had', async () => {
  const channel = await topic()
  await queryAs(db, users.owner, 'delete from boards where id = $1', [board.board])
  assert.deepEqual((await messages()).map((row) => row.topic), [channel])
})

test("other boards aren't told", async () => {
  await addBoard(db, users.stranger)
  await db.exec('delete from realtime.messages')
  await queryAs(db, users.stranger, "update lists set title = 'x'")
  assert.equal((await messages()).some((row) => row.topic.includes(board.board)), false)
})

test('removing someone moves the board to a new address they cannot join', async () => {
  const old = await topic()
  await queryAs(db, users.owner, 'delete from board_members where user_id = $1', [users.viewer])
  assert.deepEqual((await messages()).map((row) => row.topic), [old]) // everyone hears about it once
  const current = await topic()
  assert.notEqual(current, old)
  assert.equal(await canListen(users.viewer, old), false)
  assert.equal(await canListen(users.viewer, current), false)
  assert.equal(await canListen(users.editor, current), true)

  await db.exec('delete from realtime.messages')
  await queryAs(db, users.owner, "update cards set title = 'after'")
  assert.deepEqual((await messages()).map((row) => row.topic), [current]) // the old address stays quiet
})

test("strangers can't read a board's address, and nobody can change it", async () => {
  assert.equal(await canDo(db, users.stranger, 'select live_key from boards where id = $1', [board.board]), false)
  assert.equal(await canDo(db, users.owner, 'update boards set live_key = gen_random_uuid() returning id'), false)
  await assert.rejects(queryAs(db, users.owner, `select private.announce('${board.board}', gen_random_uuid())`), /permission denied/)
})

test('work is still saved if live updates break', async () => {
  await db.exec('alter table realtime.messages rename to broken')
  await queryAs(db, users.owner, "update cards set title = 'saved anyway'")
  await db.exec('alter table realtime.broken rename to messages')
  assert.equal((await db.query('select title from cards')).rows[0].title, 'saved anyway')
})
