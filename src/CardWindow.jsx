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
  tracked,
}) {
  const dialog = useRef(null)
  // Only what was changed here is kept in these, so everything else stays live.
  const [drafts, setDrafts] = useState({}) // title, description and due_date
  const [labelChanges, setLabelChanges] = useState({}) // label id: true to add, false to take off
  const [busy, setBusy] = useState(false)

  const title = drafts.title ?? card.title
  const description = drafts.description ?? card.description
  const dueDate = drafts.due_date ?? card.due_date ?? ''
  const setDraft = (field, value) => setDrafts((current) => ({ ...current, [field]: value }))

  const isOnCard = (id) => card.label_ids.includes(id)
  const labelIds = labels.map((label) => label.id).filter((id) => labelChanges[id] ?? isOnCard(id))
  const addedLabels = labelIds.filter((id) => !isOnCard(id))
  const removedLabels = labels
    .map((label) => label.id)
    .filter((id) => isOnCard(id) && !labelIds.includes(id))

  // Only what was changed here gets saved, so it can't undo someone else's work.
  const changes = {}
  if (title.trim() !== card.title) changes.title = title.trim()
  if (description !== card.description) changes.description = description
  if (dueDate !== (card.due_date ?? '')) changes.due_date = dueDate || null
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
          onChange={(event) => setDraft('title', event.target.value)}
        />

        <label htmlFor="card-description">Description</label>
        <textarea
          id="card-description"
          rows={6}
          maxLength={10000}
          readOnly={!canEdit}
          value={description}
          onChange={(event) => setDraft('description', event.target.value)}
        />

        <label htmlFor="card-due-date">Due date</label>
        <div className="actions">
          <input
            id="card-due-date"
            type="date"
            max="9999-12-31"
            readOnly={!canEdit}
            value={dueDate}
            onChange={(event) => setDraft('due_date', event.target.value)}
          />
          {canEdit && dueDate && (
            <button type="button" className="secondary" onClick={() => setDraft('due_date', '')}>
              Remove date
            </button>
          )}
        </div>

        <LabelPicker
          labels={labels}
          selectedIds={labelIds}
          canEdit={canEdit}
          onToggle={(id, on) => setLabelChanges((current) => ({ ...current, [id]: on }))}
          onCreate={onCreateLabel}
          onDelete={onDeleteLabel}
        />

        <Checklist
          cardId={card.id}
          items={card.checklist}
          canEdit={canEdit}
          onChange={(update) => onChangeChecklist(card.id, update)}
          tracked={tracked}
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
