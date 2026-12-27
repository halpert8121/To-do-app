import { useState } from 'react'

// A one-line form for naming something. onSave returns true if it worked.
function TitleForm({ label, buttonText, initialTitle = '', maxLength = 100, onSave, onCancel }) {
  const [title, setTitle] = useState(initialTitle)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    const saved = await onSave(title.trim())
    setBusy(false)
    if (saved) setTitle('')
  }

  return (
    <form className="title-form" onSubmit={handleSubmit}>
      <input
        aria-label={label}
        placeholder={label}
        maxLength={maxLength}
        required
        autoFocus={Boolean(onCancel)}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <button type="submit" disabled={busy}>{buttonText}</button>
      {onCancel && (
        <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      )}
    </form>
  )
}

export default TitleForm
