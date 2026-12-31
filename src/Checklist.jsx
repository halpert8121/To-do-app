import { useState } from 'react'
import { describeError } from './errors'
import { supabase } from './supabase'

// Checklist changes are saved straight away, without the card's Save button.
// onChange receives a function that turns the old items into the new ones.
function Checklist({ cardId, items, canEdit, onChange, tracked }) {
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const doneCount = items.filter((item) => item.done).length

  async function addItem() {
    if (!title.trim() || busy) return
    setError('')
    setBusy(true)
    const position = (items.at(-1)?.position ?? 0) + 1
    const { data, error } = await supabase
      .from('checklist_items')
      .insert({ card_id: cardId, title: title.trim(), position })
      .select('id, title, done, position')
      .single()
    setBusy(false)
    if (error) {
      setError(`Could not add the item: ${describeError(error)}`)
      return
    }
    setTitle('')
    onChange((current) => [...current, data])
  }

  async function setDone(id, done) {
    const show = (value) =>
      onChange((current) =>
        current.map((item) => (item.id === id ? { ...item, done: value } : item)),
      )
    setError('')
    show(done)
    const { error } = await supabase
      .from('checklist_items')
      .update({ done })
      .eq('id', id)
      .select('id')
      .single()
    if (error) {
      show(!done)
      setError(`Could not save the item: ${describeError(error)}`)
    }
  }

  async function deleteItem(id) {
    setError('')
    const { error } = await supabase.from('checklist_items').delete().eq('id', id)
    if (error) {
      setError(`Could not delete the item: ${describeError(error)}`)
      return
    }
    onChange((current) => current.filter((item) => item.id !== id))
  }

  function handleKeyDown(event) {
    // Enter adds the item instead of saving the whole card.
    if (event.key === 'Enter') {
      event.preventDefault()
      tracked(addItem)()
    }
  }

  return (
    <fieldset className="group">
      <legend>Checklist</legend>
      {!canEdit && items.length === 0 && 'None'}
      {items.length > 0 && (
        <div className="checklist-progress">
          <progress aria-label="Checklist progress" value={doneCount} max={items.length} />
          <span>{doneCount}/{items.length}</span>
        </div>
      )}
      {items.map((item) => (
        <div key={item.id} className="group-row checklist-item">
          <label>
            <input
              type="checkbox"
              checked={item.done}
              disabled={!canEdit}
              onChange={(event) => tracked(setDone)(item.id, event.target.checked)}
            />
            <span className={item.done ? 'done' : ''}>{item.title}</span>
          </label>
          {canEdit && (
            <button
              type="button"
              className="secondary"
              aria-label={`Delete item ${item.title}`}
              onClick={() => tracked(deleteItem)(item.id)}
            >
              Delete
            </button>
          )}
        </div>
      ))}
      {canEdit && (
        <>
          <div className="group-add">
            <input
              aria-label="New checklist item"
              placeholder="New checklist item"
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button type="button" onClick={tracked(addItem)} disabled={busy}>Add item</button>
          </div>
          <small>Checklist changes are saved right away.</small>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </fieldset>
  )
}

export default Checklist
