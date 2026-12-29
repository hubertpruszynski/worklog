import { useCallback, useEffect, useRef, useState } from 'react'
import { jira, identity, worklogs } from './jira.js'
import { save } from './vault.js'

export function useWorklog({ vault, data: initial }) {
  const [data, setData] = useState(initial)
  const [sync, setSync] = useState({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const controller = useRef(null)
  const pending = useRef(Promise.resolve(initial))
  const { address, token, accountId, month, extra } = data

  // Merge against the latest saved profile, including edits made during a sync.
  const commit = useCallback(patch => {
    const previous = pending.current
    const task = previous.then(async current => {
      const updated = { ...current, ...patch }
      await save(vault, updated)
      setData(updated)
      return updated
    })
    pending.current = task.catch(() => previous)
    return task
  }, [vault])

  function stop() {
    controller.current?.abort()
    return pending.current
  }
  const refresh = useCallback(() => {
    controller.current?.abort()
    setSync({ state: 'loading' })
    setAttempt(n => n + 1)
  }, [])

  useEffect(() => {
    let hiddenAt
    function visibility() {
      if (document.hidden) hiddenAt = Date.now()
      else if (Date.now() - hiddenAt >= 300000) refresh()
    }
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [refresh])

  useEffect(() => {
    if (!token || !navigator.onLine) {
      setSync({ state: token ? 'offline' : 'disconnected' })
      return
    }
    const current = new AbortController()
    controller.current = current
    const { signal } = current
    setSync({ state: 'loading' })
    async function readMonth() {
      const request = jira({ address, token }, signal)
      await identity(request, accountId)
      const entries = await worklogs(request, accountId, month, extra)
      if (signal.aborted) return
      const snapshot = { month, entries, time: Date.now() }
      await commit({ snapshot })
      if (!signal.aborted) setSync({ state: 'ready', snapshot })
    }
    readMonth().catch(error => {
      if (signal.aborted) return
      current.abort()
      setSync({ state: 'failed', message: error.message })
    })
    return () => current.abort()
  }, [address, token, accountId, month, extra, attempt, commit])

  const available = sync.state === 'ready' && sync.snapshot === data.snapshot &&
    data.snapshot?.month === month && navigator.onLine
  return { data, sync, available, refresh, commit, stop }
}
