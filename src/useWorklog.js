import { useCallback, useEffect, useRef, useState } from 'react'
import { jira, identity, worklogs } from './jira.js'
import { latest, locks, save } from './vault.js'
import { cacheMonth, compareEntries, monthTotal, savedTotal, snapshotFor } from './insights.js'

export function useWorklog({ vault, data: initial }) {
  const [data, setData] = useState(initial)
  const [sync, setSync] = useState({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const controller = useRef(null)
  const recentWrites = useRef(new Map())
  const pending = useRef(Promise.resolve(initial))
  const { address, token, accountId, month, extra } = data

  // Merge against the latest saved profile, including edits made during a sync.
  const enqueue = useCallback(operation => {
    const previous = pending.current
    const task = previous.then(async current => {
      const updated = await operation(current)
      setData(updated)
      return updated
    })
    pending.current = task.catch(() => previous)
    return task
  }, [])
  const commit = useCallback(patch => enqueue(async current => {
    const updated = { ...current, ...typeof patch === 'function' ? patch(current) : patch }
    await save(vault, updated)
    return updated
  }), [enqueue, vault])

  useEffect(() => {
    function receive({ data: message }) {
      if (message?.id !== vault.id || message.revision <= vault.revision) return
      enqueue(async current => {
        const next = await latest(vault)
        if (!next) return current
        if (next.extra.join() === current.extra.join()) next.extra = current.extra
        if (next.snapshot?.time === current.snapshot?.time && next.snapshot?.month === current.snapshot?.month) {
          next.snapshot = current.snapshot
        } else if (next.snapshot?.month === next.month && navigator.onLine) {
          // A slow response here must not replace the completed sync from another tab.
          controller.current?.abort()
          setSync({ state: 'ready', snapshot: next.snapshot })
        }
        return next
      }).catch(() => setSync({ state: 'failed', message: 'Cannot read changes from another tab. Reload Worklog.' }))
    }
    locks?.addEventListener('message', receive)
    return () => locks?.removeEventListener('message', receive)
  }, [enqueue, vault])

  function stop() {
    controller.current?.abort()
    if (sync.state === 'loading') setSync({ state: 'cancelled', message: 'Sync cancelled. Refresh to enable exports.' })
    return pending.current
  }
  const refresh = useCallback(() => {
    controller.current?.abort()
    setSync({ state: 'loading' })
    setAttempt(n => n + 1)
  }, [])
  function refreshWritten(key) {
    // JQL can lag behind a successful write. Read the issue directly as well.
    recentWrites.current.set(month, new Set([...(recentWrites.current.get(month) ?? []), key]))
    refresh()
  }
  function cancel() {
    controller.current?.abort()
    setSync({ state: 'cancelled', message: 'Sync cancelled. Refresh to enable exports.' })
  }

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
      const request = jira({ address, token }, signal, (attempt, delay) => {
        if (!signal.aborted) setSync({ state: 'loading', message: `Retry ${attempt} of 2 in ${Math.ceil(delay / 1000)} s…` })
      })
      await identity(request, accountId)
      const keys = [...extra, ...(recentWrites.current.get(month) ?? [])]
      const entries = await worklogs(request, accountId, month, keys, (done, count) => {
        if (!signal.aborted && count) setSync({ state: 'loading', message: `Fetching worklogs · ${done}/${count} issues` })
      })
      const saved = await savedTotal(entries, month, data)
      if (signal.aborted) return
      const snapshot = { month, entries, time: saved.time }
      await commit(current => {
        if (current.month !== month || signal.aborted) throw new DOMException('Cancelled', 'AbortError')
        const previous = snapshotFor(current, month)
        if (previous) snapshot.changes = compareEntries(previous.entries, entries)
        const history = { ...current.history }
        const last = current.snapshot
        if (last && !history[last.month]) history[last.month] = monthTotal(last.entries, last.time)
        history[month] = saved
        return { snapshot, cache: cacheMonth(current, snapshot), history }
      })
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
  return { data, sync, available, refresh, refreshWritten, commit, stop, cancel }
}
