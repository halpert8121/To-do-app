import { useEffect, useRef, useState } from 'react'

function CardWindow({ card, error, onSave, onDelete, onClose }) {
  const dialog = useRef(null)
  const [title, setTitle] = useState(card.title)
  const [description, setDescription] = useState(card.description)
  const [dueDate, setDueDate] = useState(card.due_date ?? '')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const hasChanges =
    title !== card.title || description !== card.description || dueDate !== (card.due_date ?? '')

  function handleClose() {
    if (hasChanges && !window.confirm('Close without saving your changes?')) return
    onClose()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    const saved = await onSave(card.id, {
      title: title.trim(),
      description,
      due_date: dueDate || null,
    })
    setBusy(false)
    if (saved) onClose()
  }

  async function handleDelete() {
    setBusy(true)
    await onDelete(card)
    setBusy(false)
  }

  return (
    <dialog
      ref={dialog}
      className="card-window"
      aria-label="Card details"
      onCancel={(event) => {
        // Esc was pressed.
        event.preventDefault()
        handleClose()
      }}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <label htmlFor="card-title">Title</label>
        <input
          id="card-title"
          maxLength={200}
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />

        <label htmlFor="card-description">Description</label>
        <textarea
          id="card-description"
          rows={6}
          maxLength={10000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />

        <label htmlFor="card-due-date">Due date</label>
        <div className="actions">
          <input
            id="card-due-date"
            type="date"
            max="9999-12-31"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
          {dueDate && (
            <button type="button" className="secondary" onClick={() => setDueDate('')}>
              Remove date
            </button>
          )}
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        <div className="actions window-buttons">
          <button type="submit" disabled={busy}>Save</button>
          <button type="button" className="secondary" onClick={handleClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="danger" onClick={handleDelete} disabled={busy}>
            Delete card
          </button>
        </div>
      </form>
    </dialog>
  )
}

export default CardWindow
