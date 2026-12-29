const warsaw = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' })
const warsawHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', hourCycle: 'h23' })
export const localDay = (instant = Date.now()) => warsaw.format(instant)
export const monthName = month => new Date(`${month}-01`).toLocaleDateString('en-US', {
  timeZone: 'UTC', month: 'long', year: 'numeric'
})
const shortFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', month: 'short', day: 'numeric'
})
export const shortDate = date => shortFormat.format(new Date(date))
export function shift(date, days = 0, months = 0) {
  const d = new Date(date)
  d.setUTCMonth(d.getUTCMonth() + months)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function holidays(year) {
  const fixed = {
    '01-01': 'New Year’s Day', '05-01': 'Labour Day', '05-03': 'Constitution Day',
    '08-15': 'Assumption Day', '11-01': 'All Saints’ Day', '11-11': 'Independence Day',
    '12-25': 'Christmas Day', '12-26': 'Second Day of Christmas'
  }
  if (year >= 2011) fixed['01-06'] = 'Epiphany'
  if (year === 2018) fixed['11-12'] = 'Independence centenary'
  if (year >= 2025) fixed['12-24'] = 'Christmas Eve'
  // Gregorian Easter (Meeus/Jones/Butcher); count from March 1.
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7
  const easter = shift(`${year}-03-22`, h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451))
  for (const [days, name] of [[0, 'Easter'], [1, 'Easter Monday'], [49, 'Pentecost'], [60, 'Corpus Christi']]) {
    fixed[shift(easter, days).slice(5)] = name
  }
  return fixed
}

export function calendar(month) {
  const fixed = holidays(Number(month.slice(0, 4)))
  const days = []
  for (let date = `${month}-01`; date.startsWith(month); date = shift(date, 1)) {
    const weekday = new Date(date).getUTCDay()
    const holiday = fixed[date.slice(5)]
    days.push({ date, weekday, holiday, regular: weekday > 0 && weekday < 6 && !holiday })
  }
  return days
}

export const labels = {
  paid: 'Paid leave', unpaid: 'Unpaid leave', lieu: 'Time off for extra work',
  holiday: 'Public holiday', work: 'Working day', auto: 'Use calendar'
}

export function markDays(marks, days, from, to, kind) {
  const result = { ...marks }
  for (const day of days) {
    if (day.date < from || day.date > to) continue
    const working = marks[day.date] ? marks[day.date] !== 'holiday' : day.regular
    if (['paid', 'unpaid', 'lieu'].includes(kind) && !working) continue
    if (kind === 'auto') delete result[day.date]
    else result[day.date] = kind
  }
  return result
}

export function contractAt(contracts, month) {
  const date = Object.keys(contracts).filter(d => d <= month).sort().at(-1)
  return contracts[date] ?? contracts.initial
}

function needsHours(day, kind) {
  return kind ? kind === 'work' : day.regular
}

export function dueInvoices({ invoiceStart, issued = {}, contracts, marks }, today) {
  const current = today.slice(0, 7)
  const due = []
  for (let month = invoiceStart ?? current; month <= current; month = shift(`${month}-01`, 0, 1).slice(0, 7)) {
    if (issued[month] || contractAt(contracts, month).type !== 'B2B') continue
    if (month === current) {
      const last = calendar(month).findLast(day => needsHours(day, marks[day.date]))
      if (!last || today < last.date) continue
    }
    due.push(month)
  }
  return due
}

export function reminderDue({ reminders, notified }, due, now) {
  return !!reminders && due.length > 0 && notified !== localDay(now) && Number(warsawHour.format(now)) >= 9
}

export function hoursCheckDue({ hoursReminders, hoursNotified, marks }, now) {
  const today = localDay(now)
  if (!hoursReminders || hoursNotified === today || Number(warsawHour.format(now)) < 9) return false
  const days = calendar(today.slice(0, 7)).filter(day => needsHours(day, marks[day.date]))
  const start = days.at(-3) ?? days[0]
  return !!start && today >= start.date
}

export function report(month, entries, marks, contract, today = localDay()) {
  const days = calendar(month)
  let total = 0, working = 0, required = 0, dueHours = 0
  const paid = [], unpaid = [], conflicts = []
  for (const day of days) {
    const { date, regular, holiday } = day
    const kind = marks[date]
    const leave = kind === 'paid' || kind === 'unpaid'
    const target = needsHours(day, kind)
    const work = target || leave || kind === 'lieu'
    const logs = entries.filter(entry => entry.date === date)
    const seconds = logs.reduce((sum, entry) => sum + entry.seconds, 0)
    total += seconds
    if (work) working++
    if (target) required += 8
    if (target && date < today) dueHours += 8
    if (kind === 'paid') paid.push(date)
    if (kind === 'unpaid') unpaid.push(date)
    if (leave && seconds) conflicts.push(date)
    let status = seconds ? 'Extra' : 'Off'
    if (target) {
      if (date > today) status = 'Upcoming'
      else if (seconds >= 28800) status = 'Complete'
      else if (seconds) status = 'Short'
      else status = date < today ? 'Missing' : 'Today'
    }
    if (leave && seconds) status = 'On leave'
    const label = labels[kind] || holiday || (regular ? 'Working day' : 'Weekend')
    const gap = status === 'Short' || status === 'Missing' ? 28800 - seconds : 0
    Object.assign(day, { logs, seconds, status, label, target, gap })
  }
  const deficit = Math.max(0, dueHours * 3600 - total)
  const issues = days.filter(d => d.status === 'On leave' || (deficit && d.gap && d.date < today))
  const missing = issues.filter(d => d.status === 'Missing').map(d => d.date)
  const short = issues.filter(d => d.status === 'Short').map(d => d.date)
  // Time off for extra work removes the hours target, not a day of pay.
  const invoice = contract.type === 'B2B' && working
    ? Math.round(contract.base * (working - unpaid.length) / working) : null
  return { today, days, total, required, dueHours, working, paid, unpaid, conflicts, missing, short, invoice, deficit, issues }
}

const pad = n => String(n).padStart(2, '0')
export const duration = seconds => `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}`
export function elapsed(seconds) {
  return `${Math.floor(seconds / 3600)} h ${Math.floor(seconds / 60) % 60} min` +
    (seconds % 60 ? ` ${seconds % 60} s` : '')
}

function cell(value) {
  const text = value.replace(/[\x00-\x1f]+/g, ' ').trim()
  return /^[=+@\-"]/.test(text) ? `'${text}` : text
}

export function tsv(entries, name) {
  const lines = ['Date\tName\tIssue key\tIssue summary\tDuration']
  for (const entry of entries) {
    lines.push([entry.date, cell(name), cell(entry.key), cell(entry.summary),
      duration(entry.seconds) + (entry.seconds % 60 ? `:${pad(entry.seconds % 60)}` : '')].join('\t'))
  }
  return lines.join('\r\n') + '\r\n'
}

export const accounting = 'accounting@co3.io'

export function email(month, name, type, data) {
  const what = type === 'B2B' ? 'Timesheet and invoice' : 'Timesheet'
  const when = monthName(month)
  const lines = ['Hi CO3 Accounting Team,', '',
    `Please find attached my ${what.toLowerCase()} for ${when}.`, '',
    `Total time logged: ${elapsed(data.total)}`]
  for (const kind of ['paid', 'unpaid']) {
    const dates = data[kind]
    if (dates.length) lines.push(`${labels[kind]}: ${dates.length} day${dates.length === 1 ? '' : 's'} (${dates.map(shortDate).join(', ')})`)
  }
  return {
    to: `CO3 Accounting Team <${accounting}>`,
    subject: `${when} – ${what} – ${name}`,
    body: [...lines, '', 'Best regards,', name].join('\n')
  }
}
