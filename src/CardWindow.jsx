import { useEffect, useRef, useState } from 'react'
import Checklist from './Checklist'
import LabelPicker from './LabelPicker'

function CardWindow({
  card,
  labels,
  canEdit,
  error,
  onSave,
  onDelete,
  onClose,
  onCreateLabel,
  onDeleteLabel,
  onChangeChecklist,
}) {
  const dialog = useRef(null)
  const [original] = useState(card) // the card as it was when this window opened
  const [title, setTitle] = useState(card.title)
  const [description, setDescription] = useState(card.description)
  const [dueDate, setDueDate] = useState(card.due_date ?? '')
  const [pickedIds, setPickedIds] = useState(card.label_ids)
  const [busy, setBusy] = useState(false)

  // Leave out any label that was deleted while this window was open.
  const labelExists = (id) => labels.some((label) => label.id === id)
  const labelIds = pickedIds.filter(labelExists)
  const addedLabels = labelIds.filter((id) => !original.label_ids.includes(id))
  const removedLabels = original.label_ids.filter((id) => labelExists(id) && !labelIds.includes(id))

  // Only what was changed here gets saved, so it can't undo someone else's work.
  const changes = {}
  if (title.trim() !== original.title) changes.title = title.trim()
  if (description !== original.description) changes.description = description
  if (dueDate !== (original.due_date ?? '')) changes.due_date = dueDate || null
  const hasChanges =
    Object.keys(changes).length > 0 || addedLabels.length > 0 || removedLabels.length > 0

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  function handleClose() {
    if (hasChanges && !window.confirm('Close without saving your changes?')) return
    onClose()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) return
    if (!hasChanges) {
      onClose()
      return
    }
    setBusy(true)
    const saved = await onSave(card.id, changes, addedLabels, removedLabels)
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
          readOnly={!canEdit}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />

        <label htmlFor="card-description">Description</label>
        <textarea
          id="card-description"
          rows={6}
          maxLength={10000}
          readOnly={!canEdit}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />

        <label htmlFor="card-due-date">Due date</label>
        <div className="actions">
          <input
            id="card-due-date"
            type="date"
            max="9999-12-31"
            readOnly={!canEdit}
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
          {canEdit && dueDate && (
            <button type="button" className="secondary" onClick={() => setDueDate('')}>
              Remove date
            </button>
          )}
        </div>

        <LabelPicker
          labels={labels}
          selectedIds={labelIds}
          canEdit={canEdit}
          onChange={setPickedIds}
          onCreate={onCreateLabel}
          onDelete={onDeleteLabel}
        />

        <Checklist
          cardId={card.id}
          items={card.checklist}
          canEdit={canEdit}
          onChange={(update) => onChangeChecklist(card.id, update)}
        />

        {error && <p className="error" role="alert">{error}</p>}

        <div className="actions window-buttons">
          {canEdit && <button type="submit" disabled={busy}>Save</button>}
          <button type="button" className="secondary" onClick={handleClose} disabled={busy}>
            {canEdit ? 'Cancel' : 'Close'}
          </button>
          {canEdit && (
            <button type="button" className="danger" onClick={handleDelete} disabled={busy}>
              Delete card
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}

export default CardWindow
