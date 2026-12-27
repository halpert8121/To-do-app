import { useEffect, useState } from 'react'
import { checkConnection } from './supabase'
import './App.css'

function App() {
  const [status, setStatus] = useState('Connecting...')

  useEffect(() => {
    checkConnection()
      .then(() => setStatus('Connected'))
      .catch((error) => setStatus(`Not connected: ${error.message}`))
  }, [])

  return (
    <main className="page">
      <h1>My to-do app</h1>
      <p role="status">{status}</p>
    </main>
  )
}

export default App
