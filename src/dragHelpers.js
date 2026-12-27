import { closestCenter, closestCorners } from '@dnd-kit/core'

// Works out which positions to save after an item has moved within `items`.
// Usually only the moved item changes: it goes halfway between its neighbours.
export function getPositionChanges(items, movedId) {
  const index = items.findIndex((item) => item.id === movedId)
  const before = items[index - 1]?.position
  const after = items[index + 1]?.position

  let position = 1
  if (before !== undefined && after !== undefined) position = (before + after) / 2
  else if (before !== undefined) position = before + 1
  else if (after !== undefined) position = after - 1

  const fits =
    (before === undefined || position > before) && (after === undefined || position < after)
  if (fits) return [{ id: movedId, position }]

  // No room left between the neighbours, so number everything again.
  return items.map((item, i) => ({ id: item.id, position: i + 1 }))
}

export function applyPositionChanges(items, changes) {
  const positions = new Map(changes.map(({ id, position }) => [id, position]))
  return items.map((item) =>
    positions.has(item.id) ? { ...item, position: positions.get(item.id) } : item,
  )
}

// Decides what the dragged item is over.
export function detectCollision(args) {
  const { active, droppableContainers, droppableRects, pointerCoordinates } = args
  const typeOf = (container) => container.data.current.type
  const lists = droppableContainers.filter((container) => typeOf(container) === 'list')
  const cards = droppableContainers.filter((container) => typeOf(container) === 'card')

  // The list whose column the pointer is in, however far down the page it is.
  const list =
    pointerCoordinates &&
    lists.find(({ id }) => {
      const rect = droppableRects.get(id)
      return rect && pointerCoordinates.x >= rect.left && pointerCoordinates.x <= rect.right
    })

  if (active.data.current.type === 'list') {
    return list ? [{ id: list.id }] : closestCenter({ ...args, droppableContainers: lists })
  }

  if (!pointerCoordinates) {
    // Keyboard: aim for the nearest card, or the nearest list that has none.
    const emptyLists = lists.filter(
      ({ id }) => !cards.some((card) => card.data.current.listId === id),
    )
    return closestCorners({ ...args, droppableContainers: [...cards, ...emptyLists] })
  }

  if (!list) return []
  const cardsInList = cards.filter((card) => card.data.current.listId === list.id)
  if (cardsInList.length === 0) return [{ id: list.id }]
  return closestCenter({ ...args, droppableContainers: cardsInList })
}

// What screen readers say during a drag.
const titleOf = (item) => item.data.current?.title
export const announcements = {
  onDragStart: ({ active }) => `Picked up ${titleOf(active)}.`,
  onDragOver: ({ active, over }) =>
    over ? `${titleOf(active)} is over ${titleOf(over)}.` : undefined,
  onDragEnd: ({ active }) => `Dropped ${titleOf(active)}.`,
  onDragCancel: ({ active }) => `Cancelled. ${titleOf(active)} went back.`,
}
