import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useState } from 'react'
import TitleForm from './TitleForm'

function Card({ card, onEdit, onDelete }) {
  const [editing, setEditing] = useState(false)
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({
      id: card.id,
      data: { type: 'card', listId: card.list_id, title: card.title },
      attributes: { role: 'group', roleDescription: 'draggable card' },
      disabled: { draggable: editing },
    })

  function setRefs(node) {
    setNodeRef(node)
    setActivatorNodeRef(node)
  }

  async function handleEdit(title) {
    const saved = await onEdit(card.id, title)
    if (saved) setEditing(false)
    return saved
  }

  return (
    <li
      ref={setRefs}
      className={isDragging ? 'card dragging' : 'card'}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
    >
      {editing ? (
        <TitleForm
          label="Card title"
          buttonText="Save"
          initialTitle={card.title}
          maxLength={200}
          onSave={handleEdit}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          <p>{card.title}</p>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button type="button" className="secondary" onClick={() => onDelete(card)}>
              Delete
            </button>
          </div>
        </>
      )}
    </li>
  )
}

export default Card
