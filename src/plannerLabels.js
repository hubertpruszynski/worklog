import { isSaturdayOff, rangeDays, shortDate, shift } from './month.js'
import { longWeekends } from './planner.js'

export function confirmedLeave(kind) {
  return kind === 'paid' || kind === 'unpaid' || kind === 'lieu' || isSaturdayOff(kind)
}

export function weekendHints(marks, year, today) {
  const hints = new Map()
  for (const option of longWeekends({ marks }, `${year}-01-01`, year)) {
    if (option.reason || (option.cost && option.first < today)) continue
    for (const { date } of rangeDays(option.first, option.last)) {
      hints.set(date, option.dates.includes(date) ? `Bridge day · ${option.length} days off for 1` : 'Long weekend')
    }
  }
  return hints
}

// Personal dates take precedence over calendar hints. A school overlap keeps its dot.
export function dateTone(day, kind, weekend, school, planned, suggested) {
  if (confirmedLeave(kind)) return 'confirmedOff'
  if (planned) return 'plannedDay'
  if (suggested) return 'previewLeave'
  if (kind === 'holiday' || (!kind && day.holiday)) return 'holidayHint'
  if (weekend) return 'weekendHint'
  return school ? 'schoolDay' : ''
}

export function spanLabel(first, last, includeYear = true) {
  const start = first.slice(0, 4), end = last.slice(0, 4)
  const suffix = includeYear ? `, ${end}` : ''
  if (first === last) return shortDate(first) + suffix
  if (first.slice(0, 7) === last.slice(0, 7)) return `${shortDate(first)}–${Number(last.slice(-2))}${suffix}`
  return `${shortDate(first)}${start === end || !includeYear ? '' : `, ${start}`} – ${shortDate(last)}${suffix}`
}

export function dateList(dates) {
  const groups = []
  for (const date of dates) {
    const last = groups.at(-1)
    if (last && shift(last[1], 1) === date) last[1] = date
    else groups.push([date, date])
  }
  return groups.map(([a, b]) => a === b ? shortDate(a) : `${shortDate(a)}–${shortDate(b)}`).join(', ')
}
