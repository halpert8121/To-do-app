import { supabase } from './supabase'

// Decides when it's safe to load and show the newest version of a board.
// While someone is dragging or saving, updates wait, so nothing jumps around or goes backwards.
export function createUpdater(load, show) {
  let paused = 0
  let version = 0 // goes up with every change made here
  let latestLoad = 0
  let waiting = false
  let timer = null
  let stopped = false

  function request(delay = 150) {
    waiting = true
    if (timer !== null || stopped) return
    timer = setTimeout(run, delay)
  }

  async function run() {
    timer = null
    if (paused > 0 || stopped) return // resume() asks again
    waiting = false
    latestLoad += 1
    const thisLoad = latestLoad
    const startVersion = version
    const result = await load()
    if (stopped || thisLoad !== latestLoad) return
    // Something changed here while loading, so this result is already old.
    if (version !== startVersion) request()
    else show(result)
  }

  return {
    request,
    pause() {
      paused += 1
      version += 1
    },
    resume() {
      paused -= 1
      version += 1
      if (waiting) request()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}

// Joins the board's private channel. The database decides who may join.
export function listenToBoard(boardId, liveKey, onChanged, onStatus) {
  let channel = null
  let cancelled = false

  // Make sure the connection knows who is logged in before it asks to join.
  supabase.realtime.setAuth().then(() => {
    if (cancelled) return
    channel = supabase
      .channel(`board:${boardId}:${liveKey}`, { config: { private: true } })
      .on('broadcast', { event: 'changed' }, () => onChanged())
      .subscribe((status) => {
        if (cancelled) return
        onStatus(status === 'SUBSCRIBED')
        // Catch up on anything that happened before we were connected.
        if (status === 'SUBSCRIBED') onChanged()
      })
  })

  return () => {
    cancelled = true
    if (channel) supabase.removeChannel(channel)
  }
}
