import { shortDate, shift } from './month.js'

export function spanLabel(first, last) {
  const start = first.slice(0, 4), end = last.slice(0, 4)
  if (first === last) return `${shortDate(first)}, ${start}`
  if (first.slice(0, 7) === last.slice(0, 7)) return `${shortDate(first)}–${Number(last.slice(-2))}, ${end}`
  return `${shortDate(first)}${start === end ? '' : `, ${start}`} – ${shortDate(last)}, ${end}`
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
