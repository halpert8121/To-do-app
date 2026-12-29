import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { addBoard, addUser, canDo, createDatabase, queryAs } from './database.js'

const PEOPLE = ['owner', 'editor', 'viewer', 'stranger', 'visitor']
const MEMBERS = ['owner', 'editor', 'viewer']
const EDITORS = ['owner', 'editor']
const OWNER = ['owner']
const NOBODY = []

let db, board, spare, other
const users = { visitor: null } // a visitor isn't logged in

before(async () => {
  db = await createDatabase()
  for (const name of ['owner', 'editor', 'viewer', 'stranger']) {
    users[name] = await addUser(db, `${name}@example.com`)
  }
  board = await addBoard(db, users.owner)
  // A label that isn't on the card yet, and a second list to move the card to.
  spare = {
    label: (await db.query("insert into labels (board_id, name, color) values ($1, 'Spare', 'blue') returning id", [board.board])).rows[0].id,
    list: (await db.query("insert into lists (board_id, title, position) values ($1, 'Second', 2) returning id", [board.board])).rows[0].id,
  }
  // The editor also owns another board.
  other = await addBoard(db, users.editor)
  for (const role of ['editor', 'viewer']) {
    await db.query('insert into board_members (board_id, user_id, role) values ($1, $2, $3)', [board.board, users[role], role])
  }
})

// Each action: what it is, who may do it, the SQL, and its values.
const ACTIONS = [
  ['see the board', MEMBERS, 'select 1 from boards where id = $1', () => [board.board]],
  ['see lists', MEMBERS, 'select 1 from lists where id = $1', () => [board.list]],
  ['see cards', MEMBERS, 'select 1 from cards where id = $1', () => [board.card]],
  ['see labels', MEMBERS, 'select 1 from labels where id = $1', () => [board.label]],
  ['see labels on cards', MEMBERS, 'select 1 from card_labels where card_id = $1', () => [board.card]],
  ['see checklists', MEMBERS, 'select 1 from checklist_items where id = $1', () => [board.item]],
  ['see members', MEMBERS, 'select 1 from board_members where board_id = $1', () => [board.board]],

  ['rename the board', OWNER, "update boards set title = 'x' where id = $1 returning id", () => [board.board]],
  ['delete the board', OWNER, 'delete from boards where id = $1 returning id', () => [board.board]],
  ['take over the board', NOBODY, 'update boards set user_id = $2 where id = $1 returning id', () => [board.board, users.editor]],

  ['add a list', EDITORS, "insert into lists (board_id, title, position) values ($1, 'x', 9) returning id", () => [board.board]],
  ['change a list', EDITORS, "update lists set title = 'x', position = 5 where id = $1 returning id", () => [board.list]],
  ['delete a list', EDITORS, 'delete from lists where id = $1 returning id', () => [board.list]],

  ['add a card', EDITORS, "insert into cards (list_id, title, position) values ($1, 'x', 9) returning id", () => [board.list]],
  ['change a card', EDITORS, "update cards set title = 'x', description = 'y', due_date = '2030-01-01' where id = $1 returning id", () => [board.card]],
  ['move a card', EDITORS, 'update cards set list_id = $2 where id = $1 returning id', () => [board.card, spare.list]],
  ['delete a card', EDITORS, 'delete from cards where id = $1 returning id', () => [board.card]],

  ['add a label', EDITORS, "insert into labels (board_id, name, color) values ($1, 'x', 'red') returning id", () => [board.board]],
  ['delete a label', EDITORS, 'delete from labels where id = $1 returning id', () => [board.label]],
  ['put a label on a card', EDITORS, 'insert into card_labels (card_id, label_id) values ($1, $2) returning card_id', () => [board.card, spare.label]],
  ['take a label off a card', EDITORS, 'delete from card_labels where card_id = $1 returning card_id', () => [board.card]],
  ["use another board's label", NOBODY, 'insert into card_labels (card_id, label_id) values ($1, $2) returning card_id', () => [board.card, other.label]],

  ['add a checklist item', EDITORS, "insert into checklist_items (card_id, title, position) values ($1, 'x', 9) returning id", () => [board.card]],
  ['tick a checklist item', EDITORS, 'update checklist_items set done = true where id = $1 returning id', () => [board.item]],
  ['delete a checklist item', EDITORS, 'delete from checklist_items where id = $1 returning id', () => [board.item]],

  ['add a member directly', NOBODY, "insert into board_members (board_id, user_id, role) values ($1, $2, 'editor') returning role", () => [board.board, users.stranger]],
  ['change a role', OWNER, "update board_members set role = 'editor' where board_id = $1 returning role", () => [board.board]],
  ['remove someone else', OWNER, 'delete from board_members where board_id = $1 and user_id <> (select auth.uid()) returning role', () => [board.board]],
]

for (const [name, allowed, sql, values] of ACTIONS) {
  test(`${name}: ${allowed.join(', ') || 'nobody'}`, async () => {
    for (const person of PEOPLE) {
      const result = await canDo(db, users[person], sql, values())
      assert.equal(result, allowed.includes(person), `${person} should ${allowed.includes(person) ? '' : 'not '}be able to ${name}`)
    }
  })
}

test("a card can't be moved to a different board, even by someone who edits both", async () => {
  await assert.rejects(
    queryAs(db, users.editor, 'update cards set list_id = $1 where id = $2', [other.list, board.card]),
    /within their own board/,
  )
})

test('members lose access as soon as they are removed', async () => {
  const see = () => canDo(db, users.viewer, 'select 1 from cards where id = $1', [board.card])
  assert.equal(await see(), true)
  await db.query('delete from board_members where user_id = $1', [users.viewer])
  assert.equal(await see(), false)
  await db.query("insert into board_members (board_id, user_id, role) values ($1, $2, 'viewer')", [board.board, users.viewer])
})

test('visitors cannot use the permission helpers', async () => {
  await assert.rejects(queryAs(db, null, 'select private.board_ids(true)'), /permission denied/)
})
