import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import DueDate from './DueDate'

function Card({ card, onOpen }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({
      id: card.id,
      data: { type: 'card', listId: card.list_id, title: card.title },
      attributes: { role: 'group', roleDescription: 'draggable card' },
    })

  function setRefs(node) {
    setNodeRef(node)
    setActivatorNodeRef(node)
  }

  return (
    <li
      ref={setRefs}
      className={isDragging ? 'card dragging' : 'card'}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
    >
      <button type="button" className="card-title" onClick={() => onOpen(card.id)}>
        {card.title}
      </button>
      {(card.due_date || card.description) && (
        <div className="badges">
          {card.due_date && <DueDate date={card.due_date} />}
          {card.description && <span className="badge">Has description</span>}
        </div>
      )}
    </li>
  )
}

export default Card
