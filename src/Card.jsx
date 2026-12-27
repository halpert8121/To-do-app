import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import DueDate from './DueDate'

function Card({ card, labels, canEdit, onOpen }) {
  const cardLabels = labels.filter((label) => card.label_ids.includes(label.id))
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({
      id: card.id,
      data: { type: 'card', listId: card.list_id, title: card.title },
      attributes: { role: 'group', roleDescription: 'draggable card' },
      disabled: { draggable: !canEdit },
    })

  function setRefs(node) {
    setNodeRef(node)
    setActivatorNodeRef(node)
  }

  const doneCount = card.checklist.filter((item) => item.done).length
  const allDone = doneCount === card.checklist.length

  return (
    <li
      ref={setRefs}
      className={isDragging ? 'card dragging' : 'card'}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...(canEdit ? attributes : {})}
      {...listeners}
      onClick={() => onOpen(card.id)}
    >
      {cardLabels.length > 0 && (
        <div className="badges card-labels">
          {cardLabels.map((label) => (
            <span key={label.id} className={`badge label-${label.color}`}>{label.name}</span>
          ))}
        </div>
      )}
      {/* A button so the card can also be opened with the keyboard. */}
      <button type="button" className="card-title">{card.title}</button>
      {(card.due_date || card.description || card.checklist.length > 0) && (
        <div className="badges">
          {card.due_date && <DueDate date={card.due_date} />}
          {card.checklist.length > 0 && (
            <span className={allDone ? 'badge label-green' : 'badge'}>
              Checklist {doneCount}/{card.checklist.length}
            </span>
          )}
          {card.description && <span className="badge">Has description</span>}
        </div>
      )}
    </li>
  )
}

export default Card
