import { elapsed } from './month.js'

export function compact(seconds) {
  if (!seconds) return '0 h'
  return elapsed(seconds).replace(/^0 h /, '').replace(/(^| )0 min( |$)/, '$1').trim()
}

export const balance = seconds => (seconds > 0 ? '+' : seconds < 0 ? '−' : '') + compact(Math.abs(seconds))

export function forecast({ days, required, total }, today) {
  const left = days.filter(d => d.target && d.date >= today).length
  const remaining = Math.max(0, required * 3600 - total)
  return { left, remaining, average: left ? Math.ceil(remaining / left) : null }
}

export function weeks(days, today) {
  const result = []
  for (const day of days) {
    if (day.date >= today) break
    if (!result.length || day.weekday === 1) result.push({ from: day.date, total: 0, required: 0 })
    const week = result.at(-1)
    week.to = day.date
    week.total += day.seconds
    if (day.target) week.required += 28800
    week.balance = week.total - week.required
  }
  return result
}

export function annualLeave(marks, year, today) {
  const groups = { used: [], planned: [], unpaid: [], lieu: [] }
  for (const date of Object.keys(marks).sort()) {
    if (!date.startsWith(`${year}-`)) continue
    const kind = marks[date]
    if (kind === 'paid') groups[date <= today ? 'used' : 'planned'].push(date)
    if (kind === 'unpaid' || kind === 'lieu') groups[kind].push(date)
  }
  return groups
}

export function spaces(entries) {
  const groups = new Map()
  for (const entry of entries) {
    const name = entry.key.split('-')[0]
    if (!groups.has(name)) groups.set(name, { name, total: 0, logs: [] })
    const group = groups.get(name)
    group.total += entry.seconds
    group.logs.push(entry)
  }
  return [...groups.values()].sort((a, b) => b.total - a.total)
}

export function analyze(entries) {
  const projects = spaces(entries).map(({ name, total, logs }) => {
    const issues = new Map()
    for (const log of logs) issues.set(log.key, (issues.get(log.key) || 0) + log.seconds)
    return { name, total, issues }
  })
  const matches = new Map()
  for (const entry of entries) {
    const signature = `${entry.key}/${entry.time}/${entry.seconds}`
    if (!matches.has(signature)) matches.set(signature, [])
    matches.get(signature).push(entry)
  }
  return {
    projects,
    duplicates: [...matches.values()].filter(group => group.length > 1)
  }
}

export function monthTotal(entries, time = Date.now()) {
  return { time, total: entries.reduce((sum, entry) => sum + entry.seconds, 0) }
}

export function compareEntries(previous, entries) {
  if (previous.some(entry => !entry.id)) return null
  const old = new Map(previous.map(entry => [entry.id, entry]))
  const changes = []
  for (const entry of entries) {
    const before = old.get(entry.id)
    if (!before) changes.push({ kind: 'Added', entry })
    else if (before.time !== entry.time || before.seconds !== entry.seconds || before.key !== entry.key ||
      before.summary !== entry.summary || (before.comment !== undefined && before.comment !== entry.comment)) {
      changes.push({ kind: 'Edited', entry, before })
    }
    old.delete(entry.id)
  }
  for (const entry of old.values()) changes.push({ kind: 'Removed', entry })
  return changes
}
