import { useState } from 'react'

const COLORS = ['green', 'yellow', 'orange', 'red', 'purple', 'blue']

function LabelPicker({ labels, selectedIds, canEdit, onChange, onCreate, onDelete }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [busy, setBusy] = useState(false)

  function toggle(id) {
    onChange(
      selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id],
    )
  }

  async function handleCreate() {
    if (!name.trim() || busy) return
    setBusy(true)
    const label = await onCreate(name.trim(), color)
    setBusy(false)
    if (label) {
      setName('')
      onChange([...selectedIds, label.id])
    }
  }

  function handleKeyDown(event) {
    // Enter adds the label instead of saving the whole card.
    if (event.key === 'Enter') {
      event.preventDefault()
      handleCreate()
    }
  }

  if (!canEdit) {
    return (
      <fieldset className="group">
        <legend>Labels</legend>
        <div className="badges">
          {selectedIds.length === 0 && 'None'}
          {labels
            .filter((label) => selectedIds.includes(label.id))
            .map((label) => (
              <span key={label.id} className={`badge label-${label.color}`}>{label.name}</span>
            ))}
        </div>
      </fieldset>
    )
  }

  return (
    <fieldset className="group">
      <legend>Labels</legend>
      {labels.length === 0 && <p>This board has no labels yet. Create one below.</p>}
      {labels.map((label) => (
        <div key={label.id} className="group-row label-row">
          <label>
            <input
              type="checkbox"
              checked={selectedIds.includes(label.id)}
              onChange={() => toggle(label.id)}
            />
            <span className={`badge label-${label.color}`}>{label.name}</span>
          </label>
          <button
            type="button"
            className="secondary"
            aria-label={`Delete label ${label.name}`}
            onClick={() => onDelete(label)}
          >
            Delete
          </button>
        </div>
      ))}
      <div className="group-add new-label">
        <input
          aria-label="New label name"
          placeholder="New label name"
          maxLength={50}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <select
          aria-label="New label color"
          value={color}
          onChange={(event) => setColor(event.target.value)}
        >
          {COLORS.map((option) => (
            <option key={option} value={option}>
              {option[0].toUpperCase() + option.slice(1)}
            </option>
          ))}
        </select>
        <button type="button" onClick={handleCreate} disabled={busy}>Add label</button>
      </div>
    </fieldset>
  )
}

export default LabelPicker
