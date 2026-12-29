import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarEvent, longWeekends, planLeave, savedBreak } from '../src/planner.js'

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
