import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, annualLeave, compareEntries, forecast, spaces, weeks } from '../src/insights.js'
import { hoursCheckDue, report } from '../src/month.js'

const today = '2026-12-29'
const entry = { id: 'a', time: 1, date: '2026-12-05', key: 'ABC-1', seconds: 3600 }

test('weekly targets clip at month boundaries; forecast credits weekends and excludes leave', () => {
  const result = report('2026-12', [entry], { '2026-12-31': 'paid' }, { type: 'UoP' }, today)
  const list = weeks(result.days, '2027-01-01')
  assert.equal(list[0].balance, -31 * 3600)
  assert.equal(list.at(-1).required, 24 * 3600)
  assert.equal(list.reduce((sum, w) => sum + w.balance, 0), result.total - result.required * 3600)
  assert.deepEqual(forecast(result, today), { left: 2, remaining: 159 * 3600, average: 159 * 1800 })
  assert.equal(forecast(result, '2027-01-01').average, null)
  assert.equal(forecast({ ...result, total: 180 * 3600 }, today).remaining, 0)
})

test('weekly balance stops yesterday, including weekend time but excluding today and future logs', () => {
  const logs = [entry, { ...entry, date: '2026-12-07', seconds: 28800 },
    { ...entry, date: '2026-12-08' }, { ...entry, date: '2026-12-09' }]
  const { days } = report('2026-12', logs, {}, { type: 'UoP' }, '2026-12-08')
  assert.deepEqual(weeks(days, '2026-12-01'), [])
  assert.equal(weeks(days, '2026-12-07').length, 1)
  const list = weeks(days, '2026-12-08')
  assert.equal(list.length, 2)
  assert.equal(list[0].balance, -31 * 3600)
  assert.deepEqual(list[1], { from: '2026-12-07', to: '2026-12-07', total: 28800, required: 28800, balance: 0 })
})

test('project totals retain potential duplicates; changes match by Jira ID', () => {
  const duplicate = { ...entry, id: 'b' }
  const changed = { ...entry, id: 'c', key: 'XYZ-1', seconds: 900 }
  const entries = [entry, duplicate, changed]
  assert.deepEqual(spaces([entry, changed, duplicate]).map(s => [s.name, s.logs.map(l => l.id)]),
    [['ABC', ['a', 'b']], ['XYZ', ['c']]])
  const { projects, duplicates } = analyze(entries)
  assert.deepEqual(projects.map(p => [p.name, p.total]), [['ABC', 7200], ['XYZ', 900]])
  assert.deepEqual(duplicates, [[entry, duplicate]])
  const changes = compareEntries([entry, { ...changed, seconds: 600 }, { ...entry, id: 'd' }], entries)
  assert.deepEqual(changes.map(item => item.kind), ['Added', 'Edited', 'Removed'])
  assert.deepEqual(compareEntries(entries, entries), [])
  const withComment = { ...entry, comment: 'Reviewed' }
  assert.deepEqual(compareEntries([entry], [withComment]), [])
  assert.equal(compareEntries([withComment], [{ ...entry, comment: '' }])[0].kind, 'Edited')
  assert.equal(compareEntries([{}], entries), null)
})

test('annual leave and Warsaw reminder window respect marked days and year boundaries', () => {
  const marks = { '2026-12-04': 'paid', '2026-12-31': 'paid', '2026-12-30': 'lieu',
    '2026-12-02': 'unpaid', '2027-01-04': 'paid' }
  assert.deepEqual(annualLeave(marks, 2026, today), {
    used: ['2026-12-04'], planned: ['2026-12-31'], unpaid: ['2026-12-02'], lieu: ['2026-12-30']
  })
  const profile = { hoursReminders: true, marks }
  assert.equal(hoursCheckDue(profile, Date.parse('2026-12-22T13:00Z')), false)
  assert.equal(hoursCheckDue(profile, Date.parse('2026-12-23T07:59Z')), false)
  assert.equal(hoursCheckDue(profile, Date.parse('2026-12-23T08:00Z')), true)
  assert.equal(hoursCheckDue({ ...profile, hoursNotified: today }, Date.parse('2026-12-29T11:00Z')), false)
})
