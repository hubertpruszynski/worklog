import { cell, contractAt, duration, elapsed, isSaturdayOff, report, shift, shortDate } from './month.js'

export function compact(seconds) {
  if (!seconds) return '0 h'
  return elapsed(seconds).replace(/^0 h /, '').replace(/(^| )0 min( |$)/, '$1').trim()
}

export const balance = seconds => (seconds > 0 ? '+' : seconds < 0 ? '−' : '') + compact(Math.abs(seconds))

export function previousBalance(data, month) {
  const previous = shift(`${month}-01`, 0, -1).slice(0, 7)
  const record = data.closing?.[previous]
  if (!record?.sent || !record.closed) return
  const { submitted } = record
  if (submitted) return { previous, carry: submitted.total - submitted.required * 3600 }
  // Older releases stored fingerprints rather than the submitted hours.
  const saved = data.history?.[previous]
  if (!record.baseline || !saved?.hashes || saved.stale || submissionChanged(data, previous)) return { previous, carry: null }
  const { required } = report(previous, [], data.marks, contractAt(data.contracts, previous))
  return { previous, carry: saved.total - required * 3600 }
}

export function forecast({ days, required, plan = required * 3600, total }, today) {
  const left = days.filter(d => d.target && d.date >= today).length
  const remaining = Math.max(0, plan - total)
  return { left, remaining, average: left ? Math.ceil(remaining / left) : null }
}

export function paceHints(result, today) {
  const { days, dueHours, plan, carry } = result
  const current = days.find(d => d.date === today)
  if (!current || !plan) return []
  const past = days.filter(d => d.date < today).reduce((sum, day) => sum + day.seconds, 0)
  const ahead = past + (carry ?? 0) - dueHours * 3600
  const needed = plan - past - current.seconds
  if (needed <= 0) return ['Monthly target reached']
  const hints = []
  if (current.target && ahead > 0) {
    const left = Math.max(0, 28800 - current.seconds)
    if (left) hints.push(`Today can be ${compact(Math.min(ahead, left))} shorter if you log 8 h on later workdays.`)
  }
  if (past && dueHours) {
    const pace = past / (dueHours / 8)
    let remaining = needed
    for (const day of days) {
      if (!day.target || day.date < today) continue
      remaining -= day === current ? Math.max(0, pace - current.seconds) : pace
      if (remaining <= 0.001) {
        hints.push(`At your current pace: ${shortDate(day.date)}`)
        break
      }
    }
    if (remaining > 0.001) hints.push(`At this pace: ${compact(Math.ceil(remaining / 60) * 60)} short at month-end`)
  }
  return hints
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
  const groups = { used: [], planned: [], unpaid: [], lieu: [], saturday: [] }
  for (const date of Object.keys(marks).sort()) {
    if (!date.startsWith(`${year}-`)) continue
    const kind = marks[date]
    if (kind === 'paid') groups[date <= today ? 'used' : 'planned'].push(date)
    if (kind === 'unpaid' || kind === 'lieu') groups[kind].push(date)
    if (isSaturdayOff(kind)) groups.saturday.push(date)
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
  const daily = {}
  for (const { date, seconds } of entries) daily[date] = (daily[date] || 0) + seconds
  const projects = Object.fromEntries(spaces(entries).map(s => [s.name, s.total]))
  return { time, total: entries.reduce((sum, entry) => sum + entry.seconds, 0), daily, projects }
}

export async function savedTotal(entries, month, data, today) {
  const hashes = await fingerprints(entries)
  const result = report(month, entries, data.marks, contractAt(data.contracts, month), today)
  const flags = health(result, analyze(entries).duplicates, hashes)
    .filter(f => f.label !== 'Work on leave').map(({ id, date, label }) => ({ id, date, future: label === 'Future worklog' }))
  return { ...monthTotal(entries), hashes, flags }
}

export function snapshotFor(data, month = data.month) {
  return data.snapshot?.month === month ? data.snapshot : data.cache?.find(item => item.month === month)
}

export function missingMonths(data, today) {
  const missing = []
  for (let d = `${today.slice(0, 7)}-01`; d >= `${Number(today.slice(0, 4)) - 1}-01-01` && d >= '2000'; d = shift(d, 0, -1)) {
    const month = d.slice(0, 7)
    const saved = data.history?.[month]
    if (month !== data.month && (!saved?.hashes || saved.stale)) missing.push(month)
  }
  return missing
}

export function cacheMonth(data, snapshot) {
  return [data.snapshot, ...data.cache ?? []].filter(item => item && item.month !== snapshot.month)
    .slice(0, 5).map(({ month, time, entries }) => ({ month, time, entries }))
}

export function yearReport(data, year, today) {
  const current = today.slice(0, 7)
  const totals = { logged: 0, target: 0, worked: 0, net: 0, invoices: 0, complete: 0 }
  const weekends = new Set(), projects = new Map()
  const rows = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    const contract = contractAt(data.contracts, month)
    const result = report(month, [], data.marks, contract, today, previousBalance(data, month))
    const saved = data.history?.[month]
    const record = data.closing?.[month]
    const issued = data.issued?.[month] && (contract.type === 'B2B' || record?.issuedNet != null)
    const amount = issued ? record?.issuedNet ?? result.invoice : null
    if (month <= current) {
      if (amount != null) {
        totals.net += amount
        totals.invoices++
      }
      if (saved?.daily && saved.projects) {
        totals.complete++
        totals.target += result.dueHours * 3600
        totals.logged += saved.total
        for (const [date, seconds] of Object.entries(saved.daily)) {
          if (!seconds) continue
          totals.worked++
          const weekday = new Date(date).getUTCDay()
          if (!weekday || weekday === 6) weekends.add(shift(date, weekday ? 0 : -1))
        }
        for (const [name, seconds] of Object.entries(saved.projects)) projects.set(name, (projects.get(name) || 0) + seconds)
      }
    }
    const invoice = issued ? 'Issued' : contract.type !== 'B2B' ? '—' : month > current ? 'Upcoming' : 'Pending'
    const flags = saved?.flags?.filter(f => !f.future || f.date > today) ?? []
    for (const date of [...result.paid, ...result.unpaid]) {
      if (saved?.daily?.[date]) flags.push({ id: flagId(date, 'Work on leave', saved.hashes) })
    }
    const status = closingStatus(data, month, saved?.hashes && { ...saved, flags }, result)
    const changed = submissionChanged(data, month)
    return { month, saved, invoice, amount, status, changed, required: result.required }
  })
  return { rows, totals, weekends: weekends.size, projects: [...projects].sort((a,b) => b[1] - a[1]) }
}

export function yearTsv({ rows, projects }, hidden) {
  const lines = [['Month', 'Logged', 'Required', 'Balance', 'Status', 'Invoice', ...hidden ? [] : ['Issued net (PLN)']]]
  for (const { month, saved, required, status, changed, invoice, amount } of rows) {
    lines.push([month, saved ? elapsed(saved.total) : '', duration(required * 3600),
      saved ? balance(saved.total - required * 3600) : '', changed ? `${status} (changed)` : status, invoice,
      ...hidden ? [] : [amount == null ? '' : (amount / 100).toFixed(2)]])
  }
  lines.push([], ['Jira space', 'Logged'], ...projects.map(([name, seconds]) => [cell(name), elapsed(seconds)]))
  return lines.map(row => row.join('\t')).join('\r\n') + '\r\n'
}

// Keep a per-day fingerprint for reconciliation, without retaining past worklog text.
export async function fingerprints(entries) {
  const days = new Map()
  for (const { id, date, time, key, summary, seconds, comment } of entries) {
    if (!days.has(date)) days.set(date, [])
    days.get(date).push(JSON.stringify([id, time, key, summary, seconds, comment]))
  }
  return Object.fromEntries(await Promise.all([...days].map(async ([date, rows]) => {
    const bytes = new TextEncoder().encode(JSON.stringify(rows.sort()))
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    return [date, btoa(String.fromCharCode(...new Uint8Array(digest)))]
  })))
}

export function changedDates(before, after) {
  if (!before || !after) return []
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(date => before[date] !== after[date]).sort()
}

export function billingKey(data, month) {
  const { type, base } = contractAt(data.contracts, month)
  return JSON.stringify([data.name, type, base, Object.entries(data.marks).filter(([date]) => date.startsWith(month)).sort()])
}

function reportDifferences(since, oldHashes, oldBilling, hashes, billing) {
  const worklogs = changedDates(oldHashes, hashes)
  if (!worklogs.length && oldBilling === billing) return null
  const fields = []
  let calendar = []
  if (oldBilling !== billing) {
    try {
      const before = JSON.parse(oldBilling)
      const current = JSON.parse(billing)
      for (const [i, label] of ['Report name', 'Contract type', 'Monthly rate'].entries()) {
        if (before[i] !== current[i]) fields.push(label)
      }
      calendar = changedDates(Object.fromEntries(before[3]), Object.fromEntries(current[3]))
    } catch {
      fields.push('Previous billing details unavailable')
    }
  }
  return { since, worklogs, fields, calendar }
}

export function invoiceLink(value) {
  if (typeof value !== 'string' || value.length > 2048) return null
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url
  } catch { /* An empty or invalid address has no shortcut. */ }
  return null
}

export function closingProgress(data, result) {
  const { month } = data
  const record = data.closing?.[month] ?? {}
  const billing = billingKey(data, month)
  const hashes = data.history?.[month]?.hashes
  const review = record.confirmed && reportDifferences('confirmation', record.confirmHashes, record.confirmBilling, hashes, billing)
  const download = record.downloaded && reportDifferences('download', record.downloadHashes, record.downloadBilling, hashes, billing)
  const confirmed = !!(record.confirmed && hashes && record.confirmHashes && !review)
  const downloaded = !!(record.downloaded && hashes && record.downloadHashes && !download)
  const reportChanges = record.sent
    ? reportDifferences('submission', record.baseline, record.billing, hashes, billing)
    : review || download || null
  const b2b = contractAt(data.contracts, month).type === 'B2B'
  const changedInvoice = b2b && record.issuedNet != null && record.issuedNet !== result.invoice
  const issued = !!data.issued?.[month] && !changedInvoice
  const steps = b2b ? ['Review', 'Report', 'Invoice', 'Email'] : ['Review', 'Report', 'Email']
  const next = record.sent ? 'Done' : !confirmed ? 'Review' : !downloaded ? 'Report'
    : b2b && !issued ? 'Invoice' : 'Email'
  return { record, steps, next, confirmed, downloaded, changedInvoice, issued, billing, hashes, reportChanges }
}

export function submissionChanged(data, month) {
  const record = data.closing?.[month]
  return !!record?.sent && !!reportDifferences('submission', record.baseline, record.billing,
    data.history?.[month]?.hashes, billingKey(data, month))
}

export function closingStatus(data, month, saved, result) {
  const record = data.closing?.[month]
  if (record?.closed) return 'Closed'
  if (record?.sent) return 'Submitted'
  return saved && saved.total >= result.plan && month <= result.today.slice(0, 7) &&
    !saved.flags?.some(f => !record?.reviewed?.includes(f.id)) ? 'Ready to submit' : 'In progress'
}

const flagId = (date, label, hashes, detail = '') => `${date}:${label}:${hashes?.[date] || 'empty'}:${detail}`

export function health(result, duplicates, hashes, baseline) {
  const alerts = []
  function add(date, label, key = '', detail = '') {
    alerts.push({ date, label, key, id: flagId(date, label, hashes, detail) })
  }
  for (const { date, logs, status, seconds } of result.days) {
    if (status === 'On leave') add(date, 'Work on leave')
    if (seconds > 86400) add(date, `Over 24 h in one day (${compact(seconds)})`)
    for (const log of logs) {
      if (log.seconds > 12 * 3600) add(date, `Long entry (${compact(log.seconds)})`, log.key, log.id)
      if (date > result.today) add(date, 'Future worklog', log.key, log.id)
    }
  }
  for (const group of duplicates) {
    const log = group[0]
    add(log.date, `Possible duplicates (${group.length} × ${compact(log.seconds)})`, log.key, `${log.key}:${log.time}`)
  }
  for (const date of changedDates(baseline, hashes)) add(date, 'Changed since submission', '', baseline[date])
  return alerts
}

export function matches(day, query, filter, duplicates) {
  const q = query.trim().toLowerCase()
  const filters = {
    'Missing hours': day.gap > 0, Overtime: day.seconds > (day.target ? 28800 : 0),
    Leave: ['Paid leave', 'Unpaid leave'].includes(day.label),
    'Weekend work': [0, 6].includes(day.weekday) && day.seconds > 0,
    'Potential duplicates': duplicates.some(group => group[0].date === day.date)
  }
  if (filter && !filters[filter]) return null
  const logs = q ? day.logs.filter(e => matchesEntry(e, q)) : day.logs
  return q && !logs.length ? null : logs.reduce((sum, e) => sum + e.seconds, 0)
}

export function matchesEntry(entry, query) {
  return [entry.key, entry.summary, entry.comment].some(text => text?.toLowerCase().includes(query))
}

export function frequentIssues(entries) {
  const issues = new Map()
  for (const { key, summary, seconds } of entries) {
    const item = issues.get(key) ?? { key, summary, count: 0, seconds: 0 }
    item.count++
    item.seconds += seconds
    issues.set(key, item)
  }
  return [...issues.values()].sort((a, b) => b.count - a.count || b.seconds - a.seconds)
}

export function compareProjects(history, month) {
  const previous = shift(`${month}-01`, 0, -1).slice(0, 7)
  const first = history?.[previous], second = history?.[month]
  if (!first?.projects || !second?.projects || first.stale || second.stale) return null
  return Object.keys({ ...first.projects, ...second.projects }).map(key => {
    const before = first.projects[key] ?? 0, after = second.projects[key] ?? 0
    return { key, before, after, change: after - before }
  }).sort((a,b) => Math.abs(b.change) - Math.abs(a.change))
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
