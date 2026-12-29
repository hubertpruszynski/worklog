import { calendarEdit, leaveBalance, rangeDays, shift } from './month.js'

export function saturdayHolidays(marks, year) {
  const taken = new Map(Object.entries(marks).map(([date, kind]) => [kind, date]))
  return rangeDays(`${year}-01-01`, `${year}-12-31`)
    .filter(day => day.weekday === 6 && day.holiday)
    .map(day => ({ ...day, taken: taken.get(`sat:${day.date}`) }))
}

// Keep the holiday's own month first, even if a later bridge would be longer.
export function saturdayOptions(marks, holiday, today) {
  const month = holiday.slice(0, 7)
  const start = `${month}-01`
  const end = month === '2099-12' ? '2099-12-31' : shift(start, -1, 2)
  const days = rangeDays(shift(start, -31), shift(end, 31))
  const off = d => d && marks[d.date] !== 'work' && (!d.regular || marks[d.date])
  const choices = []
  for (const [i, day] of days.entries()) {
    const { date } = day
    const mark = marks[date]
    if (!day.regular || date < start || date > end || (date < today && mark !== 'lieu')) continue
    if (mark && mark !== 'paid' && mark !== 'lieu') continue
    let a = i, b = i
    while (off(days[a - 1])) a--
    while (off(days[b + 1])) b++
    choices.push({ date, mark, later: !date.startsWith(month), first: days[a].date, last: days[b].date, length: b - a + 1 })
  }
  return choices.sort((a, b) => a.later - b.later || b.length - a.length)
}

export function bookSaturday(data, holiday, choice, today) {
  const source = saturdayHolidays(data.marks, holiday.slice(0, 4)).find(d => d.date === holiday)
  const fresh = saturdayOptions(data.marks, holiday, today).find(d => d.date === choice.date)
  if (!source || source.taken || !fresh || fresh.mark !== choice.mark) {
    throw new Error('Your calendar changed. Review the day off again.')
  }
  return calendarEdit(data, { ...data.marks, [choice.date]: `sat:${holiday}` })
}

// Ministry of Education: https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego
const winters = {
  2026: ['01-19', 'Mazowieckie Pomorskie Podlaskie Świętokrzyskie Warmińsko-mazurskie',
    'Dolnośląskie Kujawsko-pomorskie Łódzkie Zachodniopomorskie Małopolskie Opolskie',
    'Podkarpackie Lubelskie Wielkopolskie Lubuskie Śląskie'],
  2027: ['01-18', 'Podkarpackie Podlaskie Dolnośląskie Łódzkie Śląskie Opolskie',
    'Mazowieckie Pomorskie Świętokrzyskie Lubelskie',
    'Lubuskie Kujawsko-pomorskie Warmińsko-mazurskie Wielkopolskie Zachodniopomorskie Małopolskie'],
  2028: ['01-17', 'Podlaskie Kujawsko-pomorskie Świętokrzyskie Wielkopolskie Zachodniopomorskie Lubuskie Pomorskie',
    'Mazowieckie Warmińsko-mazurskie Łódzkie Podkarpackie',
    'Opolskie Lubelskie Małopolskie Śląskie Dolnośląskie']
}
export const regions = winters[2027].slice(1).join(' ').split(' ').sort((a, b) => a.localeCompare(b, 'pl'))

export function winterBreak(year, region) {
  if (!winters[year] || !region) return
  const [start, ...groups] = winters[year]
  const index = groups.findIndex(g => g.split(' ').includes(region))
  if (index < 0) return
  const first = shift(`${year}-${start}`, 14 * index)
  return { first, last: shift(first, 13) }
}

export function carriedLeave({ marks, carryover }, today) {
  const year = today.slice(0, 4)
  const item = carryover?.[year]
  if (!item) return
  const booked = Object.keys(marks).filter(d => d.startsWith(year) && d <= item.deadline && marks[d] === 'paid')
  const left = item.days - booked.length
  if (left > 0) return { left, deadline: item.deadline, soon: shift(today, 60) >= item.deadline }
}

// Best non-overlapping breaks in the first i days for every possible leave budget.
// One working day separates breaks. A weekend can never count towards two breaks.
export function annualPlan(data, today, year, pool, reserve, minimum, region, school = winterBreak(year, region)) {
  const days = rangeDays(today > `${year}-01-01` ? today : `${year}-01-01`, `${year}-12-31`)
  const left = leaveBalance(data.marks, data.allowances, String(year)).left
  const budget = Math.max(0, Math.min(pool, left ?? pool, 366) - reserve)
  if (!Number.isInteger(budget) || !budget) return []
  for (const day of days) {
    day.book = day.regular && !data.marks[day.date]
    day.school = school && day.date >= school.first && day.date <= school.last
  }
  const best = [Array(budget + 1).fill({ length: 0, school: 0, count: 0 })]
  for (let end = 1; end <= days.length; end++) {
    const row = best[end - 1].slice()
    best.push(row)
    let cost = 0, overlap = 0
    for (let start = end - 1; start >= 0; start--) {
      const day = days[start]
      if (data.marks[day.date] === 'work') break
      if (day.book && ++cost > budget) break
      if (day.school) overlap++
      if (!cost || end - start < minimum) continue
      const previous = best[Math.max(0, start - 1)]
      for (let n = cost; n <= budget; n++) {
        const prev = previous[n - cost], old = row[n]
        const length = prev.length + end - start, school = prev.school + overlap
        if (length > old.length || (length === old.length &&
          (school > old.school || (school === old.school && prev.count + 1 < old.count)))) {
          row[n] = { start, end, length, school, count: prev.count + 1, prev }
        }
      }
    }
  }
  const breaks = []
  for (let node = best.at(-1)[budget]; node.prev; node = node.prev) {
    breaks.unshift(describeBreak(days.slice(node.start, node.end)))
  }
  return breaks
}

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
