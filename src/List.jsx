import { useState } from 'react'
import Card from './Card'
import TitleForm from './TitleForm'

function List({ list, cards, onRename, onDelete, onAddCard, onEditCard, onDeleteCard }) {
  const [renaming, setRenaming] = useState(false)

  async function handleRename(title) {
    const saved = await onRename(list.id, title)
    if (saved) setRenaming(false)
    return saved
  }

  return (
    <section className="list" aria-label={list.title}>
      {renaming ? (
        <TitleForm
          label="List name"
          buttonText="Save"
          initialTitle={list.title}
          onSave={handleRename}
          onCancel={() => setRenaming(false)}
        />
      ) : (
        <>
          <h2>{list.title}</h2>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setRenaming(true)}>
              Rename
            </button>
            <button type="button" className="secondary" onClick={() => onDelete(list)}>
              Delete
            </button>
          </div>
        </>
      )}

      <ul className="cards">
        {cards.map((card) => (
          <Card key={card.id} card={card} onEdit={onEditCard} onDelete={onDeleteCard} />
        ))}
      </ul>
      <TitleForm
        label="New card title"
        buttonText="Add card"
        maxLength={200}
        onSave={(title) => onAddCard(list.id, title)}
      />
    </section>
  )
}

export default List
