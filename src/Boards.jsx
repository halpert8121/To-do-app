import { useEffect, useState } from 'react'
import TitleForm from './TitleForm'
import { describeError } from './errors'
import { supabase } from './supabase'

function Boards() {
  const [boards, setBoards] = useState(null) // null = still loading
  const [renamingId, setRenamingId] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    // The database only returns boards that belong to the logged-in user.
    supabase
      .from('boards')
      .select('id, title')
      .order('created_at')
      .then(({ data, error }) => {
        if (error) setError(`Could not load boards: ${describeError(error)}`)
        else setBoards(data)
      })
  }, [])

  async function createBoard(title) {
    setError('')
    const { data, error } = await supabase
      .from('boards')
      .insert({ title })
      .select('id, title')
      .single()
    if (error) {
      setError(`Could not create the board: ${describeError(error)}`)
      return false
    }
    setBoards((current) => [...(current ?? []), data])
    return true
  }

  async function renameBoard(id, title) {
    setError('')
    const { data, error } = await supabase
      .from('boards')
      .update({ title })
      .eq('id', id)
      .select('id, title')
      .single()
    if (error) {
      setError(`Could not rename the board: ${describeError(error)}`)
      return false
    }
    setBoards((current) => current.map((board) => (board.id === id ? data : board)))
    setRenamingId(null)
    return true
  }

  async function deleteBoard(board) {
    if (!window.confirm(`Delete "${board.title}"? This can't be undone.`)) return
    setError('')
    const { error } = await supabase.from('boards').delete().eq('id', board.id)
    if (error) {
      setError(`Could not delete the board: ${describeError(error)}`)
      return
    }
    setBoards((current) => current.filter((item) => item.id !== board.id))
  }

  return (
    <main className="page">
      <h1>Your boards</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <TitleForm label="New board name" buttonText="Create board" onSave={createBoard} />

      {boards === null && !error && <p>Loading...</p>}
      {boards?.length === 0 && <p>No boards yet. Create your first one above.</p>}

      <ul className="boards">
        {boards?.map((board) => (
          <li key={board.id}>
            {renamingId === board.id ? (
              <TitleForm
                label="Board name"
                buttonText="Save"
                initialTitle={board.title}
                onSave={(title) => renameBoard(board.id, title)}
                onCancel={() => setRenamingId(null)}
              />
            ) : (
              <>
                <a href={`#board=${board.id}`}>{board.title}</a>
                <button type="button" className="secondary" onClick={() => setRenamingId(board.id)}>
                  Rename
                </button>
                <button type="button" className="secondary" onClick={() => deleteBoard(board)}>
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </main>
  )
}

export default Boards
