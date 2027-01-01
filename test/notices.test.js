import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { leaveNotices, noticeList, noticeText, snoozed, updateNotices } from '../src/notices.js'
import { translator } from '../src/i18n/messages.js'

function language(code) {
  const messages = {}
  for (const feature of ['dates', 'notifications']) {
    const file = new URL(`../src/i18n/${code}/${feature}.json`, import.meta.url)
    for (const [key, value] of Object.entries(JSON.parse(readFileSync(file)))) messages[`${feature}.${key}`] = value
  }
  return translator(code, messages)
}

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
  const active = [{ id: 'invoice:2026-12', type: 'invoice', params: { month: '2026-12' } }]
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

test('mark all includes unsaved reminders and leaves later arrivals unread', () => {
  const today = '2026-12-30'
  const leave = leaveNotices({ marks: {} }, today)
  const hours = { id: 'hours:2026-12', type: 'hours' }
  const next = { id: 'backup', type: 'backup' }
  const shown = noticeList([...leave, hours], [], today)
  const saved = noticeList([...leave, next], [], today)
  const updated = updateNotices(shown, saved, null, { read: true }, today)
  const reopened = noticeList([...leave, hours, next], updated, today)
  assert.deepEqual(reopened.filter(n => !n.read).map(n => n.id), [next.id])
})

test('switching languages relabels active and resolved legacy notices without changing inbox state', () => {
  const today = '2027-01-02'
  const active = leaveNotices({ marks: {} }, today)
  const history = [
    { id: 'saturday:2026-12-26', title: 'Day off', read: true, until: '2027-01-03' },
    { id: 'leave:2026-12-28:2026-12-30', detail: '2 planned days not yet booked.' },
    { id: 'personal:2026-12-31', detail: 'Open the calendar for 5 occasions on 2026-12-31.' },
    { id: 'backup', title: 'Check Share sync' },
    { id: 'hours:2026-12' }, { id: 'invoice:2026-12' }, { id: 'expiry:2026-12-31' }
  ].map(n => ({ ...n, created: '2026-12-31' }))
  const items = noticeList(active, history, today)
  const saved = structuredClone(items)
  const en = language('en'), pl = language('pl')
  assert.equal(items[0].until, '2027-01-03')
  assert.equal(items[0].tab, 'Saturdays')
  assert.equal(items[0].created, '2026-12-31')
  assert.ok(items.every(n => n.read && !('title' in n) && !('detail' in n)))
  assert.ok(items.slice(1).every(n => n.resolved))
  assert.match(noticeText(items[0], pl).title, /Drugi dzień Bożego Narodzenia/)
  assert.match(noticeText(items[0], pl).detail, /okres rozliczeniowy/)
  assert.match(noticeText(items[1], pl).detail, /2 zaplanowane dni/)
  assert.match(noticeText(items[2], pl).detail, /5 wydarzeń/)
  assert.equal(items[3].type, 'share')
  for (const item of items) {
    const english = noticeText(item, en)
    assert.notEqual(english.title, noticeText(item, pl).title)
    assert.deepEqual(noticeText(item, en), english)
  }
  assert.deepEqual(items, saved)
  assert.deepEqual(noticeList(active, items, today), saved)
})
