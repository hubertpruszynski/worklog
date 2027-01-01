import test from 'node:test'
import assert from 'node:assert/strict'
import { addToPlan, annualPlan, applyYear, bookDates, bookSaturday, calendarEvent, carriedLeave, extendBreaks, longWeekends, movedBreak, plannedDates, planLeave, planRange, resumeDraft, saturdayHolidays, saturdayOptions, saturdaySchedule, savedBreak, selectedBreaks, yearPlans } from '../src/planner.js'
import { regions, winterBreak } from '../src/holidays.js'
import { leaveBalance, rangePreview, report, undoCalendar } from '../src/month.js'
import { dateTone, weekendHints } from '../src/plannerLabels.js'

test('calendar colors distinguish booked leave from suggestions, plans and overlapping holiday hints', () => {
  const marks = { '2026-12-22': 'sat:2026-12-26', '2026-12-30': 'paid' }
  const hints = weekendHints(marks, 2026, '2026-12-29')
  assert.ok(hints.has('2026-12-30'))
  for (const [date, kind] of Object.entries(marks)) {
    assert.equal(dateTone({}, kind, hints.get(date), date > '2026-12-22'), 'confirmedOff')
  }
  for (const kind of ['unpaid', 'lieu']) assert.equal(dateTone({}, kind, true, true), 'confirmedOff')
  assert.equal(dateTone({}, undefined, true, true, true, true), 'plannedDay')
  assert.equal(dateTone({}, undefined, true, true, false, true), 'previewLeave')
  assert.equal(dateTone({ holiday: 'Christmas Day' }, undefined, true, true), 'holidayHint')
  assert.equal(dateTone({}, undefined, true, true), 'weekendHint')
  assert.equal(dateTone({}, undefined, false, true), 'schoolDay')
})

test('moving an entire break keeps the grabbed day anchored, skipping Polish holidays and weekends', () => {
  const today = '2027-01-01'
  const days = ['2027-07-05', '2027-07-06', '2027-07-07', '2027-09-10']
  const options = selectedBreaks({}, today, 2027, days)
  const move = (date, marks = {}, off = {}) => movedBreak(options, '2027-07-06', date, today, marks, off)
  assert.deepEqual(move('2027-11-12').selection, ['2027-09-10', '2027-11-10', '2027-11-12', '2027-11-15'])
  assert.equal(move('2027-11-12', { '2027-11-15': 'paid' }), null)
  assert.equal(move('2027-11-12', {}, { '2027-11-10': 'sat:2027-12-25' }), null)
  assert.equal(move('2027-09-09'), null)
  assert.equal(move('2027-12-31'), null)
  assert.equal(move('2028-01-05'), null)
  assert.deepEqual(options[0].dates, days.slice(0, 3))
})

test('a local draft replays additions and removals without replacing remote leave or a Saturday swap', () => {
  const saved = { dates: ['2027-01-04','2027-01-07'], off: { '2027-01-05': 'sat:2026-12-26' } }
  const draft = { base: ['2027-01-04'], dates: ['2027-01-05','2027-01-08'], removedOff: {} }
  const resumed = resumeDraft(saved, draft)
  assert.deepEqual(resumed.dates, ['2027-01-07','2027-01-08'])
  assert.deepEqual(resumed.off, saved.off)
})

test('one extra Friday bridges the weekend unless worked; annual ICS uses distinct all-day events', () => {
  const periods = [{ first: '2027-07-08', last: '2027-07-08', length: 1, dates: ['2027-07-08'] }]
  const extend = logged => extendBreaks(periods, {}, '2027-07-01', 2027, {}, logged)
  assert.equal(extend({})[0].last, '2027-07-11')
  assert.deepEqual(extend({ '2027-07-09': 60 }), [])
  const events = [...periods, { first: '2027-12-24', last: '2027-12-31' }]
  const now = new Date('2027-07-01T12:00:00Z')
  const ics = calendarEvent(events, 'Nieobecność', now)
  assert.equal(ics.match(/^SUMMARY:Nieobecność$/gm).length, 2)
  assert.equal(ics.replaceAll('Nieobecność', 'Time off'), calendarEvent(events, 'Time off', now))
  assert.equal(new Set(ics.match(/^UID:.*$/gm)).size, 2)
  assert.match(ics, /DTEND;VALUE=DATE:20270709\r\n/)
  assert.match(ics, /DTEND;VALUE=DATE:20280101\r\n/)
})

test('calendar, previous standalone saves and cross-year breaks contribute once to the same plans', () => {
  const today = '2026-12-29'
  const data = { marks: {}, plans: [{ first: today, last: '2026-12-30' }], allowances: { 2027: 5 } }
  const patch = addToPlan(data, '2026-12-30', '2027-01-04', today)
  assert.deepEqual(patch.plans, [])
  assert.deepEqual(patch.yearPlans[2026].dates, [today, '2026-12-30', '2026-12-31'])
  assert.deepEqual(patch.yearPlans[2027].dates, ['2027-01-04'])
  assert.equal(patch.yearPlans[2027].pool, 5)
  const saved = { ...data, ...patch }
  const extra = planRange(saved, '2027-01-01', '2027-01-06', today)
  assert.deepEqual(extra, ['2027-01-05'])
  const edit = bookDates(saved, saved.marks, {}, extra, true)
  assert.deepEqual(edit.marks, {})
  assert.deepEqual(edit.yearPlans[2027].dates, ['2027-01-04', '2027-01-05'])
  assert.deepEqual(undoCalendar({ ...saved, ...edit }).yearPlans, patch.yearPlans)
})

test('confirming a range affects only planned working days; undo restores them alongside later additions', () => {
  const today = '2026-12-29'
  const data = { marks: { '2027-01-05': 'lieu' }, contracts: { initial: { type: 'B2B', base: 1000000 } } }
  Object.assign(data, addToPlan(data, today, '2026-12-31', today))
  Object.assign(data, addToPlan(data, '2027-01-07', '2027-01-07', today))
  const planned = plannedDates(yearPlans(data))
  const unpaid = rangePreview(data, '2026-12-31', '2027-01-07', 'unpaid', planned)
  assert.equal(unpaid.count, 2)
  assert.deepEqual(unpaid.marks, { ...data.marks, '2026-12-31': 'unpaid', '2027-01-07': 'unpaid' })
  assert.ok(unpaid.impacts.every(i => i.hours === -8 && i.delta < 0))
  const booked = { ...data, ...bookDates(data, unpaid.marks) }
  assert.deepEqual(booked.yearPlans[2026].dates, [today, '2026-12-30'])
  assert.equal(booked.yearPlans[2027], undefined)
  Object.assign(booked, addToPlan(booked, '2027-01-11', '2027-01-11', today))
  const undone = undoCalendar(booked)
  assert.deepEqual(undone.marks, data.marks)
  assert.deepEqual(undone.yearPlans[2027].dates, ['2027-01-07', '2027-01-11'])
  const paid = rangePreview(data, today, today, 'paid', planned)
  assert.equal(paid.impacts[0].delta, 0)
  assert.equal(paid.allowances[0].used, 1)
  assert.deepEqual(bookDates(data, paid.marks).yearPlans[2026].dates, ['2026-12-30', '2026-12-31'])
})

test('Saturday swaps replace tentative leave, cannot be reused, and free weekends never spend allowance', () => {
  const today = '2026-12-29', date = '2026-12-31', holiday = '2026-12-26'
  const data = { marks: {} }
  Object.assign(data, addToPlan(data, date, date, today))
  Object.assign(data, addToPlan(data, date, date, today, holiday))
  Object.assign(data, addToPlan(data, '2027-01-01', '2027-01-03', today))
  assert.deepEqual(data.yearPlans[2026].dates, [])
  assert.equal(data.yearPlans[2027].off['2027-01-01'], 'free')
  assert.throws(() => addToPlan(data, '2027-01-04', '2027-01-04', today, holiday), { key: 'planner.alreadyPlanned' })
  assert.throws(() => applyYear(data, today, 2026, data.yearPlans[2026]), { key: 'planner.confirmSaturdays' })
  const booked = applyYear(data, today, 2026, data.yearPlans[2026], true)
  assert.deepEqual(booked.marks, { [date]: `sat:${holiday}` })
  assert.deepEqual(undoCalendar({ ...data, ...booked }).yearPlans, data.yearPlans)
})

test('a December holiday distinguishes a January plan from a booking, an unavailable day and an expired choice', () => {
  const today = '2026-12-30', date = '2027-01-04', holiday = '2026-12-26'
  const { yearPlans } = addToPlan({ marks: {} }, date, date, today, holiday)
  const schedule = (marks, asOf = today) => saturdaySchedule(marks, yearPlans, 2026, asOf)
  const [august, december] = schedule({})
  assert.ok(august.expired)
  assert.equal(december.planned, date)
  assert.equal(december.taken, undefined)
  assert.equal(schedule({ [date]: 'work' })[1].planned, undefined)
  const replacement = schedule({ '2027-01-05': `sat:${holiday}` })[1]
  assert.equal(replacement.taken, '2027-01-05')
  assert.equal(replacement.planned, undefined)
  assert.equal(schedule({}, '2027-02-01')[1].planned, undefined)
  assert.ok(schedule({}, '2027-02-01')[1].expired)
})

test('only Saturday holidays qualify; prioritize the same month, including dates before the holiday', () => {
  const holiday = '2026-12-26'
  assert.deepEqual(saturdayHolidays({}, 2026).map(d => d.date), ['2026-08-15', holiday])
  const dates = saturdayOptions({}, holiday, '2026-12-29')
  assert.equal(dates[0].date, '2026-12-31')
  assert.equal(dates[0].length, 4)
  assert.equal(dates.findIndex(d => d.later), 3)
  assert.ok(dates.slice(3).every(d => d.later && d.date.startsWith('2027-01')))
  assert.ok(saturdayOptions({}, holiday, '2026-12-01').some(d => d.date === '2026-12-23'))
  assert.throws(() => bookSaturday({ marks: {} }, '2026-11-01', { date: '2026-11-02' }, '2026-11-01'))
})

test('calendar edits link one working day to a Saturday, including a past date before the holiday', () => {
  const date = '2026-12-22', source = 'sat:2026-12-26'
  const data = { marks: { [date]: 'lieu' }, contracts: { initial: { type: 'B2B', base: 2100000 } } }
  const preview = rangePreview(data, date, date, source)
  assert.equal(preview.impacts[0].hours, 0)
  const saved = { ...data, ...bookDates(data, preview.marks) }
  assert.equal(saturdayHolidays(saved.marks, 2026).at(-1).taken, date)
  assert.ok(rangePreview(saved, date, date, source))
  assert.equal(rangePreview(saved, '2027-01-04', '2027-01-04', source), null)
  const undone = { ...saved, ...undoCalendar(saved) }
  assert.deepEqual(undone.marks, data.marks)
  assert.equal(rangePreview(undone, '2027-01-04', '2027-01-04', source).impacts[0].hours, -8)
  assert.equal(rangePreview(data, date, '2026-12-23', source), null)
  assert.equal(rangePreview(data, date, date, 'sat:2026-12-25'), null)
  for (const invalid of ['2026-11-30', '2026-12-24', '2026-12-27', '2027-02-01'])
    assert.equal(rangePreview(data, invalid, invalid, source), null)
})

test('a Saturday day off removes eight hours for both contracts, never pay or paid allowance', () => {
  const data = { marks: { '2026-12-01': 'unpaid' } }
  const day = '2026-12-29', holiday = '2026-12-26'
  const [choice, other] = saturdayOptions(data.marks, holiday, day)
  const saved = bookSaturday(data, holiday, choice, day)
  for (const type of ['B2B', 'UoP']) {
    const calculate = marks => report('2026-12', [], marks, { type, base: 2100000 }, day)
    const before = calculate(data.marks), after = calculate(saved.marks)
    assert.equal(after.required, before.required - 8)
    assert.equal(after.invoice, type === 'B2B' ? 2000000 : null)
  }
  assert.equal(leaveBalance(saved.marks, { 2026: 20 }, '2026').left, 20)
  assert.throws(() => bookSaturday(saved, holiday, other, day), { key: 'planner.saturdayChanged' })
  assert.deepEqual(undoCalendar(saved).marks, data.marks)
  const marks = { [choice.date]: 'paid' }
  assert.throws(() => bookSaturday({ marks }, holiday, choice, day), { key: 'planner.saturdayChanged' })
  const swapped = bookSaturday({ marks }, holiday, { ...choice, mark: 'paid' }, day)
  assert.equal(leaveBalance(swapped.marks, { 2026: 20 }, '2026').left, 20)
  assert.deepEqual(undoCalendar(swapped).marks, marks)
})

test('annual plan maximizes non-overlapping breaks with a reserve and respects working overrides', () => {
  const data = { marks: { '2027-01-04': 'work', '2027-04-30': 'paid' }, allowances: { 2027: 6 } }
  const options = annualPlan(data, '2026-12-29', 2027, 5, 2, 4, '', 'any')
  const dates = options.flatMap(o => o.dates)
  assert.equal(new Set(dates).size, 3)
  assert.ok(!dates.includes('2027-01-04') && !dates.includes('2027-04-30'))
  assert.equal(options.reduce((n, o) => n + o.length, 0), 13)
  assert.ok(options.every((o, i) => o.length >= 4 && (!i || options[i-1].last < o.first)))
  assert.deepEqual(annualPlan(data, '2027-12-30', 2027, 5, 2, 4), [])
})

test('annual suggestions extend hand-picked breaks using only the unreserved balance', () => {
  const selected = ['2027-08-12', '2027-08-13']
  const suggest = reserve => annualPlan({ marks: {}, allowances: { 2027: 4 } }, '2027-08-12', 2027, 5, reserve, 5, '', '08', undefined, selected)
  const result = suggest(1)
  assert.equal(result.length, 1)
  assert.equal(result[0].length, 5)
  assert.deepEqual(result[0].dates, ['2027-08-16'])
  assert.equal(result[0].cost, 1)
  assert.deepEqual(suggest(2), [])
  assert.deepEqual(selected, ['2027-08-12', '2027-08-13'])
})

test('a 14-day minimum fits both the selected winter break and school summer holidays before maximizing days off', () => {
  const suggest = (region, summer = '', reserve = 0, selected = []) =>
    annualPlan({ marks: {} }, '2026-12-30', 2027, 20, reserve, 14, region, summer, undefined, selected)
  const plan = suggest('Łódzkie')
  assert.ok(plan.some(o => o.first <= '2027-01-18' && o.last >= '2027-01-31'))
  assert.ok(plan.some(o => o.first >= '2027-06-26' && o.last <= '2027-08-31' && o.length >= 14))
  assert.equal(plan.flatMap(o => o.dates).length, 20)
  const other = suggest('Mazowieckie', '08')
  assert.ok(other.some(o => o.first <= '2027-02-01' && o.last >= '2027-02-14'))
  assert.ok(other.some(o => o.dates.filter(d => d.startsWith('2027-08')).length === 10))
  const limited = suggest('Łódzkie', '', 10)
  assert.ok(limited.some(o => o.first <= '2027-01-18' && o.last >= '2027-01-31'))
  assert.equal(limited.flatMap(o => o.dates).length, 10)
  const augustOnly = suggest('Łódzkie', '08', 10)
  assert.equal(augustOnly.flatMap(o => o.dates).filter(d => d.startsWith('2027-08')).length, 10)
  const fixed = plan.find(o => o.first.startsWith('2027-01')).dates
  assert.deepEqual(suggest('Łódzkie', '', 0, fixed).map(o => o.dates), [plan.at(-1).dates])
})

test('a working override blocks a full winter break, but summer still fits', () => {
  const data = { marks: { '2027-01-23': 'work' } }
  const options = annualPlan(data, '2026-12-30', 2027, 10, 0, 14, 'Łódzkie')
  assert.equal(options.length, 1)
  assert.ok(options[0].first >= '2027-06-26' && options[0].last <= '2027-08-31')
  assert.equal(options[0].cost, 10)
})

test('winter preference respects the selected region without spending more paid days', () => {
  assert.equal(new Set(regions).size, 16)
  for (const year of [2026, 2027, 2028]) for (const r of regions) assert.ok(winterBreak(year, r))
  assert.deepEqual(winterBreak(2027, 'Mazowieckie'), { first: '2027-02-01', last: '2027-02-14' })
  assert.equal(winterBreak(2029, 'Mazowieckie'), undefined)
  const plan = annualPlan({ marks: {} }, '2027-01-11', 2027, 1, 0, 3, 'Mazowieckie')
  assert.equal(plan[0].length, 3)
  assert.ok(plan[0].first >= '2027-02-01' && plan[0].last <= '2027-02-14')
  const winter = annualPlan({ marks: {} }, '2027-01-11', 2027, 10, 0, 3, 'Mazowieckie')
  assert.ok(winter.some(o => o.first >= '2027-02-01' && o.last <= '2027-02-14'))
})

test('annual suggestions favor Christmas and school holidays, respecting corrections and a chosen month', () => {
  const data = { marks: {} }
  const suggest = (month, start = '2027-01-01') => annualPlan(data, start, 2027, 20, 0, 4, 'Mazowieckie', month).flatMap(o => o.dates)
  const auto = suggest('')
  assert.ok(auto.includes('2027-12-23'))
  assert.ok(auto.some(d => d >= '2027-06-26' && d < '2027-09-01'))
  data.schoolOverrides = { '2027:summer': { first: '2027-08-01', last: '2027-08-31' } }
  assert.ok(suggest('').some(d => d.startsWith('2027-08')))
  const july = suggest('07')
  assert.ok(july.some(d => d.startsWith('2027-07')))
  assert.equal(july.length, 20)
  assert.deepEqual(suggest('07', '2027-10-01'), suggest('', '2027-10-01'))
})

test('a preferred summer break can displace an otherwise more efficient trip but never the reserve', () => {
  const options = annualPlan({ marks: {} }, '2026-01-01', 2026, 12, 2, 7, '', '08')
  assert.ok(options.some(o => o.dates.some(d => d.startsWith('2026-08'))))
  assert.ok(options.every(o => o.length >= 7))
  assert.ok(options.flatMap(o => o.dates).length <= 10)
})

test('custom year dates bridge weekends, skip unavailable dates and apply as one reversible edit', () => {
  const today = '2027-08-01'
  const data = { marks: { '2027-08-17': 'unpaid' }, allowances: { 2027: 3 } }
  const dates = ['2027-08-13', '2027-08-16']
  const plan = { dates, pool: 3, reserve: 1 }
  const options = selectedBreaks(data.marks, today, 2027, ['2027-07-30', ...dates, '2027-08-14', '2027-08-17', '2027-12-24'])
  assert.equal(options.length, 1)
  assert.equal(options[0].length, 5)
  assert.deepEqual(options[0].dates, dates)
  const edit = applyYear(data, today, 2027, plan)
  assert.equal(edit.marks['2027-08-13'], 'paid')
  assert.deepEqual(undoCalendar({ ...data, ...edit }).marks, data.marks)
  assert.throws(() => applyYear(data, '2027-08-14', 2027, plan), { key: 'planner.allowanceChanged' })
  assert.throws(() => applyYear(data, today, 2027, { ...plan, reserve: 2 }), { key: 'planner.allowanceChanged' })
  assert.throws(() => applyYear({ ...data, allowances: { 2027: 2 } }, today, 2027, plan), { key: 'planner.allowanceChanged' })
})

test('carryover counts only paid days through the deadline; notices start 60 days before it', () => {
  const data = { marks: { '2027-02-12': 'paid', '2027-04-01': 'unpaid', '2027-10-01': 'paid' },
    carryover: { 2027: { days: 2, deadline: '2027-09-30' } } }
  assert.equal(carriedLeave(data, '2027-07-31').soon, false)
  assert.deepEqual(carriedLeave(data, '2027-08-01'), { left: 1, deadline: '2027-09-30', soon: true })
  data.marks['2027-09-30'] = 'paid'
  assert.equal(carriedLeave(data, '2027-08-01'), undefined)
})

test('long weekends separate free breaks from one-day bridges and export an exclusive end date', () => {
  const today = '2026-12-29'
  const data = { marks: {} }
  const weekends = longWeekends(data, today)
  assert.equal(weekends[0].first, '2027-01-01')
  assert.equal(weekends[0].cost, 0)
  assert.equal(savedBreak(data, '2027-01-01', '2027-01-03', '2027-01-03').reason.key, 'planner.started')
  assert.equal(savedBreak(data, '2027-01-01', '2027-01-03', '2027-01-04').reason.key, 'planner.ended')
  const bridge = weekends.find(w => w.first === '2027-05-27')
  assert.deepEqual(bridge.dates, ['2027-05-28'])
  assert.match(calendarEvent(bridge, 'Time off'), /DTSTART;VALUE=DATE:20270527\r\nDTEND;VALUE=DATE:20270531\r\n/)
  data.marks['2027-05-28'] = 'work'
  assert.equal(savedBreak(data, bridge.first, bridge.last, today).reason.key, 'planner.workingDay')
  assert.ok(!longWeekends(data, today).some(w => w.first === bridge.first))
})

test('four leave days bridge New Year and Epiphany, with distinct alternatives', () => {
  const { options } = planLeave({ marks: {} }, '2027-01-01', '2027-12-31', 'budget', 4)
  assert.equal(options.length, 5)
  assert.equal(options[0].length, 10)
  assert.deepEqual(options[0].dates, ['2027-01-04', '2027-01-05', '2027-01-07', '2027-01-08'])
  for (const [i, option] of options.entries()) {
    assert.ok(option.cost <= 4)
    assert.ok(options.slice(i + 1).every(other => option.last < other.first || option.first > other.last))
  }
})

test('two weeks prioritizes minimum leave and includes extra free days on ties', () => {
  const { options } = planLeave({ marks: {} }, '2027-01-01', '2027-12-31', 'length', 14)
  assert.deepEqual(options.map(o => o.length >= 14), Array(5).fill(true))
  const best = options[0]
  assert.equal(best.first, '2027-10-30')
  assert.equal(best.last, '2027-11-14')
  assert.equal(best.cost, 8)
  assert.equal(best.length, 16)
})

test('only new paid days count, with independent balances across New Year', () => {
  const data = {
    marks: { '2026-12-28': 'paid', '2026-12-29': 'lieu', '2026-12-30': 'unpaid',
      '2027-01-04': 'holiday', '2027-06-11': 'paid' },
    allowances: { 2026: 2, 2027: 2 }
  }
  const search = () => planLeave(data, '2026-12-24', '2027-01-06', 'length', 14)
  assert.deepEqual(search().options[0].dates, ['2026-12-31', '2027-01-05'])
  data.allowances[2027] = 1
  assert.deepEqual(search().options, [])
  data.allowances[2027] = 3
  data.allowances[2026] = 1
  assert.deepEqual(search().options, [])
})

test('a working Saturday breaks a streak, and a free weekend needs no booking', () => {
  const { options } = planLeave({ marks: { '2027-01-02': 'work' } }, '2027-01-01', '2027-01-03', 'length', 3)
  assert.deepEqual(options, [])
  const free = planLeave({ marks: {}, allowances: { 2027: 0 } }, '2027-01-09', '2027-01-11', 'length', 2)
  assert.equal(free.options[0].cost, 0)
  assert.equal(free.options[0].last, '2027-01-10')
})
