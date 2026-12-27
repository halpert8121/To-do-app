import { useEffect, useState } from 'react'
import { supabase } from './supabase'

function BoardPage({ boardId }) {
  const [board, setBoard] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase
      .from('boards')
      .select('id, title')
      .eq('id', boardId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setError(`Could not open the board: ${error.message}`)
        else if (!data) setError('Board not found.')
        else setBoard(data)
      })
  }, [boardId])

  return (
    <main className="page">
      <a href="#">Back to your boards</a>
      {error && <p className="error" role="alert">{error}</p>}
      {!board && !error && <p>Loading...</p>}
      {board && (
        <>
          <h1>{board.title}</h1>
          <p>Your lists will go here.</p>
        </>
      )}
    </main>
  )
}

export default BoardPage
