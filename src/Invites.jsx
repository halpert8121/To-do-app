import { useEffect, useState } from 'react'
import { describeError } from './errors'
import { supabase } from './supabase'

// Invites waiting for the logged-in user.
function Invites({ onAccepted }) {
  const [invites, setInvites] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.rpc('my_invites').then(({ data, error }) => {
      if (error) setError(`Could not load your invites: ${describeError(error)}`)
      else setInvites(data)
    })
  }, [])

  async function answer(invite, accept) {
    setError('')
    setBusy(true)
    const { error } = await supabase.rpc('answer_invite', { invite_id: invite.id, accept })
    setBusy(false)
    if (error) {
      setError(`Could not answer the invite: ${describeError(error)}`)
      return
    }
    setInvites((current) => current.filter((item) => item.id !== invite.id))
    if (accept) onAccepted()
  }

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {invites.length > 0 && (
        <section className="invites" aria-label="Invites">
          <h2>Invites</h2>
          {invites.map((invite) => (
            <div key={invite.id} className="invite">
              <p>
                <strong>{invite.invited_by}</strong> invited you to{' '}
                <strong>{invite.board_title}</strong> as {describeRole(invite.role)}.
              </p>
              <button type="button" onClick={() => answer(invite, true)} disabled={busy}>
                Accept
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => answer(invite, false)}
                disabled={busy}
              >
                Decline
              </button>
            </div>
          ))}
        </section>
      )}
    </>
  )
}

function describeRole(role) {
  return role === 'editor' ? 'an editor' : 'a viewer'
}

export default Invites
