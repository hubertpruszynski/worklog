import { monthName, shift, shortDate } from './month.js'
import { saturdayHolidays, selectedBreaks, yearPlans } from './planner.js'

export function leaveNotices(data, today) {
  const plans = yearPlans(data)
  const notices = []
  for (const year of new Set([shift(today, -31).slice(0, 4), today.slice(0, 4), shift(today, 14).slice(0, 4)])) {
    const plan = plans[year]
    for (const h of saturdayHolidays(data.marks, year)) {
      const month = `${h.date.slice(0, 7)}-01`
      if (h.taken || today < month || today >= shift(month, 0, 2)) continue
      notices.push({ id: `saturday:${h.date}`, title: `Day off for ${shortDate(h.date)} · ${h.holiday}`,
        detail: `${monthName(h.date.slice(0, 7))} · ${today >= shift(month, 0, 1) ? 'Check the settlement period before booking.' : 'Agree a date and book your day off.'}`,
        view: 'planner', tab: 'Saturdays', year: +year, holiday: h.date })
    }
    if (!plan) continue
    for (const { dates } of selectedBreaks(data.marks, today, +year, plan.dates, plan.off)) {
      if (!dates.length || dates[0] > shift(today, 14)) continue
      const first = dates[0], last = dates.at(-1)
      notices.push({ id: `leave:${first}:${last}`, title: `Confirm leave · ${shortDate(first)}${last !== first ? ` – ${shortDate(last)}` : ''}`,
        detail: `${dates.length} planned ${dates.length === 1 ? 'day' : 'days'} not yet booked.`, view: 'mark', date: first, end: last, confirm: true })
    }
  }
  return notices
}

export function noticeList(active, history = [], today) {
  const current = new Map(active.map(n => [n.id, n]))
  const prior = new Map(history.map(n => [n.id, n]))
  const items = active.map(n => {
    const old = prior.get(n.id)
    if (!old || old.resolved) return { ...n, created: today, read: false }
    return { ...old, ...n, ...(old.until && old.until <= today && { until: null, read: false }) }
  })
  for (const n of history) if (!current.has(n.id)) items.push({ ...n, resolved: true, read: true, until: null })
  return items.sort((a, b) => Number(!!a.resolved) - Number(!!b.resolved) || b.created.localeCompare(a.created)).slice(0, 100)
}

export function snoozed(data, id, today) {
  return data.inbox?.some(n => n.id === id && n.until > today)
}
