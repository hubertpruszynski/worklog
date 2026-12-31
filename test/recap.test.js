import test from 'node:test'
import assert from 'node:assert/strict'
import { highlights, transferLeave } from '../src/recap.js'
import { almanac, personalEvents } from '../src/almanac.js'
import { nextLeave, longWeekends } from '../src/planner.js'

test('recap distinguishes frequency from duration and bridges weekends in leave', () => {
  const rows = [
    { status: 'closed', saved: { total: 7200 } },
    { status: 'closed', changed: true, saved: { total: 3600 } },
    { status: 'closed', invoice: 'pending' }, { status: 'inProgress' }
  ]
  const marks = { '2026-03-27': 'paid', '2026-03-30': 'unpaid', '2026-04-01': 'paid' }
  const result = highlights(2026, marks, rows, [
    { key: 'A', seconds: 600 }, { key: 'A', seconds: 300 }, { key: 'B', seconds: 3600 }
  ])
  assert.equal(result.frequent.key, 'A')
  assert.equal(result.mostTime.key, 'B')
  assert.equal(result.busiest, rows[0])
  assert.deepEqual(result.longest, { first: '2026-03-27', last: '2026-03-30', count: 2 })
  assert.deepEqual(result.pending, rows.slice(1))
})

test('carrying unused leave replaces the previous transfer without counting it twice', () => {
  const data = { allowances: { 2026: 5 }, marks: { '2026-12-01': 'paid', '2026-12-02': 'unpaid' } }
  const transfer = count => transferLeave(data, 2026, count, 26, '2027-09-30')
  assert.throws(() => transfer(5), { key: 'year.invalidTransfer' })
  Object.assign(data, transfer(4))
  assert.equal(data.allowances[2027], 30)
  assert.equal(transfer(3).allowances[2027], 29)
  assert.equal(transfer(3).carryover[2027].days, 3)
})

test('leave countdown uses calendar dates and the weekend axis stays in the selected year', () => {
  const marks = { '2026-03-28': 'lieu', '2026-03-30': 'unpaid', '2026-04-01': 'paid' }
  assert.deepEqual(nextLeave(marks, '2026-03-28'), { date: '2026-03-30', days: 2 })
  assert.deepEqual(nextLeave(marks, '2026-03-30'), { date: '2026-03-30', days: 0 })
  const list = longWeekends({ marks }, '2026-12-30', 2027)
  assert.equal(list[0].first, '2027-01-01')
  assert(list.every(b => b.first.startsWith('2027')))
  assert(list.some(b => b.cost === 1))
})

test('Warsaw sunrise handles both clock changes, ISO week can belong to last year', () => {
  const warsaw = { latitude: 52.23, longitude: 21.01 }
  const spring = almanac('2026-03-29', warsaw)
  const autumn = almanac('2026-10-25', warsaw)
  assert.match(spring.sunrise, /^06:/)
  assert.match(autumn.sunrise, /^06:/)
  assert(spring.difference > 200 && spring.difference < 300)
  assert(autumn.difference < -200 && autumn.difference > -300)
  assert.equal(almanac('2027-01-01').week, 53)
  assert.equal(almanac('2024-12-31').day, 366)
  const dates = [{ date: '1992-02-29' }, { date: '2032-02-29' }]
  assert.deepEqual(personalEvents(dates, '2028-02-29'), [dates[0]])
})
