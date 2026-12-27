import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useState } from 'react'
import Card from './Card'
import TitleForm from './TitleForm'

function List({ list, cards, labels, canEdit, onRename, onDelete, onAddCard, onOpenCard }) {
  const [renaming, setRenaming] = useState(false)
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({
      id: list.id,
      data: { type: 'list', title: list.title },
      attributes: { role: 'group', roleDescription: 'draggable list' },
      disabled: { draggable: renaming || !canEdit },
    })

  async function handleRename(title) {
    const saved = await onRename(list.id, title)
    if (saved) setRenaming(false)
    return saved
  }

  return (
    <section
      ref={setNodeRef}
      className={isDragging ? 'list dragging' : 'list'}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={list.title}
    >
      {!canEdit && <h2>{list.title}</h2>}
      {canEdit && renaming && (
        <TitleForm
          label="List name"
          buttonText="Save"
          initialTitle={list.title}
          onSave={handleRename}
          onCancel={() => setRenaming(false)}
        />
      )}
      {canEdit && !renaming && (
        <>
          {/* A list is dragged by its title. */}
          <div className="list-handle" ref={setActivatorNodeRef} {...attributes} {...listeners}>
            <h2>{list.title}</h2>
          </div>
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

      <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        <ul className="cards">
          {cards.map((card) => (
            <Card key={card.id} card={card} labels={labels} canEdit={canEdit} onOpen={onOpenCard} />
          ))}
        </ul>
      </SortableContext>
      {canEdit && (
        <TitleForm
          label="New card title"
          buttonText="Add card"
          maxLength={200}
          onSave={(title) => onAddCard(list.id, title)}
        />
      )}
    </section>
  )
}

export default List
