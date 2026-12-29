import { useEffect, useState } from 'react'
import Invites from './Invites'
import TitleForm from './TitleForm'
import { describeError } from './errors'
import { getRole } from './roles'
import { supabase } from './supabase'

const BOARD_FIELDS = 'id, title, user_id, board_members (user_id, role)'

function Boards({ userId }) {
  const [boards, setBoards] = useState(null) // null = still loading
  const [renamingId, setRenamingId] = useState(null)
  const [error, setError] = useState('')
  const [loadCount, setLoadCount] = useState(0) // adding 1 loads the boards again

  useEffect(() => {
    // The database only returns boards that the logged-in user is on.
    supabase
      .from('boards')
      .select(BOARD_FIELDS)
      .order('created_at')
      .then(({ data, error }) => {
        if (error) setError(`Could not load boards: ${describeError(error)}`)
        else setBoards(data)
      })
  }, [loadCount])

  async function createBoard(title) {
    setError('')
    const { data, error } = await supabase
      .from('boards')
      .insert({ title })
      .select(BOARD_FIELDS)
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
      .select(BOARD_FIELDS)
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
      <Invites onAccepted={() => setLoadCount((count) => count + 1)} />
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
                {getRole(board, userId) === 'owner' ? (
                  <>
                    <button type="button" className="secondary" onClick={() => setRenamingId(board.id)}>
                      Rename
                    </button>
                    <button type="button" className="secondary" onClick={() => deleteBoard(board)}>
                      Delete
                    </button>
                  </>
                ) : (
                  <span className="badge">Shared with you: {getRole(board, userId)}</span>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </main>
  )
}

export default Boards
