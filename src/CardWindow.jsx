import { useEffect, useRef, useState } from 'react'
import Checklist from './Checklist'
import LabelPicker from './LabelPicker'

function CardWindow({
  card,
  labels,
  error,
  onSave,
  onDelete,
  onClose,
  onCreateLabel,
  onDeleteLabel,
  onChangeChecklist,
}) {
  const dialog = useRef(null)
  const [title, setTitle] = useState(card.title)
  const [description, setDescription] = useState(card.description)
  const [dueDate, setDueDate] = useState(card.due_date ?? '')
  const [pickedIds, setPickedIds] = useState(card.label_ids)
  const [busy, setBusy] = useState(false)

  // Leave out any label that was deleted while this window was open.
  const labelIds = pickedIds.filter((id) => labels.some((label) => label.id === id))
  const labelsChanged =
    labelIds.length !== card.label_ids.length ||
    labelIds.some((id) => !card.label_ids.includes(id))

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const hasChanges =
    title !== card.title ||
    description !== card.description ||
    dueDate !== (card.due_date ?? '') ||
    labelsChanged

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
      label_ids: labelIds,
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

        <LabelPicker
          labels={labels}
          selectedIds={labelIds}
          onChange={setPickedIds}
          onCreate={onCreateLabel}
          onDelete={onDeleteLabel}
        />

        <Checklist
          cardId={card.id}
          items={card.checklist}
          onChange={(update) => onChangeChecklist(card.id, update)}
        />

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
