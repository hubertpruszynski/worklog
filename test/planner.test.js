import test from 'node:test'
import assert from 'node:assert/strict'
import { annualPlan, bookSaturday, calendarEvent, carriedLeave, longWeekends, planLeave, regions, saturdayHolidays, saturdayOptions, savedBreak, winterBreak } from '../src/planner.js'
import { leaveBalance, report, undoCalendar } from '../src/month.js'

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
  assert.throws(() => bookSaturday(saved, holiday, other, day), /calendar changed/)
  assert.deepEqual(undoCalendar(saved).marks, data.marks)
  const marks = { [choice.date]: 'paid' }
  assert.throws(() => bookSaturday({ marks }, holiday, choice, day), /calendar changed/)
  const swapped = bookSaturday({ marks }, holiday, { ...choice, mark: 'paid' }, day)
  assert.equal(leaveBalance(swapped.marks, { 2026: 20 }, '2026').left, 20)
  assert.deepEqual(undoCalendar(swapped).marks, marks)
})

test('annual plan maximizes non-overlapping breaks with a reserve and respects working overrides', () => {
  const data = { marks: { '2027-01-04': 'work', '2027-04-30': 'paid' }, allowances: { 2027: 6 } }
  const options = annualPlan(data, '2026-12-29', 2027, 5, 2, 4)
  const dates = options.flatMap(o => o.dates)
  assert.equal(new Set(dates).size, 3)
  assert.ok(!dates.includes('2027-01-04') && !dates.includes('2027-04-30'))
  assert.equal(options.reduce((n, o) => n + o.length, 0), 13)
  assert.ok(options.every((o, i) => o.length >= 4 && (!i || options[i-1].last < o.first)))
  assert.deepEqual(annualPlan(data, '2027-12-30', 2027, 5, 2, 4), [])
})

test('winter preference breaks ties without spending more paid days', () => {
  assert.equal(new Set(regions).size, 16)
  for (const year of [2026, 2027, 2028]) for (const r of regions) assert.ok(winterBreak(year, r))
  assert.deepEqual(winterBreak(2027, 'Mazowieckie'), { first: '2027-02-01', last: '2027-02-14' })
  assert.equal(winterBreak(2029, 'Mazowieckie'), undefined)
  const plan = annualPlan({ marks: {} }, '2027-01-11', 2027, 1, 0, 3, 'Mazowieckie')
  assert.equal(plan[0].length, 4)
  const winter = annualPlan({ marks: {} }, '2027-01-11', 2027, 10, 0, 3, 'Mazowieckie')
  assert.ok(winter.some(o => o.first >= '2027-02-01' && o.last <= '2027-02-14'))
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
  const bridge = weekends.find(w => w.first === '2027-05-27')
  assert.deepEqual(bridge.dates, ['2027-05-28'])
  assert.match(calendarEvent(bridge), /DTSTART;VALUE=DATE:20270527\r\nDTEND;VALUE=DATE:20270531\r\n/)
  data.marks['2027-05-28'] = 'work'
  assert.match(savedBreak(data, bridge.first, bridge.last, today).reason, /working day/)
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
