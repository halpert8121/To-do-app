import { useEffect, useRef, useState } from 'react'
import { describeError } from './errors'
import { createUpdater, listenToBoard } from './liveUpdates'
import { supabase } from './supabase'

export const CARD_FIELDS =
  'id, list_id, title, position, description, due_date, card_labels (label_id), ' +
  'checklist_items (id, title, done, position)'

// Turns a card from the database into the shape the screens use.
export function toCard({ card_labels, checklist_items, ...card }) {
  return {
    ...card,
    label_ids: card_labels.map((row) => row.label_id),
    checklist: checklist_items.toSorted((a, b) => a.position - b.position),
  }
}

function fetchBoard(boardId) {
  return Promise.all([
    supabase
      .from('boards')
      .select('id, title, user_id, live_key, board_members (user_id, role)')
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
    supabase.from('labels').select('id, name, color').eq('board_id', boardId).order('created_at'),
  ])
}

// Loads a board and keeps it up to date while it's open.
export function useBoardData(boardId) {
  const [board, setBoard] = useState(null)
  const [lists, setLists] = useState([])
  const [cards, setCards] = useState([]) // every card on this board, in order
  const [labels, setLabels] = useState([]) // every label this board has
  const [error, setError] = useState('')
  const [isLive, setIsLive] = useState(false)
  const updater = useRef(null)

  useEffect(() => {
    let loaded = false

    function show([boardResult, listsResult, labelsResult]) {
      const error = boardResult.error ?? listsResult.error ?? labelsResult.error
      if (error) {
        // If the board is already on the screen, keep it there. The next update will try again.
        if (!loaded) setError(`Could not open the board: ${describeError(error)}`)
      } else if (!boardResult.data) {
        setBoard(null)
        setError("This board was deleted, or you don't have access to it.")
      } else {
        loaded = true
        setLists(listsResult.data.map(({ id, title, position }) => ({ id, title, position })))
        setCards(listsResult.data.flatMap((list) => list.cards.map(toCard)))
        setLabels(labelsResult.data)
        setBoard(boardResult.data)
      }
    }

    const current = createUpdater(() => fetchBoard(boardId), show)
    updater.current = current
    current.request(0)

    // Phones and laptops drop the connection while asleep, so catch up when we're back.
    const handleVisible = () => {
      if (document.visibilityState === 'visible') current.request()
    }
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      document.removeEventListener('visibilitychange', handleVisible)
      current.stop()
    }
  }, [boardId])

  const liveKey = board?.live_key
  useEffect(() => {
    if (!liveKey) return
    return listenToBoard(boardId, liveKey, () => updater.current.request(), setIsLive)
  }, [boardId, liveKey])

  // Wraps a function that saves something, so live updates wait until it has finished.
  function tracked(save) {
    return async (...args) => {
      const current = updater.current
      current.pause()
      try {
        return await save(...args)
      } finally {
        current.resume()
      }
    }
  }

  return {
    board, lists, setLists, cards, setCards, labels, setLabels, error, setError, isLive, tracked,
    pauseUpdates: () => updater.current.pause(),
    resumeUpdates: () => updater.current.resume(),
    reload: () => updater.current.request(),
  }
}
