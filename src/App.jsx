import { useEffect, useState } from 'react'
import AuthForm from './AuthForm'
import BoardPage from './BoardPage'
import Boards from './Boards'
import NewPassword from './NewPassword'
import { describeError } from './errors'
import { supabase } from './supabase'
import './App.css'

// The open board is kept in the address (#board=...), so a refresh stays on it.
function getOpenBoardId() {
  return new URLSearchParams(window.location.hash.slice(1)).get('board')
}

function App() {
  // undefined = still checking, null = logged out, object = logged in
  const [session, setSession] = useState(undefined)
  const [resettingPassword, setResettingPassword] = useState(false)
  const [boardId, setBoardId] = useState(getOpenBoardId)
  const [error, setError] = useState('')

  useEffect(() => {
    // Runs once at startup, then again on every login and logout.
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      // The link in a password reset email logs you in, then you choose a new password.
      if (event === 'PASSWORD_RECOVERY') setResettingPassword(true)
      if (event === 'USER_UPDATED' || event === 'SIGNED_OUT') setResettingPassword(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const handleHashChange = () => setBoardId(getOpenBoardId())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  async function handleLogOut() {
    setError('')
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) setError(`Could not log out: ${describeError(error)}`)
    else window.location.hash = ''
  }

  if (session === undefined) return <p className="page">Loading...</p>
  if (session === null) return <AuthForm />
  if (resettingPassword) return <NewPassword email={session.user.email} />

  return (
    <>
      <header className="topbar">
        <strong>My to-do app</strong>
        <span className="user-email">{session.user.email}</span>
        <button type="button" onClick={handleLogOut}>Log out</button>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {/* The key gives each user and board a fresh screen with nothing left over. */}
      {boardId ? (
        <BoardPage key={`${session.user.id}-${boardId}`} boardId={boardId} userId={session.user.id} />
      ) : (
        <Boards key={session.user.id} userId={session.user.id} />
      )}
    </>
  )
}

export default App
