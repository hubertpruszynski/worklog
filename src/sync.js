import { cacheMonth, compareEntries, monthTotal, savedTotal, snapshotFor } from './insights.js'
import { problem } from './problem.js'

export function currentSnapshot(data, snapshot) {
  const row = data.history?.[data.month]
  return snapshot === data.snapshot && snapshot?.month === data.month &&
    !!row?.hashes && !row.stale && row.time === snapshot.time
}

function checkSettings(current, data, signal) {
  signal.throwIfAborted()
  if (current.accountId !== data.accountId || current.token !== data.token ||
      current.address !== data.address || current.extra !== data.extra) throw problem('settings')
}

export async function loadMonth(data, { read, commit, signal, recent = [], progress }) {
  const { month } = data
  const entries = await read(month, [...data.extra, ...recent], progress)
  signal.throwIfAborted()
  const saved = await savedTotal(entries, month, data)
  const snapshot = { month, entries, time: saved.time }
  await commit(current => {
    checkSettings(current, data, signal)
    if (current.month !== month) throw problem('settings')
    const previous = snapshotFor(current, month)
    if (previous) snapshot.changes = compareEntries(previous.entries, entries)
    const history = { ...current.history }
    const last = current.snapshot
    if (last && !history[last.month]) history[last.month] = monthTotal(last.entries, last.time)
    history[month] = saved
    return { snapshot, cache: cacheMonth(current, snapshot), history }
  })
  return snapshot
}

export async function loadHistory(data, months, { read, commit, signal, today, progress, details }) {
  for (const [index, month] of months.entries()) {
    signal.throwIfAborted()
    const status = { index: index + 1, total: months.length, month }
    progress(status)
    const entries = await read(month, data.extra, (done, count) => {
      if (!signal.aborted && count) progress({ ...status, done, count })
    })
    signal.throwIfAborted()
    const saved = await savedTotal(entries, month, data, today)
    const result = { month, entries, time: saved.time }
    const updated = await commit(current => {
      checkSettings(current, data, signal)
      if (current.month === month || current.history?.[month]?.time > saved.time) return {}
      const cache = current.cache?.map(item => item.month === month ? result : item)
      const snapshot = current.snapshot?.month === month ? result : current.snapshot
      return { history: { ...current.history, [month]: saved }, cache, snapshot }
    })
    if (!signal.aborted && updated.history?.[month] === saved) details?.(result)
  }
}
