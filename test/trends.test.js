import test from 'node:test'
import assert from 'node:assert/strict'
import { report } from '../src/month.js'
import { yearReport } from '../src/insights.js'
import { dailyPace, finishTime, income, workPatterns } from '../src/trends.js'

const hour = 3600

test('pace uses finished calendar days across months, ignores future logs and respects Warsaw midnight', () => {
  const today = '2026-12-01'
  const result = report('2026-12', [{ date: today, seconds: 6 * hour }, { date: '2026-12-02', seconds: 10 * hour }], {}, {}, today)
  const history = { '2026-11': { daily: { '2026-11-23': 8 * hour, '2026-11-28': 7 * hour } } }
  const pace = dailyPace(result, history, today)
  assert.equal(pace.needed, 2 * hour)
  assert.equal(pace.average, hour)
  assert.equal(dailyPace(result, {}, today).average, undefined)
  assert.equal(finishTime(pace.needed, today, Date.parse('2026-12-01T12:42Z')), '15:42')
  assert.equal(finishTime(pace.needed, today, Date.parse('2026-12-01T21:00Z')), null)
  result.plan -= 10 * hour
  assert.equal(dailyPace(result, history, today).free.date, '2026-12-04')
})

test('streaks cross month boundaries and missing history is distinct from a rest day', () => {
  const data = {
    marks: { '2026-01-30': 'paid', '2026-02-02': 'unpaid' },
    history: {
      '2026-01': { daily: { '2026-01-30': hour, '2026-01-31': hour } },
      '2026-02': { daily: { '2026-02-01': hour, '2026-02-02': 9 * hour, '2026-02-07': hour } },
      '2026-03': { stale: true, daily: { '2026-03-01': hour } }
    }
  }
  const stats = workPatterns(data, 2026, '2026-04-02')
  assert.equal(stats.longest, 4)
  assert.equal(stats.weekend, 3)
  assert.ok(stats.repeatedWeekend && stats.repeatedLeave)
  assert.deepEqual(stats.ranked[0], { day: 0, count: 1, average: 9 * hour })
  assert.equal(stats.dates[0].seconds, 0)
  assert.equal(stats.months[2].logged, null)
  const feb = workPatterns(data, 2026, '2026-02-02')
  assert.equal(feb.months[1].change, hour)
  assert.equal(feb.repeatedWeekend, false)
})

test('annual forecast combines frozen invoices and expected B2B amounts; hourly rate pairs only completed months', () => {
  const data = {
    contracts: { initial: { type: 'B2B', base: 1200000 }, '2026-04': { type: 'UoP' } },
    issued: { '2026-01': true }, closing: { '2026-01': { issuedNet: 900000 } },
    marks: { '2026-02-02': 'unpaid', '2026-02-03': 'lieu' },
    history: Object.fromEntries(['01','02','03','04'].map((m,i) =>
      [`2026-${m}`, { daily: {}, total: [90, 150, 25, 30][i] * hour }]))
  }
  const today = '2026-03-08'
  const { rows } = yearReport(data, 2026, today)
  const values = income(data, rows, today)
  assert.equal(values.issued, 900000)
  assert.deepEqual(values.changes.map(c => c.date), ['initial', '2026-04'])
  assert.equal(values.estimate, 900000 + 1140000 + 1200000)
  assert.equal(values.hourly, 8500)
  assert.deepEqual(values.months.map(m => m.rate), [10000, 7600, null])
})
