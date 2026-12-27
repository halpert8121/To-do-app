import { useState } from 'react'
import { describeError } from './errors'
import { supabase } from './supabase'

// Shown after someone opens the link in a password reset email.
function NewPassword({ email }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(describeError(error))
    // After it works, App.jsx notices the update and shows the boards.
  }

  return (
    <main className="auth">
      <h1>My to-do app</h1>
      <h2>Choose a new password</h2>
      <p>For {email}</p>
      <form onSubmit={handleSubmit}>
        <label htmlFor="new-password">New password</label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <small>At least 8 characters.</small>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? 'Please wait...' : 'Save new password'}
        </button>
      </form>
    </main>
  )
}

export default NewPassword
