import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import { useEffect, useRef, useState } from 'react'
import CardWindow from './CardWindow'
import List from './List'
import PeopleWindow from './PeopleWindow'
import TitleForm from './TitleForm'
import {
  announcements,
  applyPositionChanges,
  detectCollision,
  getPositionChanges,
} from './dragHelpers'
import { describeError } from './errors'
import { canEditCards, getRole } from './roles'
import { supabase } from './supabase'

const CARD_FIELDS =
  'id, list_id, title, position, description, due_date, card_labels (label_id), ' +
  'checklist_items (id, title, done, position)'

// Turns a card from the database into the shape the screens use.
function toCard({ card_labels, checklist_items, ...card }) {
  return {
    ...card,
    label_ids: card_labels.map((row) => row.label_id),
    checklist: checklist_items.toSorted((a, b) => a.position - b.position),
  }
}

function BoardPage({ boardId, userId }) {
  const [board, setBoard] = useState(null)
  const [lists, setLists] = useState([])
  const [cards, setCards] = useState([]) // every card on this board, in order
  const [labels, setLabels] = useState([]) // every label this board has
  const [openCardId, setOpenCardId] = useState(null) // the card shown in the card window
  const [showingPeople, setShowingPeople] = useState(false)
  const [error, setError] = useState('')
  const [dragged, setDragged] = useState(null) // { type, title } while something is dragged
  const beforeDrag = useRef(null) // lists and cards to go back to if a drag fails

  const sensors = useSensors(
    // Moving 5 pixels starts a drag, so normal clicks still work.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // On touch screens, hold briefly to drag, so swiping still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  useEffect(() => {
    async function loadBoard() {
      const [boardResult, listsResult, labelsResult] = await Promise.all([
        supabase
          .from('boards')
          .select('id, title, user_id, board_members (user_id, role)')
          .eq('id', boardId)
          .maybeSingle(),
        supabase
          .from('lists')
          .select(`id, title, position, cards (${CARD_FIELDS})`)
          .eq('board_id', boardId)
          .order('position')
          .order('created_at')
          .order('position', { referencedTable: 'cards' })
          .order('created_at', { referencedTable: 'cards' }),
        supabase
          .from('labels')
          .select('id, name, color')
          .eq('board_id', boardId)
          .order('created_at'),
      ])
      const error = boardResult.error ?? listsResult.error ?? labelsResult.error
      if (error) {
        setError(`Could not open the board: ${describeError(error)}`)
      } else if (!boardResult.data) {
        setError('Board not found.')
      } else {
        setLists(listsResult.data.map(({ id, title, position }) => ({ id, title, position })))
        setCards(listsResult.data.flatMap((list) => list.cards.map(toCard)))
        setLabels(labelsResult.data)
        setBoard(boardResult.data)
      }
    }
    loadBoard()
  }, [boardId])

  async function addList(title) {
    setError('')
    // A new list goes after the last one.
    const position = (lists.at(-1)?.position ?? 0) + 1
    const { data, error } = await supabase
      .from('lists')
      .insert({ board_id: boardId, title, position })
      .select('id, title, position')
      .single()
    if (error) {
      setError(`Could not add the list: ${describeError(error)}`)
      return false
    }
    setLists((current) => [...current, data])
    return true
  }

  async function renameList(id, title) {
    setError('')
    const { data, error } = await supabase
      .from('lists')
      .update({ title })
      .eq('id', id)
      .select('id, title, position')
      .single()
    if (error) {
      setError(`Could not rename the list: ${describeError(error)}`)
      return false
    }
    setLists((current) => current.map((list) => (list.id === id ? data : list)))
    return true
  }

  async function deleteList(list) {
    if (!window.confirm(`Delete "${list.title}" and everything in it? This can't be undone.`)) return
    setError('')
    const { error } = await supabase.from('lists').delete().eq('id', list.id)
    if (error) {
      setError(`Could not delete the list: ${describeError(error)}`)
      return
    }
    setLists((current) => current.filter((item) => item.id !== list.id))
  }

  async function addCard(listId, title) {
    setError('')
    // A new card goes at the bottom of its list.
    const lastCard = cards.filter((card) => card.list_id === listId).at(-1)
    const position = (lastCard?.position ?? 0) + 1
    const { data, error } = await supabase
      .from('cards')
      .insert({ list_id: listId, title, position })
      .select(CARD_FIELDS)
      .single()
    if (error) {
      setError(`Could not add the card: ${describeError(error)}`)
      return false
    }
    setCards((current) => [...current, toCard(data)])
    return true
  }

  async function saveCard(id, changes, addedLabels, removedLabels) {
    setError('')
    if (Object.keys(changes).length > 0) {
      const { error } = await supabase
        .from('cards')
        .update(changes)
        .eq('id', id)
        .select('id')
        .single()
      if (error) {
        setError(`Could not save the card: ${describeError(error)}`)
        return false
      }
    }

    const requests = []
    if (addedLabels.length > 0) {
      requests.push(
        supabase.from('card_labels').upsert(
          addedLabels.map((labelId) => ({ card_id: id, label_id: labelId })),
          { onConflict: 'card_id,label_id', ignoreDuplicates: true },
        ),
      )
    }
    if (removedLabels.length > 0) {
      requests.push(
        supabase.from('card_labels').delete().eq('card_id', id).in('label_id', removedLabels),
      )
    }
    const results = await Promise.all(requests)
    const labelError = results.find((result) => result.error)?.error
    if (labelError) {
      setError(`Could not save the labels: ${describeError(labelError)}`)
      return false
    }

    // Load the card again, so it also shows changes made by other people.
    const { data, error } = await supabase.from('cards').select(CARD_FIELDS).eq('id', id).single()
    if (error) {
      setError(`Saved, but could not reload the card: ${describeError(error)}`)
      return false
    }
    setCards((current) => current.map((card) => (card.id === id ? toCard(data) : card)))
    return true
  }

  async function createLabel(name, color) {
    setError('')
    const { data, error } = await supabase
      .from('labels')
      .insert({ board_id: boardId, name, color })
      .select('id, name, color')
      .single()
    if (error) {
      setError(`Could not add the label: ${describeError(error)}`)
      return null
    }
    setLabels((current) => [...current, data])
    return data
  }

  async function deleteLabel(label) {
    if (!window.confirm(`Delete the label "${label.name}" from every card on this board?`)) return
    setError('')
    const { error } = await supabase.from('labels').delete().eq('id', label.id)
    if (error) {
      setError(`Could not delete the label: ${describeError(error)}`)
      return
    }
    setLabels((current) => current.filter((item) => item.id !== label.id))
    setCards((current) =>
      current.map((card) => ({
        ...card,
        label_ids: card.label_ids.filter((id) => id !== label.id),
      })),
    )
  }

  async function deleteCard(card) {
    if (!window.confirm(`Delete "${card.title}"? This can't be undone.`)) return
    setError('')
    const { error } = await supabase.from('cards').delete().eq('id', card.id)
    if (error) {
      setError(`Could not delete the card: ${describeError(error)}`)
      return
    }
    setCards((current) => current.filter((item) => item.id !== card.id))
  }

  function changeChecklist(cardId, update) {
    setCards((current) =>
      current.map((card) =>
        card.id === cardId ? { ...card, checklist: update(card.checklist) } : card,
      ),
    )
  }

  function openCard(id) {
    setError('')
    setOpenCardId(id)
  }

  function closeCard() {
    setError('')
    setOpenCardId(null)
  }

  function handleDragStart({ active }) {
    setError('')
    beforeDrag.current = { lists, cards }
    setDragged(active.data.current)
  }

  // While a card is over a different list, show it in that list.
  function handleDragOver({ active, over }) {
    if (!over || active.data.current.type !== 'card') return
    const card = cards.find((item) => item.id === active.id)
    const overCard = cards.find((item) => item.id === over.id)
    const listId = overCard ? overCard.list_id : over.id
    if (!card || card.list_id === listId) return

    const others = cards.filter((item) => item.id !== card.id)
    let index = others.length
    if (overCard) {
      const middle = over.rect.top + over.rect.height / 2
      const isBelow = active.rect.current.translated?.top > middle
      index = others.indexOf(overCard) + (isBelow ? 1 : 0)
    }
    setCards(others.toSpliced(index, 0, { ...card, list_id: listId }))
  }

  function handleDragEnd({ active, over }) {
    setDragged(null)
    if (active.data.current.type === 'list') dropList(active.id, over?.id)
    else dropCard(active.id, over?.id)
  }

  function handleDragCancel() {
    setDragged(null)
    restoreBeforeDrag()
  }

  function restoreBeforeDrag() {
    setLists(beforeDrag.current.lists)
    setCards(beforeDrag.current.cards)
  }

  async function dropList(id, overId) {
    const from = lists.findIndex((list) => list.id === id)
    const to = lists.findIndex((list) => list.id === overId)
    if (to === -1 || from === to) return

    const moved = arrayMove(lists, from, to)
    const changes = getPositionChanges(moved, id)
    setLists(applyPositionChanges(moved, changes))
    await saveMove('lists', changes)
  }

  async function dropCard(id, overId) {
    const from = cards.findIndex((card) => card.id === id)
    const to = cards.findIndex((card) => card.id === overId)
    const moved = to === -1 ? cards : arrayMove(cards, from, to)

    const listId = cards[from].list_id
    const inList = (items) => items.filter((card) => card.list_id === listId)
    const orderOf = (items) => inList(items).map((card) => card.id).join()
    if (orderOf(moved) === orderOf(beforeDrag.current.cards)) return

    const changes = getPositionChanges(inList(moved), id)
    setCards(applyPositionChanges(moved, changes))
    await saveMove(
      'cards',
      changes.map((change) => (change.id === id ? { ...change, list_id: listId } : change)),
    )
  }

  // The screen has already changed, so put everything back if saving fails.
  async function saveMove(table, changes) {
    const results = await Promise.all(
      changes.map(({ id, ...values }) =>
        supabase.from(table).update(values).eq('id', id).select('id').single(),
      ),
    )
    const error = results.find((result) => result.error)?.error
    if (error) {
      restoreBeforeDrag()
      setError(`Could not save the move: ${describeError(error)}`)
    }
  }

  const role = board && getRole(board, userId)
  const canEdit = canEditCards(role)
  const shownCard = cards.find((card) => card.id === openCardId)

  return (
    <main className="board-page">
      <a href="#">Back to your boards</a>
      {error && <p className="error" role="alert">{error}</p>}
      {!board && !error && <p>Loading...</p>}
      {board && (
        <>
          <div className="board-header">
            <h1>{board.title}</h1>
            <button type="button" onClick={() => setShowingPeople(true)}>
              {role === 'owner' ? 'Share' : 'Members'}
            </button>
          </div>
          {!canEdit && <p className="view-only">You can look at this board, but not change it.</p>}
          <DndContext
            sensors={sensors}
            collisionDetection={detectCollision}
            accessibility={{ announcements }}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <div className="lists">
              <SortableContext
                items={lists.map((list) => list.id)}
                strategy={horizontalListSortingStrategy}
              >
                {lists.map((list) => (
                  <List
                    key={list.id}
                    list={list}
                    cards={cards.filter((card) => card.list_id === list.id)}
                    labels={labels}
                    canEdit={canEdit}
                    onRename={renameList}
                    onDelete={deleteList}
                    onAddCard={addCard}
                    onOpenCard={openCard}
                  />
                ))}
              </SortableContext>
              {canEdit && (
                <div className="list">
                  <TitleForm label="New list name" buttonText="Add list" onSave={addList} />
                </div>
              )}
            </div>
            {/* The copy that follows the pointer. */}
            <DragOverlay>
              {dragged?.type === 'card' && (
                <div className="card overlay">
                  <p>{dragged.title}</p>
                </div>
              )}
              {dragged?.type === 'list' && (
                <div className="list overlay">
                  <h2>{dragged.title}</h2>
                </div>
              )}
            </DragOverlay>
          </DndContext>
          {showingPeople && (
            <PeopleWindow
              boardId={boardId}
              userId={userId}
              isOwner={role === 'owner'}
              onClose={() => setShowingPeople(false)}
              onLeft={() => {
                window.location.hash = ''
              }}
            />
          )}
          {shownCard && (
            <CardWindow
              key={shownCard.id}
              card={shownCard}
              labels={labels}
              canEdit={canEdit}
              error={error}
              onSave={saveCard}
              onDelete={deleteCard}
              onClose={closeCard}
              onCreateLabel={createLabel}
              onDeleteLabel={deleteLabel}
              onChangeChecklist={changeChecklist}
            />
          )}
        </>
      )}
    </main>
  )
}

export default BoardPage
