import { leaveBalance, rangeDays, shift } from './month.js'

export function planLeave({ marks, allowances }, from, to, goal, amount) {
  const days = rangeDays(from, to)
  const remaining = {}
  for (const day of days) {
    day.year = day.date.slice(0, 4)
    if (!(day.year in remaining)) remaining[day.year] = leaveBalance(marks, allowances, day.year).left
    day.blocked = marks[day.date] === 'work'
    day.book = day.regular && !marks[day.date]
  }

  const budget = goal === 'budget'
  const candidates = []
  for (let start = 0; start < days.length; start++) {
    // Keep adjoining free days on both sides, even after reaching the requested length.
    const spent = {}
    let cost = 0, end = start
    for (; end < days.length; end++) {
      const { blocked, book, year } = days[end]
      if (blocked) break
      if (!book) continue
      if (budget ? cost >= amount : end - start >= amount) break
      if (remaining[year] != null && (spent[year] ?? 0) >= remaining[year]) break
      spent[year] = (spent[year] ?? 0) + 1
      cost++
    }
    const length = end - start
    if (length && (budget || length >= amount)) candidates.push({ start, end, length, cost })
  }
  candidates.sort((a, b) => {
    const longer = b.length - a.length, cheaper = a.cost - b.cost
    return budget ? longer || cheaper : cheaper || longer
  })

  const options = []
  for (const { start, end, length, cost } of candidates) {
    const first = days[start].date, last = days[end - 1].date
    if (options.some(option => first <= option.last && last >= option.first)) continue
    const span = days.slice(start, end)
    options.push(describeBreak(span))
    if (options.length === 5) break
  }
  return { options, remaining }
}

function describeBreak(days) {
  const dates = days.filter(d => d.book).map(d => d.date)
  return { first: days[0].date, last: days.at(-1).date, length: days.length,
    cost: dates.length, dates, holidays: days.filter(d => d.holiday).map(d => d.holiday) }
}

export function savedBreak({ marks, allowances }, first, last, today) {
  const days = rangeDays(first, last)
  const option = describeBreak(days.map(d => ({ ...d, book: d.regular && !marks[d.date] })))
  let reason
  if (first < today) reason = 'This break has already started.'
  else if (days.some(d => marks[d.date] === 'work')) reason = 'Includes an explicit working day.'
  const remaining = {}
  for (const date of option.dates) {
    const year = date.slice(0, 4)
    if (year in remaining) continue
    const left = leaveBalance(marks, allowances, year).left
    remaining[year] = left
    if (left != null && option.dates.filter(d => d.startsWith(year)).length > left) reason ||= `Not enough paid leave in ${year}.`
  }
  return { ...option, remaining, reason }
}

export function longWeekends(data, today) {
  const end = today > '2098-12-31' ? '2099-12-31' : shift(today, -1, 12)
  const days = rangeDays(today, end)
  const options = []
  for (let i = 0; i < days.length; i++) {
    const free = day => day && data.marks[day.date] !== 'work' && (!day.regular || data.marks[day.date])
    if (!free(days[i]) || free(days[i - 1])) continue
    let j = i
    while (free(days[j])) j++
    function offer(until) {
      if (until - i < 3 || !days.slice(i, until).some(d => d.weekday === 6 || !d.weekday)) return
      const option = savedBreak(data, days[i].date, days[until - 1].date, today)
      if (!option.reason) options.push(option)
    }
    offer(j)
    if (!free(days[j + 1]) || data.marks[days[j].date] === 'work') continue
    let k = j + 1
    while (free(days[k])) k++
    if (k - i >= 4) offer(k)
  }
  return options
}

export function calendarEvent({ first, last }, now = new Date()) {
  const date = value => value.replaceAll('-', '')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CO3//Worklog//EN', 'BEGIN:VEVENT',
    `UID:${first}-${last}@worklog.co3.io`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART;VALUE=DATE:${date(first)}`, `DTEND;VALUE=DATE:${date(shift(last, 1))}`,
    'SUMMARY:Time off', 'CLASS:PRIVATE', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
}
