import { calendarEdit, isSaturdayOff, leaveBalance, rangeDays, shift } from './month.js'
import { schoolBreaks } from './holidays.js'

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
    throw Object.assign(new Error(), { key: 'planner.saturdayChanged', params: {} })
  }
  return bookDates(data, { ...data.marks, [choice.date]: `sat:${holiday}` })
}

export function carriedLeave({ marks, carryover }, today) {
  const year = today.slice(0, 4)
  const item = carryover?.[year]
  if (!item) return
  const booked = Object.keys(marks).filter(d => d.startsWith(year) && d <= item.deadline && marks[d] === 'paid')
  const left = item.days - booked.length
  if (left > 0) return { left, deadline: item.deadline, soon: shift(today, 60) >= item.deadline }
}

export function seasonTargets(year, periods, summer, minimum, today, marks, selected) {
  const winter = periods.find(p => p.kind === 'winter' && p.first)
  const school = periods.find(p => p.kind === 'summer' && p.first)
  let vacation = school ?? { first: `${year}-07-01`, last: `${year}-08-31`, kind: 'summer' }
  if (summer === 'any') vacation = null
  else if (summer) {
    const first = `${year}-${summer}-01`
    vacation = { first, last: shift(first, -1, 1), kind: 'summerMonth' }
  }
  // When both cannot fit, a specific month outranks a province, then general summer dates.
  const targets = summer ? [vacation, winter] : [winter, vacation]
  return targets.filter(target => {
    if (!target) return false
    // A run already covered by booked or hand-picked days needs no extra leave.
    let run = 0
    for (const { date, regular } of rangeDays(target.first, target.last)) {
      if (date < today) continue
      const mark = marks[date]
      run = mark === 'work' || (regular && !mark && !selected.includes(date)) ? 0 : run + 1
      if (run >= minimum) return false
    }
    return true
  })
}

export function coversSeason(breakDates, target, minimum) {
  const first = breakDates.first > target.first ? breakDates.first : target.first
  const last = breakDates.last < target.last ? breakDates.last : target.last
  return shift(first, minimum - 1) <= last
}

// Best non-overlapping breaks in the first i days for every possible leave budget.
// One working day separates breaks. A weekend can never count towards two breaks.
export function annualPlan(data, today, year, pool, reserve, minimum, region, summer = '', feed, selected = []) {
  const days = rangeDays(today > `${year}-01-01` ? today : `${year}-01-01`, `${year}-12-31`)
  const left = leaveBalance(data.marks, data.allowances, String(year)).left
  const fixed = new Set(selected)
  const budget = Math.max(0, Math.min(pool, left ?? pool, 366) - reserve - fixed.size)
  if (!Number.isInteger(budget) || !budget) return []
  const periods = schoolBreaks(year, region, data.schoolOverrides, feed)
  // Fallback windows are for ranking only, never shown as confirmed school dates.
  const windows = [
    { kind: 'winter', weight: 2 },
    { kind: 'christmas', weight: 2, first: `${year}-12-23`, last: `${year}-12-31` },
    { kind: 'summer', weight: 1, first: `${year}-07-01`, last: `${year}-08-31` }
  ].map(window => ({ ...window, ...periods.find(p => p.kind === window.kind) }))
  for (const day of days) {
    day.book = day.regular && !data.marks[day.date] && !fixed.has(day.date)
    day.priority = windows.find(p => day.date >= p.first && day.date <= p.last)?.weight ?? 0
    if (day.date.slice(5, 7) === summer) day.priority += 0.5
  }
  // Each bit requires one complete minimum-length stay in a chosen period.
  const targets = seasonTargets(year, periods, summer, minimum, today, data.marks, selected)
  const tables = Array.from({ length: 1 << targets.length }, (_, mask) =>
    [Array(budget + 1).fill(mask ? null : { length: 0, score: 0, count: 0 })])
  for (let end = 1; end <= days.length; end++) {
    for (const table of tables) table.push(table[end - 1].slice())
    let cost = 0, overlap = 0, covered = 0
    const inside = targets.map(() => 0)
    for (let start = end - 1; start >= 0; start--) {
      const day = days[start]
      if (data.marks[day.date] === 'work') break
      if (day.book && ++cost > budget) break
      for (let i = 0; i < targets.length; i++) {
        const period = targets[i]
        if (day.date >= period.first && day.date <= period.last && ++inside[i] === minimum) covered |= 1 << i
      }
      overlap += day.priority
      if (!cost || end - start < minimum) continue
      const before = Math.max(0, start - 1)
      for (let mask = 0; mask < tables.length; mask++) {
        const previous = tables[mask & ~covered][before]
        const target = tables[mask][end]
        for (let n = cost; n <= budget; n++) {
          const prev = previous[n - cost], old = target[n]
          if (!prev) continue
          const length = prev.length + end - start, score = prev.score + overlap
          if (!old || length > old.length || (length === old.length &&
            (score > old.score || (score === old.score && prev.count + 1 < old.count)))) {
            target[n] = { start, end, length, score, count: prev.count + 1, prev }
          }
        }
      }
    }
  }
  const breaks = []
  // Both periods, then each in preference order, then unrestricted suggestions.
  const best = [3, 1, 2, 0].map(mask => tables[mask]?.at(-1)[budget]).find(Boolean)
  for (let node = best; node.prev; node = node.prev) {
    breaks.unshift(describeBreak(days.slice(node.start, node.end)))
  }
  return breaks
}

// A break crossing New Year contributes to each year's own leave budget.
function emptyPlan(data, year) {
  return {
    dates: [], pool: Math.max(0, leaveBalance(data.marks, data.allowances, year).left ?? 20),
    reserve: 0, minimum: 4, region: data.region ?? '', summer: '', off: {}
  }
}

function mergeBreak(data, plans, first, last, saturday) {
  const days = rangeDays(first, last).filter(d => data.marks[d.date] !== 'work')
  for (const year of new Set(days.map(d => d.date.slice(0, 4)))) {
    const part = days.filter(d => d.date.startsWith(year))
    const plan = plans[year] ?? emptyPlan(data, year)
    const dates = new Set(plan.dates)
    const off = { ...plan.off }
    const paid = part.filter(d => d.regular && !data.marks[d.date])
    if (saturday) {
      dates.delete(first)
      off[first] = `sat:${saturday}`
    } else if (paid.length) {
      for (const { date } of paid) {
        if (isSaturdayOff(off[date])) continue
        delete off[date]
        dates.add(date)
      }
    } else {
      for (const { date } of part) {
        if (!dates.has(date)) off[date] ??= 'free'
      }
    }
    plans[year] = { ...plan, dates: [...dates].sort(), off }
  }
}

// Older profiles saved standalone ranges. Fold them in before the next plan edit.
export function yearPlans(data) {
  const plans = { ...data.yearPlans }
  for (const { first, last } of data.plans ?? []) mergeBreak(data, plans, first, last)
  return plans
}

export function plannedDates(plans) {
  return new Set(Object.values(plans).flatMap(p => p.dates))
}

export function planRange(data, from, to, today, remove) {
  const plans = yearPlans(data)
  return rangeDays(from, to).filter(({ date, regular }) => {
    const plan = plans[date.slice(0, 4)]
    if (remove) return plan?.dates.includes(date) || plan?.off?.[date]
    return date >= today && regular && !data.marks[date] && !isSaturdayOff(plan?.off?.[date]) && !plan?.dates.includes(date)
  }).map(day => day.date)
}

// Only record the affected dates. Undo must leave later edits to the rest of the plan intact.
export function bookDates(data, marks, notes, planned = [], adding = false) {
  const plans = yearPlans(data)
  const changed = {}, defaults = {}
  function update(date, planAfter) {
    const year = date.slice(0, 4)
    const plan = plans[year] ?? emptyPlan(data, year)
    const planBefore = plan.dates.includes(date) ? 'leave' : plan.off?.[date]
    if (planBefore === planAfter) return
    const dates = plan.dates.filter(d => d !== date)
    const off = { ...plan.off }
    if (planAfter) dates.push(date)
    delete off[date]
    defaults[year] ??= { ...plan, dates: [], off: {} }
    changed[date] = { planBefore, planAfter }
    if (dates.length || Object.keys(off).length) plans[year] = { ...plan, dates: dates.sort(), off }
    else delete plans[year]
  }
  const assigned = new Set(Object.values(marks).filter(isSaturdayOff))
  for (const plan of Object.values(plans)) {
    for (const date of [...plan.dates, ...Object.keys(plan.off ?? {})]) {
      if (marks[date] !== data.marks[date] || assigned.has(plan.off?.[date])) update(date)
    }
  }
  for (const date of planned) update(date, adding ? 'leave' : undefined)
  const patch = calendarEdit(data, marks, notes, changed)
  if (!Object.keys(changed).length) return patch
  patch.edits[0].planDefaults = defaults
  return { ...patch, plans: [], yearPlans: plans }
}

export function addToPlan(data, first, last, today, saturday) {
  const plans = yearPlans(data)
  if (saturday) {
    const kind = `sat:${saturday}`
    if (Object.values(plans).some(p => Object.values(p.off ?? {}).includes(kind))) {
      throw Object.assign(new Error(), { key: 'planner.alreadyPlanned', params: {} })
    }
    const choice = saturdayOptions(data.marks, saturday, today).find(d => d.date === first)
    if (first !== last || !choice || choice.date < today || !saturdayHolidays(data.marks, saturday.slice(0, 4)).some(d => d.date === saturday && !d.taken)) {
      throw Object.assign(new Error(), { key: 'planner.reviewDay', params: {} })
    }
    if (isSaturdayOff(plans[first.slice(0, 4)]?.off?.[first])) throw Object.assign(new Error(), { key: 'planner.alreadyAssigned', params: {} })
  } else {
    const option = savedBreak(data, first, last, today)
    if (option.reason) throw Object.assign(new Error(), option.reason)
  }
  mergeBreak(data, plans, first, last, saturday)
  return { plans: [], yearPlans: plans }
}

export function availableDaysOff(marks, today, off = {}) {
  const available = {}
  const used = new Set(Object.values(marks))
  for (const [date, kind] of Object.entries(off)) {
    if (date < today || marks[date] === 'work') continue
    if (kind === 'free') {
      if (marks[date] || !rangeDays(date, date)[0].regular) available[date] = kind
    } else if (!used.has(kind) && saturdayOptions(marks, kind.slice(4), today).some(o => o.date === date)) {
      available[date] = kind
      used.add(kind)
    }
  }
  return available
}

// A December holiday can have its replacement in the following year's plan.
export function saturdaySchedule(marks, plans, year, today) {
  const off = availableDaysOff(marks, today, { ...plans[year]?.off, ...plans[+year + 1]?.off })
  const dates = new Map(Object.entries(off).map(([date, kind]) => [kind, date]))
  return saturdayHolidays(marks, year).map(holiday => ({
    ...holiday,
    planned: dates.get(`sat:${holiday.date}`),
    expired: shift(`${holiday.date.slice(0, 7)}-01`, 0, 2) <= today
  }))
}

// Anchor the grabbed day and keep the number of paid days, not the weekend padding.
export function movedBreak(options, from, to, today, marks, off) {
  const source = options.find(o => o.dates.includes(from))
  if (!source || from.slice(0, 4) !== to.slice(0, 4) || to < today) return null
  const other = options.filter(o => o !== source).flatMap(o => o.dates)
  const days = rangeDays(`${from.slice(0,4)}-01-01`, `${from.slice(0,4)}-12-31`).filter(day => day.regular)
  const index = days.findIndex(d => d.date === to) - source.dates.indexOf(from)
  if (index < 0) return null
  const dates = days.slice(index, index + source.dates.length).map(d => d.date)
  if (dates.length !== source.dates.length || dates[0] < today ||
    rangeDays(dates[0], dates.at(-1)).some(d => marks[d.date] || off[d.date] || other.includes(d.date))) return null
  return { dates, selection: [...other, ...dates].sort() }
}

// A manual plan can contain single days. Count adjoining time off only once.
export function selectedBreaks(marks, today, year, dates, off = {}) {
  const selected = new Set(dates)
  const breaks = []
  let span = []
  function finish() {
    if (span.some(d => d.book || off[d.date])) breaks.push(describeBreak(span))
    span = []
  }
  for (const day of rangeDays(`${year}-01-01`, `${year}-12-31`)) {
    if (day.date < today) continue
    const mark = marks[day.date]
    day.book = day.regular && !mark && selected.has(day.date)
    if (mark === 'work' || (day.regular && !mark && !day.book && !off[day.date])) finish()
    else span.push(day)
  }
  finish()
  return breaks
}

export function applyYear(data, today, year, plan, confirmed = false) {
  const { dates, pool, reserve, off = {} } = plan
  const replacements = Object.entries(off).filter(([, kind]) => isSaturdayOff(kind))
  if (replacements.length && !confirmed) throw Object.assign(new Error(), { key: 'planner.confirmSaturdays', params: {} })
  const left = leaveBalance(data.marks, data.allowances, String(year)).left
  const fresh = selectedBreaks(data.marks, today, year, dates, off).flatMap(o => o.dates)
  if ((!dates.length && !replacements.length) || fresh.join() !== dates.join() ||
    Object.keys(availableDaysOff(data.marks, today, off)).length !== Object.keys(off).length ||
    dates.length > Math.max(0, Math.min(left ?? pool, pool)) - reserve) {
    throw Object.assign(new Error(), { key: 'planner.allowanceChanged', params: {} })
  }
  const marks = { ...data.marks, ...Object.fromEntries(replacements) }
  for (const date of dates) marks[date] = 'paid'
  return bookDates(data, marks)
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
  for (const { start, end } of candidates) {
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
  if (first < today) reason = { key: last < today ? 'planner.ended' : 'planner.started', params: {} }
  else if (days.some(d => marks[d.date] === 'work')) reason = { key: 'planner.workingDay', params: {} }
  const remaining = {}
  for (const date of option.dates) {
    const year = date.slice(0, 4)
    if (year in remaining) continue
    const left = leaveBalance(marks, allowances, year).left
    remaining[year] = left
    if (left != null && option.dates.filter(d => d.startsWith(year)).length > left) reason ||= { key: 'planner.notEnough', params: { year } }
  }
  return { ...option, remaining, reason }
}

export function nextLeave(marks, today) {
  const date = Object.keys(marks).filter(d => d >= today && ['paid', 'unpaid'].includes(marks[d])).sort()[0]
  if (!date) return
  const days = (Date.parse(date) - Date.parse(today)) / 86400000
  return { date, days }
}

export function longWeekends(data, today, year) {
  const end = year ? (year === 2099 ? '2099-12-31' : `${year + 1}-01-07`) :
    today > '2098-12-31' ? '2099-12-31' : shift(today, -1, 12)
  const days = rangeDays(year ? `${year}-01-01` : today, end)
  const options = []
  for (let i = 0; i < days.length; i++) {
    const free = day => day && data.marks[day.date] !== 'work' && (!day.regular || data.marks[day.date])
    if (!free(days[i]) || free(days[i - 1])) continue
    let j = i
    while (free(days[j])) j++
    function offer(until) {
      if (until - i < 3 || !days.slice(i, until).some(d => d.weekday === 6 || !d.weekday)) return
      const option = savedBreak(data, days[i].date, days[until - 1].date, today)
      if (year ? option.first.startsWith(year) : !option.reason) options.push(option)
    }
    offer(j)
    if (!free(days[j + 1]) || data.marks[days[j].date] === 'work') continue
    let k = j + 1
    while (free(days[k])) k++
    if (k - i >= 4) offer(k)
  }
  return options
}

// Store edits relative to the saved plan. A new date from another tab or Share
// must not disappear when an older local draft is reopened.
export function resumeDraft(saved, draft) {
  if (!draft) return saved
  const removed = new Set(draft.base.filter(d => !draft.dates.includes(d)))
  const added = draft.dates.filter(d => !draft.base.includes(d))
  const off = { ...saved?.off }
  for (const [date, kind] of Object.entries(draft.removedOff)) {
    if (off[date] === kind) delete off[date]
  }
  const dates = [...new Set([...saved?.dates ?? [], ...added])].filter(d => !removed.has(d) && !off[d]).sort()
  return { ...draft, dates, off }
}

export function extendBreaks(options, marks, today, year, off, logged) {
  const byDay = new Map(rangeDays(`${year}-01-01`, `${year}-12-31`).map(d => [d.date, d]))
  const paid = new Set(options.flatMap(o => o.dates))
  const free = date => byDay.has(date) && date >= today && marks[date] !== 'work' &&
    (!byDay.get(date).regular || marks[date] || off[date] || paid.has(date))
  const found = new Map()
  for (const option of options) {
    for (const [end, step] of [[option.last, 1], [option.first, -1]]) {
      const date = shift(end, step)
      if (date < today || !byDay.get(date)?.regular || marks[date] || logged[date]) continue
      let gain = 1
      while (free(shift(date, step * gain))) gain++
      if (gain < 2) continue
      const length = option.length + gain
      if ((found.get(date)?.before ?? 0) < option.length) found.set(date, {
        date, before: option.length, length, first: step < 0 ? shift(end, -gain) : option.first,
        last: step > 0 ? shift(end, gain) : option.last, dates: [date]
      })
    }
  }
  return [...found.values()].sort((a,b) => b.length - b.before - (a.length - a.before) || b.length - a.length)
}

export function calendarEvent(periods, title, now = new Date()) {
  const date = value => value.replaceAll('-', '')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CO3//Worklog//EN',
    ...[periods].flat().flatMap(({first, last}) => ['BEGIN:VEVENT',
    `UID:${first}-${last}@worklog.co3.io`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART;VALUE=DATE:${date(first)}`, `DTEND;VALUE=DATE:${date(shift(last, 1))}`,
    `SUMMARY:${title}`, 'CLASS:PRIVATE', 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n')
}
