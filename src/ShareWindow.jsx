import { useEffect, useRef, useState } from 'react'
import { describeError } from './errors'
import { supabase } from './supabase'

// Lets the board's owner invite people.
function ShareWindow({ boardId, onClose }) {
  const dialog = useRef(null)
  const [invites, setInvites] = useState([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('editor')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loadCount, setLoadCount] = useState(0) // adding 1 loads the invites again

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  useEffect(() => {
    supabase
      .from('board_invites')
      .select('id, email, role')
      .eq('board_id', boardId)
      .order('created_at')
      .then(({ data, error }) => {
        if (error) setError(`Could not load the invites: ${describeError(error)}`)
        else setInvites(data)
      })
  }, [boardId, loadCount])

  async function handleInvite(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    const { error } = await supabase.rpc('invite_member', {
      target_board: boardId,
      invitee_email: email,
      invitee_role: role,
    })
    if (error) {
      setError(describeError(error))
    } else {
      setNotice(`Invite saved. It's waiting for ${email.trim()} inside the app; no email is sent.`)
      setEmail('')
      setLoadCount((count) => count + 1)
    }
    setBusy(false)
  }

  async function cancelInvite(invite) {
    setError('')
    setNotice('')
    const { error } = await supabase.from('board_invites').delete().eq('id', invite.id)
    if (error) setError(`Could not cancel the invite: ${describeError(error)}`)
    else setInvites((current) => current.filter((item) => item.id !== invite.id))
  }

  return (
    <dialog ref={dialog} className="card-window" aria-label="Share this board" onClose={onClose}>
      <h2>Share this board</h2>
      <form onSubmit={handleInvite}>
        <label htmlFor="invite-email">Email</label>
        <input
          id="invite-email"
          type="email"
          autoComplete="off"
          maxLength={254}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <label htmlFor="invite-role">They can</label>
        <select id="invite-role" value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="editor">Change lists and cards (editor)</option>
          <option value="viewer">Only look (viewer)</option>
        </select>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <div className="actions">
          <button type="submit" disabled={busy}>Invite</button>
          <button type="button" className="secondary" onClick={onClose}>Close</button>
        </div>
      </form>

      {invites.length > 0 && (
        <fieldset className="group">
          <legend>Waiting for an answer</legend>
          {invites.map((invite) => (
            <div key={invite.id} className="group-row person">
              <span>{invite.email}</span>
              <span className="badge">{invite.role}</span>
              <button
                type="button"
                className="secondary"
                aria-label={`Cancel invite for ${invite.email}`}
                onClick={() => cancelInvite(invite)}
              >
                Cancel
              </button>
            </div>
          ))}
        </fieldset>
      )}
    </dialog>
  )
}

export default ShareWindow
