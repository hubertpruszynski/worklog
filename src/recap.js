import { leaveBalance, rangeDays } from './month.js'
import { frequentIssues } from './insights.js'

export function highlights(year, marks, rows, entries) {
  const busiest = rows.filter(r => r.saved?.total > 0).sort((a, b) => b.saved.total - a.saved.total)[0]
  let longest, run
  for (const { date, regular } of rangeDays(`${year}-01-01`, `${year}-12-31`)) {
    const mark = marks[date]
    if (mark === 'paid' || mark === 'unpaid') {
      run = { first: run?.first ?? date, last: date, count: (run?.count ?? 0) + 1 }
      if (!longest || run.count > longest.count) longest = run
    } else if (mark === 'work' || (regular && !mark)) run = null
  }
  const issues = frequentIssues(entries)
  const mostTime = issues.reduce((best, item) => !best || item.seconds > best.seconds ? item : best, null)
  const pending = rows.filter(r => r.status !== 'closed' || r.changed || r.invoice === 'pending')
  return { busiest, longest, frequent: issues[0], mostTime, pending }
}

export function transferLeave(data, year, days, base, deadline) {
  const next = year + 1
  const left = leaveBalance(data.marks, data.allowances, year).left
  if (!Number.isInteger(days) || days < 1 || days > left || !Number.isInteger(base) ||
      base < 0 || base + days > 366 || !deadline.startsWith(`${next}-`) || next > 2099) {
    throw Object.assign(new Error(), { key: 'year.invalidTransfer', params: {} })
  }
  return {
    allowances: { ...data.allowances, [next]: base + days },
    carryover: { ...data.carryover, [next]: { days, deadline } }
  }
}
