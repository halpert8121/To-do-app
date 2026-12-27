import { useState } from 'react'
import TitleForm from './TitleForm'

function List({ list, onRename, onDelete }) {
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
          <div className="list-actions">
            <button type="button" className="secondary" onClick={() => setRenaming(true)}>
              Rename
            </button>
            <button type="button" className="secondary" onClick={() => onDelete(list)}>
              Delete
            </button>
          </div>
        </>
      )}
    </section>
  )
}

export default List
