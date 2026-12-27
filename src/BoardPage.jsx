import { useEffect, useState } from 'react'
import List from './List'
import TitleForm from './TitleForm'
import { supabase } from './supabase'

function BoardPage({ boardId }) {
  const [board, setBoard] = useState(null)
  const [lists, setLists] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadBoard() {
      const [boardResult, listsResult] = await Promise.all([
        supabase.from('boards').select('id, title').eq('id', boardId).maybeSingle(),
        supabase
          .from('lists')
          .select('id, title, position')
          .eq('board_id', boardId)
          .order('position')
          .order('created_at'),
      ])
      const error = boardResult.error ?? listsResult.error
      if (error) {
        setError(`Could not open the board: ${error.message}`)
      } else if (!boardResult.data) {
        setError('Board not found.')
      } else {
        setLists(listsResult.data)
        setBoard(boardResult.data)
      }
    }
    loadBoard()
  }, [boardId])

  async function addList(title) {
    setError('')
    // A new list goes after the last one.
    const position = (lists.at(-1)?.position ?? 0) + 1
    const { data, error } = await supabase
      .from('lists')
      .insert({ board_id: boardId, title, position })
      .select('id, title, position')
      .single()
    if (error) {
      setError(`Could not add the list: ${error.message}`)
      return false
    }
    setLists((current) => [...current, data])
    return true
  }

  async function renameList(id, title) {
    setError('')
    const { data, error } = await supabase
      .from('lists')
      .update({ title })
      .eq('id', id)
      .select('id, title, position')
      .single()
    if (error) {
      setError(`Could not rename the list: ${error.message}`)
      return false
    }
    setLists((current) => current.map((list) => (list.id === id ? data : list)))
    return true
  }

  async function deleteList(list) {
    if (!window.confirm(`Delete "${list.title}" and everything in it? This can't be undone.`)) return
    setError('')
    const { error } = await supabase.from('lists').delete().eq('id', list.id)
    if (error) {
      setError(`Could not delete the list: ${error.message}`)
      return
    }
    setLists((current) => current.filter((item) => item.id !== list.id))
  }

  return (
    <main className="board-page">
      <a href="#">Back to your boards</a>
      {error && <p className="error" role="alert">{error}</p>}
      {!board && !error && <p>Loading...</p>}
      {board && (
        <>
          <h1>{board.title}</h1>
          <div className="lists">
            {lists.map((list) => (
              <List key={list.id} list={list} onRename={renameList} onDelete={deleteList} />
            ))}
            <div className="list">
              <TitleForm label="New list name" buttonText="Add list" onSave={addList} />
            </div>
          </div>
        </>
      )}
    </main>
  )
}

export default BoardPage
