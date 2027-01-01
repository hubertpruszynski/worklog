import { calendar, shift } from './month.js'
import { saturdayHolidays, selectedBreaks, yearPlans } from './planner.js'

export function leaveNotices(data, today) {
  const plans = yearPlans(data)
  const notices = []
  for (const year of new Set([shift(today, -31).slice(0, 4), today.slice(0, 4), shift(today, 14).slice(0, 4)])) {
    const plan = plans[year]
    for (const h of saturdayHolidays(data.marks, year)) {
      const month = `${h.date.slice(0, 7)}-01`
      if (h.taken || today < month || today >= shift(month, 0, 2)) continue
      notices.push({ id: `saturday:${h.date}`, type: 'saturday',
        params: { date: h.date, holiday: h.holiday, nextMonth: today >= shift(month, 0, 1) },
        view: 'planner', tab: 'Saturdays', year: +year, holiday: h.date })
    }
    if (!plan) continue
    for (const { dates } of selectedBreaks(data.marks, today, +year, plan.dates, plan.off)) {
      if (!dates.length || dates[0] > shift(today, 14)) continue
      const first = dates[0], last = dates.at(-1)
      notices.push({ id: `leave:${first}:${last}`, type: 'leave', params: { first, last, count: dates.length },
        view: 'mark', date: first, end: last, confirm: true })
    }
  }
  return notices
}

// Older profiles stored counts, the settlement warning and the Share variant only in text.
function migrate({ title, detail, ...notice }) {
  const [type, date, last] = notice.id.split(':')
  const count = Number(detail?.match(/\d+/)?.[0])
  if (type === 'invoice' || type === 'hours') return { ...notice, type, params: { month: date } }
  if (type === 'personal' && count) return { ...notice, type, params: { date, count } }
  if (type === 'expiry') return { ...notice, type, params: { date } }
  if (type === 'backup') return { ...notice, type: /\bShare\b/.test(title) ? 'share' : 'backup' }
  if (type === 'leave' && count) return { ...notice, type, params: { first: date, last, count } }
  if (type === 'saturday') {
    const holiday = calendar(date.slice(0, 7)).find(day => day.date === date)?.holiday
    if (holiday) return { ...notice, type, params: { date, holiday, nextMonth: /settlement period/.test(detail) } }
  }
  return { ...notice, type: 'archived', title, detail }
}

export function noticeText({ type, params }, { t, shortDate, monthName, holidayName }) {
  switch (type) {
    case 'invoice':
    case 'hours':
      return { title: t(`notifications.${type}`, { month: monthName(params.month) }), detail: t(`notifications.${type}Detail`) }
    case 'personal':
    case 'expiry':
      return { title: t(`notifications.${type}`), detail: t(`notifications.${type}Detail`, { ...params, date: shortDate(params.date) }) }
    case 'backup':
    case 'share':
      return { title: t(`notifications.${type}`), detail: t('notifications.backupDetail') }
    case 'saturday':
      return {
        title: t('notifications.saturday', { date: shortDate(params.date), holiday: holidayName(params.holiday) }),
        detail: t(params.nextMonth ? 'notifications.settlement' : 'notifications.book', { month: monthName(params.date.slice(0, 7)) })
      }
    case 'leave':
      return {
        title: params.first === params.last ? t('notifications.leave', { date: shortDate(params.first) })
          : t('notifications.leaveRange', { first: shortDate(params.first), last: shortDate(params.last) }),
        detail: t('notifications.leaveDetail', params)
      }
    default:
      return { title: t('notifications.archived'), detail: '' }
  }
}

export function noticeList(active, history = [], today) {
  const current = new Map(active.map(n => [n.id, n]))
  const prior = new Map(history.map(n => [n.id, n]))
  const items = active.map(n => {
    const old = prior.get(n.id)
    if (!old || old.resolved) return { ...n, created: today, read: false }
    const { title, detail, ...saved } = old
    return { ...saved, ...n, ...(old.until && old.until <= today && { until: null, read: false }) }
  })
  for (const n of history) if (!current.has(n.id)) items.push({ ...(n.type ? n : migrate(n)), resolved: true, read: true, until: null })
  return items.sort((a, b) => Number(!!a.resolved) - Number(!!b.resolved) || b.created.localeCompare(a.created)).slice(0, 100)
}

// A reminder can appear before it is saved, or arrive while an action is queued.
export function updateNotices(items, history = [], item, patch, today) {
  const rows = new Map(history.map(n => [n.id, n]))
  for (const shown of item ? [item] : items) {
    const saved = rows.get(shown.id)
    const current = !saved || (saved.resolved && !shown.resolved) || (saved.until && saved.until <= today) ? shown : saved
    rows.set(shown.id, { ...current, ...patch })
  }
  return [...rows.values()]
}

export function snoozed(data, id, today) {
  return data.inbox?.some(n => n.id === id && n.until > today)
}
