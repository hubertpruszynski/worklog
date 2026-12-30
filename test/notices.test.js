import test from 'node:test'
import assert from 'node:assert/strict'
import { leaveNotices, noticeList, snoozed } from '../src/notices.js'

test('leave alerts cross New Year and disappear when the planned days and Saturday are booked', () => {
  const data = { marks: {}, yearPlans: { 2027: { dates: ['2027-01-11', '2027-01-12'] } } }
  const saturday = 'saturday:2026-12-26'
  const leave = 'leave:2027-01-11:2027-01-12'
  const ids = date => leaveNotices(data, date).map(n => n.id)
  assert.deepEqual(ids('2026-12-27'), [saturday])
  assert.deepEqual(ids('2026-12-28'), [saturday, leave])
  assert.deepEqual(ids('2027-01-01'), [saturday, leave])
  assert.deepEqual(ids('2027-02-01'), [])
  data.marks = { '2027-01-11': 'paid', '2027-01-12': 'unpaid', '2027-01-15': 'sat:2026-12-26' }
  assert.deepEqual(ids('2027-01-01'), [])
})

test('snooze survives refresh, wakes unread tomorrow and reopens after a resolved invoice is undone', () => {
  const active = [{ id: 'invoice:2026-12', title: 'Invoice due' }]
  const inbox = noticeList(active, [], '2026-12-31')
  Object.assign(inbox[0], { read: true, until: '2027-01-01' })
  assert.ok(snoozed({ inbox }, active[0].id, '2026-12-31'))
  assert.deepEqual(noticeList(active, inbox, '2026-12-31'), inbox)
  const awake = noticeList(active, inbox, '2027-01-01')
  assert.equal(awake[0].read, false)
  assert.equal(awake[0].until, null)
  const done = noticeList([], awake, '2027-01-01')
  assert.ok(done[0].resolved && done[0].read)
  assert.deepEqual(noticeList(active, done, '2027-01-02'), [{ ...active[0], created: '2027-01-02', read: false }])
})
