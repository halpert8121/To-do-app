import { useState } from 'react'
import { describeError } from './errors'
import { APP_URL, emailLinkFailed, supabase } from './supabase'

const TEXT = {
  login: { heading: 'Log in', button: 'Log in' },
  signup: { heading: 'Create an account', button: 'Sign up' },
  forgot: { heading: 'Reset your password', button: 'Send reset link' },
}

function AuthForm() {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(
    emailLinkFailed ? 'That email link has expired or was already used. Log in, or get a new one.' : '',
  )
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  function sendRequest() {
    if (mode === 'forgot') {
      return supabase.auth.resetPasswordForEmail(email, { redirectTo: APP_URL })
    }
    if (mode === 'signup') {
      return supabase.auth.signUp({ email, password, options: { emailRedirectTo: APP_URL } })
    }
    return supabase.auth.signInWithPassword({ email, password })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    const { data, error } = await sendRequest()
    setBusy(false)

    if (error) {
      setError(describeError(error))
    } else if (mode === 'forgot') {
      // Supabase doesn't say whether the account exists, so strangers can't check.
      switchMode('login')
      setNotice('If that email has an account, a reset link is on its way. Check your inbox.')
    } else if (!data.session) {
      // Signing up doesn't log you in until the email is confirmed.
      switchMode('login')
      setNotice('Check your inbox for a confirmation link. Already have an account? Just log in.')
    }
    // After a successful login, App.jsx notices the new session and changes the screen.
  }

  function switchMode(newMode) {
    setMode(newMode)
    setPassword('')
    setError('')
    setNotice('')
  }

  return (
    <main className="auth">
      <h1>My to-do app</h1>
      <h2>{TEXT[mode].heading}</h2>

      <form onSubmit={handleSubmit}>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        {mode !== 'forgot' && (
          <>
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={mode === 'signup' ? 8 : undefined}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {mode === 'signup' && <small>At least 8 characters.</small>}
          </>
        )}

        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}

        <button type="submit" disabled={busy}>
          {busy ? 'Please wait...' : TEXT[mode].button}
        </button>
      </form>

      <div className="auth-links">
        {mode === 'login' ? (
          <>
            <button type="button" className="link" onClick={() => switchMode('forgot')} disabled={busy}>
              Forgot your password?
            </button>
            <button type="button" className="link" onClick={() => switchMode('signup')} disabled={busy}>
              New here? Create an account
            </button>
          </>
        ) : (
          <button type="button" className="link" onClick={() => switchMode('login')} disabled={busy}>
            Back to log in
          </button>
        )}
      </div>
    </main>
  )
}

export default AuthForm
