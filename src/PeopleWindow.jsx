import { useEffect, useRef, useState } from 'react'
import { describeError } from './errors'
import { supabase } from './supabase'

// Shows who is on the board. The owner can also invite people, change roles and remove members.
function PeopleWindow({ board, userId, isOwner, onClose, onLeft }) {
  const boardId = board.id
  const dialog = useRef(null)
  const [people, setPeople] = useState([])
  const [invites, setInvites] = useState([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('editor')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loadCount, setLoadCount] = useState(0) // adding 1 loads everything again

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  useEffect(() => {
    supabase.rpc('board_people', { target_board: boardId }).then(({ data, error }) => {
      if (error) setError(`Could not load the members: ${describeError(error)}`)
      else setPeople(data)
    })
    if (!isOwner) return
    supabase
      .from('board_invites')
      .select('id, email, role')
      .eq('board_id', boardId)
      .order('created_at')
      .then(({ data, error }) => {
        if (error) setError(`Could not load the invites: ${describeError(error)}`)
        else setInvites(data)
      })
    // The board is loaded again after every live update, so this list stays up to date too.
  }, [board, boardId, isOwner, loadCount])

  // Runs one change, then loads the list again so it shows what the database really has.
  async function run(request, problem) {
    setError('')
    setNotice('')
    setBusy(true)
    const { error } = await request
    setBusy(false)
    setLoadCount((count) => count + 1)
    if (error) setError(problem ? `${problem}: ${describeError(error)}` : describeError(error))
    return !error
  }

  async function handleInvite(event) {
    event.preventDefault()
    const saved = await run(
      supabase.rpc('invite_member', {
        target_board: boardId,
        invitee_email: email,
        invitee_role: role,
      }),
    )
    if (!saved) return
    setNotice(`Invite saved. It's waiting for ${email.trim()} inside the app; no email is sent.`)
    setEmail('')
  }

  function cancelInvite(invite) {
    run(supabase.from('board_invites').delete().eq('id', invite.id), 'Could not cancel the invite')
  }

  function changeRole(person, newRole) {
    run(
      supabase
        .from('board_members')
        .update({ role: newRole })
        .eq('board_id', boardId)
        .eq('user_id', person.user_id),
      'Could not change the role',
    )
  }

  function deleteMember(memberId) {
    return supabase
      .from('board_members')
      .delete()
      .eq('board_id', boardId)
      .eq('user_id', memberId)
  }

  function removePerson(person) {
    if (!window.confirm(`Remove ${person.email} from this board? Their work stays.`)) return
    run(deleteMember(person.user_id), 'Could not remove them')
  }

  async function leave() {
    if (!window.confirm('Leave this board? You need a new invite to come back.')) return
    if (await run(deleteMember(userId), 'Could not leave the board')) onLeft()
  }

  return (
    <dialog ref={dialog} className="card-window" aria-label="People on this board" onClose={onClose}>
      <h2>People on this board</h2>
      {people.map((person) => (
        <div key={person.user_id} className="group-row person">
          <span>
            {person.email}
            {person.user_id === userId && ' (you)'}
          </span>
          {isOwner && person.role !== 'owner' ? (
            <>
              <select
                aria-label={`Role for ${person.email}`}
                value={person.role}
                disabled={busy}
                onChange={(event) => changeRole(person, event.target.value)}
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="button"
                className="secondary"
                aria-label={`Remove ${person.email}`}
                disabled={busy}
                onClick={() => removePerson(person)}
              >
                Remove
              </button>
            </>
          ) : (
            <span className="badge">{person.role}</span>
          )}
        </div>
      ))}

      {error && <p className="error" role="alert">{error}</p>}

      {isOwner && (
        <form onSubmit={handleInvite}>
          <fieldset className="group">
            <legend>Invite someone</legend>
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
            {notice && <p className="notice" role="status">{notice}</p>}
            <button type="submit" disabled={busy}>Invite</button>
          </fieldset>
        </form>
      )}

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
                disabled={busy}
                onClick={() => cancelInvite(invite)}
              >
                Cancel
              </button>
            </div>
          ))}
        </fieldset>
      )}

      <div className="actions window-buttons">
        <button type="button" className="secondary" onClick={onClose}>Close</button>
        {!isOwner && (
          <button type="button" className="danger" onClick={leave} disabled={busy}>
            Leave board
          </button>
        )}
      </div>
    </dialog>
  )
}

export default PeopleWindow
