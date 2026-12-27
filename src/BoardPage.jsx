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
import TitleForm from './TitleForm'
import {
  announcements,
  applyPositionChanges,
  detectCollision,
  getPositionChanges,
} from './dragHelpers'
import { supabase } from './supabase'

const CARD_FIELDS = 'id, list_id, title, position, description, due_date'

function BoardPage({ boardId }) {
  const [board, setBoard] = useState(null)
  const [lists, setLists] = useState([])
  const [cards, setCards] = useState([]) // every card on this board, in order
  const [openCardId, setOpenCardId] = useState(null) // the card shown in the card window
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
      const [boardResult, listsResult] = await Promise.all([
        supabase.from('boards').select('id, title').eq('id', boardId).maybeSingle(),
        supabase
          .from('lists')
          .select(`id, title, position, cards (${CARD_FIELDS})`)
          .eq('board_id', boardId)
          .order('position')
          .order('created_at')
          .order('position', { referencedTable: 'cards' })
          .order('created_at', { referencedTable: 'cards' }),
      ])
      const error = boardResult.error ?? listsResult.error
      if (error) {
        setError(`Could not open the board: ${error.message}`)
      } else if (!boardResult.data) {
        setError('Board not found.')
      } else {
        setLists(listsResult.data.map(({ id, title, position }) => ({ id, title, position })))
        setCards(listsResult.data.flatMap((list) => list.cards))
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
      setError(`Could not add the list: ${error.message}`)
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
      setError(`Could not rename the list: ${error.message}`)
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
      setError(`Could not delete the list: ${error.message}`)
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
      setError(`Could not add the card: ${error.message}`)
      return false
    }
    setCards((current) => [...current, data])
    return true
  }

  async function editCard(id, values) {
    setError('')
    const { data, error } = await supabase
      .from('cards')
      .update(values)
      .eq('id', id)
      .select(CARD_FIELDS)
      .single()
    if (error) {
      setError(`Could not save the card: ${error.message}`)
      return false
    }
    setCards((current) => current.map((card) => (card.id === id ? data : card)))
    return true
  }

  async function deleteCard(card) {
    if (!window.confirm(`Delete "${card.title}"? This can't be undone.`)) return
    setError('')
    const { error } = await supabase.from('cards').delete().eq('id', card.id)
    if (error) {
      setError(`Could not delete the card: ${error.message}`)
      return
    }
    setCards((current) => current.filter((item) => item.id !== card.id))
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
      setError(`Could not save the move: ${error.message}`)
    }
  }

  const shownCard = cards.find((card) => card.id === openCardId)

  return (
    <main className="board-page">
      <a href="#">Back to your boards</a>
      {error && <p className="error" role="alert">{error}</p>}
      {!board && !error && <p>Loading...</p>}
      {board && (
        <>
          <h1>{board.title}</h1>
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
                    onRename={renameList}
                    onDelete={deleteList}
                    onAddCard={addCard}
                    onOpenCard={openCard}
                  />
                ))}
              </SortableContext>
              <div className="list">
                <TitleForm label="New list name" buttonText="Add list" onSave={addList} />
              </div>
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
          {shownCard && (
            <CardWindow
              key={shownCard.id}
              card={shownCard}
              error={error}
              onSave={editCard}
              onDelete={deleteCard}
              onClose={closeCard}
            />
          )}
        </>
      )}
    </main>
  )
}

export default BoardPage
