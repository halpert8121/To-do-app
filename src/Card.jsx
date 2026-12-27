import { useState } from 'react'
import TitleForm from './TitleForm'

function Card({ card, onEdit, onDelete }) {
  const [editing, setEditing] = useState(false)

  async function handleEdit(title) {
    const saved = await onEdit(card.id, title)
    if (saved) setEditing(false)
    return saved
  }

  return (
    <li className="card">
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
