import { useState } from 'react'
import { supabase } from './supabase'

// Friendlier wording for the errors people are most likely to see.
const ERROR_MESSAGES = {
  invalid_credentials: 'Wrong email or password.',
  email_not_confirmed: 'Please confirm your email first. Check your inbox for the link.',
  email_address_not_authorized:
    'Supabase can only send test emails to the address on your Supabase account.',
  over_email_send_rate_limit: 'Too many emails sent. Please wait an hour and try again.',
}

function AuthForm() {
  const [isSignUp, setIsSignUp] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)

    const { data, error } = isSignUp
      ? await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
        })
      : await supabase.auth.signInWithPassword({ email, password })

    setBusy(false)

    if (error) {
      setError(ERROR_MESSAGES[error.code] ?? error.message)
    } else if (!data.session) {
      // Signing up doesn't log you in until the email is confirmed.
      setPassword('')
      setIsSignUp(false)
      setNotice('Check your inbox for a confirmation link. Already have an account? Just log in.')
    }
    // After a successful login, App.jsx notices the new session and changes the screen.
  }

  function switchMode() {
    setIsSignUp(!isSignUp)
    setError('')
    setNotice('')
  }

  return (
    <main className="auth">
      <h1>My to-do app</h1>
      <h2>{isSignUp ? 'Create an account' : 'Log in'}</h2>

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

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete={isSignUp ? 'new-password' : 'current-password'}
          minLength={isSignUp ? 8 : undefined}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {isSignUp && <small>At least 8 characters.</small>}

        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}

        <button type="submit" disabled={busy}>
          {busy ? 'Please wait...' : isSignUp ? 'Sign up' : 'Log in'}
        </button>
      </form>

      <button type="button" className="link" onClick={switchMode} disabled={busy}>
        {isSignUp ? 'Already have an account? Log in' : 'New here? Create an account'}
      </button>
    </main>
  )
}

export default AuthForm
