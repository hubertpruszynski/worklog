import { contractAt, localDay, monthName, report, shift } from './month.js'

const shiftSeconds = 8 * 3600

// Keep future-dated Jira entries out of pace and finish-time estimates.
export function dailyPace(result, history, today) {
  const { days, plan } = result
  const current = days.find(d => d.date === today)
  if (!current) return null
  const logged = days.filter(d => d.date <= today).reduce((s,d) => s + d.seconds, 0)
  const later = days.filter(d => d.date > today && d.target)
  const left = Math.max(0, plan - logged)
  const spare = later.length * shiftSeconds - left
  const needed = current.target ? Math.max(0, Math.ceil(-spare / 60) * 60) : 0
  const free = spare >= shiftSeconds ? later.find(d => d.weekday === 5) ?? later[0] : null
  let sum = 0
  for (let i = 1; i <= 7; i++) {
    const date = shift(today, -i)
    const row = history?.[date.slice(0, 7)]
    const value = days.find(d => d.date === date)?.seconds
    if (value == null && (!row?.daily || row.stale)) return { needed, free }
    sum += value ?? row.daily[date] ?? 0
  }
  return { needed, free, average: Math.round(sum / 420) * 60 }
}

const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' })
export function finishTime(needed, today, now) {
  const finish = Math.ceil(now / 60000) * 60000 + needed * 1000
  return localDay(finish) === today ? time.format(finish) : null
}

export function workPatterns({ history, marks }, year, today) {
  let run = 0, longest = 0, worked = 0, leave = 0, weekend = 0, total = 0
  const weekdays = Array.from({ length: 7 }, () => ({ seconds: 0, count: 0 }))
  const dates = [], months = [], weekends = new Set(), leaveMonths = new Set()
  for (let n = 1; n <= 12; n++) {
    const month = `${year}-${String(n).padStart(2, '0')}`
    const row = history?.[month]
    const known = row?.daily && !row.stale && month <= today.slice(0, 7)
    let logged = 0, required = 0
    for (const { date, weekday, target } of report(month, [], marks, {}, today).days) {
      const seconds = known && date <= today ? row.daily[date] ?? 0 : null
      dates.push({ date, seconds })
      if (seconds == null) { run = 0; continue }
      logged += seconds
      if (target && date < today) required += shiftSeconds
      if (!seconds) { run = 0; continue }
      longest = Math.max(longest, ++run)
      worked++
      const wd = weekdays[(weekday + 6) % 7]
      wd.seconds += seconds
      wd.count++
      if (weekday === 0 || weekday === 6) {
        weekend++
        weekends.add(weekday === 6 ? date : shift(date, -1))
      }
      if (['paid', 'unpaid'].includes(marks[date])) { leave++; leaveMonths.add(month) }
    }
    total += logged
    const prior = history?.[`${year - 1}${month.slice(4)}`]
    const active = month === today.slice(0, 7) ? row?.daily?.[today] ?? 0 : 0
    months.push({ month, logged: known ? logged : null, change: known ? logged - active - required : null,
      prior: prior?.daily && !prior.stale ? prior.total : null })
  }
  const ranked = weekdays.map(({seconds, count}, day) => ({ day, count, average: count ? Math.round(seconds/count) : 0 }))
    .filter(d => d.count).sort((a,b) => b.average - a.average)
  return { dates, months, ranked, worked, longest, weekend, leave, total,
    repeatedWeekend: weekends.size >= 2, repeatedLeave: leaveMonths.size >= 2 }
}

export function income(data, rows, today) {
  const months = []
  let estimate = 0, issued = 0, seconds = 0, matched = 0
  for (const { month, amount, saved } of rows) {
    const contract = contractAt(data.contracts, month)
    if (amount == null && contract.type !== 'B2B') continue
    const net = amount ?? report(month, [], data.marks, contract, today).invoice
    const known = month < today.slice(0, 7) && saved?.daily && !saved.stale
    const rate = known && saved.total && net != null ? Math.round(net * 3600 / saved.total) : null
    months.push({ month, net, issued: amount != null, rate })
    estimate += net ?? 0
    issued += amount ?? 0
    if (rate != null) { matched += net; seconds += saved.total }
  }
  const changes = Object.entries(data.contracts).sort(([a],[b]) => a === 'initial' ? -1 : b === 'initial' ? 1 : a.localeCompare(b))
    .map(([date, value]) => ({ label: date === 'initial' ? 'Initial rate' : monthName(date), ...value }))
  return { months, changes, issued, estimate, hourly: seconds ? Math.round(matched * 3600 / seconds) : null }
}
