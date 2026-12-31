import { duration } from './month.js'

export const monthName = month => new Date(`${month}-01`).toLocaleDateString('en-US', {
  timeZone: 'UTC', month: 'long', year: 'numeric'
})
const shortFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', month: 'short', day: 'numeric'
})
const shortDate = date => shortFormat.format(new Date(date))

function elapsed(seconds) {
  return `${Math.floor(seconds / 3600)} h ${Math.floor(seconds / 60) % 60} min` +
    (seconds % 60 ? ` ${seconds % 60} s` : '')
}

function compact(seconds) {
  if (!seconds) return '0 h'
  return elapsed(seconds).replace(/^0 h /, '').replace(/(^| )0 min( |$)/, '$1').trim()
}

const balance = seconds => (seconds > 0 ? '+' : seconds < 0 ? '−' : '') + compact(Math.abs(seconds))

const pad = n => String(n).padStart(2, '0')
const labels = { paid: 'Paid leave', unpaid: 'Unpaid leave' }
const statuses = { closed: 'Closed', submitted: 'Submitted', ready: 'Ready to submit', inProgress: 'In progress' }
const invoices = { issued: 'Issued', none: '—', upcoming: 'Upcoming', pending: 'Pending' }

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

export function yearTsv({ rows, projects }, hidden) {
  const lines = [['Month', 'Logged', 'Required', 'Balance', 'Status', 'Invoice', ...hidden ? [] : ['Issued net (PLN)']]]
  for (const { month, saved, required, status, changed, invoice, amount } of rows) {
    lines.push([month, saved ? elapsed(saved.total) : '', duration(required * 3600),
      saved ? balance(saved.total - required * 3600) : '', changed ? `${statuses[status]} (changed)` : statuses[status], invoices[invoice],
      ...hidden ? [] : [amount == null ? '' : (amount / 100).toFixed(2)]])
  }
  lines.push([], ['Jira space', 'Logged'], ...projects.map(([name, seconds]) => [cell(name), elapsed(seconds)]))
  return lines.map(row => row.join('\t')).join('\r\n') + '\r\n'
}
