import { useEffect, useState } from 'react'
import AuthForm from './AuthForm'
import { supabase } from './supabase'
import './App.css'

function App() {
  // undefined = still checking, null = logged out, object = logged in
  const [session, setSession] = useState(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    // Runs once at startup, then again on every login and logout.
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  async function handleLogOut() {
    setError('')
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) setError(`Could not log out: ${error.message}`)
  }

  if (session === undefined) return <p className="page">Loading...</p>
  if (session === null) return <AuthForm />

  return (
    <>
      <header className="topbar">
        <strong>My to-do app</strong>
        <span className="user-email">{session.user.email}</span>
        <button type="button" onClick={handleLogOut}>Log out</button>
      </header>
      <main className="page">
        {error && <p className="error" role="alert">{error}</p>}
        <h1>You are logged in</h1>
        <p>Your boards will go here.</p>
      </main>
    </>
  )
}

export default App
