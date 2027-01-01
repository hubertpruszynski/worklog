import test from 'node:test'
import assert from 'node:assert/strict'
import { calendar, contractAt, dueInvoices, duration, markDays, reminderDue, report } from '../src/month.js'
import { email, tsv } from '../src/exports.js'
import { jira, retryDelay, worklogs } from '../src/jira.js'

const month = '2026-12'
const b2b = { type: 'B2B', base: 1234567 }

test('day totals and exported worklogs keep seconds without adding them to whole minutes', () => {
  assert.deepEqual([0, 1, 30, 59, 60, 61].map(duration),
    ['00:00', '00:00:01', '00:00:30', '00:00:59', '00:01', '00:01:01'])
  const entries = [30, 31].map(seconds => ({ date: '2026-12-10', key: 'EX-1', summary: 'Test', seconds }))
  const day = report(month, entries, {}, b2b, '2026-12-30').days.find(d => d.date === entries[0].date)
  assert.equal(duration(day.seconds), '00:01:01')
  assert.match(tsv(entries, 'Test'), /\t00:00:30\r\n.*\t00:00:31\r\n$/)
})

test('a short day stays amber but weekend work covers the November target', () => {
  const entries = calendar('2026-11').filter(d => d.regular && d.date !== '2026-11-02')
    .map(({ date }) => ({ date, seconds: date === '2026-11-19' ? 14400 : 28800 }))
  entries.push({ date: '2026-11-21', seconds: 9000 }, { date: '2026-11-22', seconds: 5400 })
  const result = report('2026-11', entries, { '2026-11-02': 'paid' }, b2b, '2026-12-29')
  assert.equal(result.total / 3600, 152)
  assert.equal(result.required, 152)
  assert.equal(result.deficit, 0)
  assert.equal(result.days[18].gap, 14400)
  assert.equal(result.days[20].status, 'extra')
  assert.equal(result.days[21].status, 'extra')
  assert.deepEqual(result.issues, [])
})

test('current target ends yesterday, all hours count and leave conflicts stay visible', () => {
  const entries = [{ date: '2026-12-01', seconds: 10 * 3600 }, { date: '2026-12-03', seconds: 3600 }]
  const r = report(month, entries, {}, b2b, '2026-12-03')
  assert.equal(r.dueHours, 16)
  assert.equal(r.required, 168)
  assert.equal(r.deficit, 5 * 3600)
  assert.equal(r.days[2].status, 'short')
  assert.deepEqual(r.issues.map(d => d.date), ['2026-12-02'])
  assert.equal(report(month, [], {}, b2b, '2026-11-30').deficit, 0)
  const covered = report(month, entries, { '2026-12-02': 'lieu', '2026-12-03': 'paid' }, b2b, '2026-12-04')
  assert.equal(covered.deficit, 0)
  assert.deepEqual(covered.issues.map(d => d.status), ['onLeave'])
  const holiday = report(month, [{ date: '2026-12-25', seconds: 1 }], {}, b2b, '2027-01-01')
  assert.equal(holiday.days[24].status, 'extra')
  assert.equal(holiday.days[25].status, 'off')
  assert.equal(holiday.deficit, 168 * 3600 - 1)
})

test('leave and lieu reduce hours separately from B2B pay; overtime offsets the monthly deficit', () => {
  const days = calendar(month)
  let marks = markDays({}, days, '2026-12-04', '2026-12-06', 'paid')
  marks = markDays(marks, days, '2026-12-07', '2026-12-07', 'unpaid')
  marks = markDays(marks, days, '2026-12-08', '2026-12-08', 'lieu')
  const entries = [
    { date: '2026-12-01', seconds: 36000 }, { date: '2026-12-02', seconds: 21600 },
    { date: '2026-12-04', seconds: 1 }, { date: '2026-12-06', seconds: 3599 }
  ]
  const r = report(month, entries, marks, b2b, '2026-12-09')
  assert.equal(r.total, 17 * 3600)
  assert.equal(r.working, 21)
  assert.equal(r.required, 144)
  assert.equal(r.invoice, 1175778)
  assert.deepEqual(r.paid, ['2026-12-04'])
  assert.deepEqual(r.conflicts, r.paid)
  assert.deepEqual(r.short, ['2026-12-02'])
  assert.deepEqual(r.missing, ['2026-12-03'])
  assert.equal(r.deficit, 7 * 3600)
  assert.equal(r.days[1].gap, 2 * 3600)
  assert.equal(r.days[8].gap, 0)
  assert.equal(r.days[9].gap, 0)
  assert.equal(r.days[8].status, 'today')
  assert.equal(r.days[9].status, 'upcoming')
  const mail = email(month, 'Alex Nowak', 'B2B', r)
  assert.equal(mail.subject, 'December 2026 – Timesheet and invoice – Alex Nowak')
  assert.match(mail.body, /Paid leave: 1 day \(Dec 4\)\nUnpaid leave: 1 day \(Dec 7\)/)
  assert.doesNotMatch(mail.body, /PLN/)
})

test('contract versions apply forward until the next change, UoP omits invoice', () => {
  const contracts = { initial: b2b, '2026-11': { type: 'UoP' }, '2027-01': { type: 'B2B', base: 2000000 } }
  assert.equal(contractAt(contracts, '2026-10'), b2b)
  const uop = contractAt(contracts, month)
  const r = report(month, [], {}, uop)
  assert.equal(r.invoice, null)
  assert.doesNotMatch(JSON.stringify(email(month, 'Alex', uop.type, r)), /invoice|leave/i)
  assert.equal(contractAt(contracts, '2027-01').base, 2000000)
})

test('Polish holidays, calendar overrides and range reset', () => {
  assert.equal(calendar('2024-12')[23].regular, true)
  assert.equal(calendar(month)[23].regular, false)
  assert.equal(calendar('2026-06')[3].holiday, 'corpusChristi')
  const days = calendar('2026-04')
  assert.equal(days[5].holiday, 'easterMonday')
  const work = markDays({}, days, '2026-04-06', '2026-04-06', 'work')
  const off = markDays(work, days, '2026-04-07', '2026-04-07', 'holiday')
  const paid = markDays(off, days, '2026-04-05', '2026-04-08', 'paid')
  assert.deepEqual(report('2026-04', [], paid, b2b).paid, ['2026-04-08'])
  assert.equal(paid['2026-04-06'], 'work')
  assert.deepEqual(markDays(paid, days, '2026-04-06', '2026-04-08', 'auto'), {})
})

test('invoice reminders follow actual workdays, not the viewed month or the B2B denominator', () => {
  const data = { month: '2024-01', contracts: { initial: b2b }, marks: {
    '2026-12-31': 'lieu', '2026-12-30': 'paid', '2026-12-29': 'unpaid', '2026-12-28': 'holiday'
  } }
  assert.deepEqual(dueInvoices(data, '2026-12-22'), [])
  assert.deepEqual(dueInvoices(data, '2026-12-23'), [month])
  data.marks['2026-12-27'] = 'work'
  assert.deepEqual(dueInvoices(data, '2026-12-26'), [])
  assert.deepEqual(dueInvoices(data, '2026-12-27'), [month])
  data.issued = { [month]: true }
  assert.deepEqual(dueInvoices(data, '2026-12-31'), [])
})

test('one opt-in reminder after 09:00 in Warsaw, including daylight saving time', () => {
  const data = { reminders: true }
  const due = [month]
  assert.equal(reminderDue(data, due, Date.parse('2026-12-31T07:59Z')), false)
  assert.equal(reminderDue(data, due, Date.parse('2026-12-31T08:00Z')), true)
  data.notified = '2026-12-31'
  assert.equal(reminderDue(data, due, Date.parse('2026-12-31T21:59Z')), false)
  assert.equal(reminderDue(data, due, Date.parse('2027-01-01T08:00Z')), true)
  const summer = Date.parse('2027-07-30T07:00Z')
  assert.equal(reminderDue(data, due, summer), true)
  assert.equal(reminderDue(data, [], summer), false)
  assert.equal(reminderDue({}, due, summer), false)
})

test('unconfirmed invoices carry forward, skip UoP and can be confirmed out of order', () => {
  const data = { invoiceStart: month, marks: {}, contracts: {
    initial: b2b, '2027-01': { type: 'UoP' }, '2027-02': b2b
  } }
  assert.deepEqual(dueInvoices(data, '2027-01-31'), [month])
  assert.deepEqual(dueInvoices(data, '2027-02-26'), [month, '2027-02'])
  data.issued = { '2027-02': true }
  assert.deepEqual(dueInvoices(data, '2027-03-01'), [month])
  data.issued[month] = true
  assert.deepEqual(dueInvoices(data, '2027-03-01'), [])
})

test('Jira browser sync uses GET across search pages, extra keys and filtered worklogs', async t => {
  const issue = key => ({ key, fields: { summary: '=1+2\tline\nbreak' } })
  const log = (id, started, accountId = 'me') => ({ id, started, author: { accountId }, timeSpentSeconds: 5400 })
  const first = log('1', '2026-03-01T00:01:00.000+0100')
  first.comment = { type: 'doc', content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Spoke to ' }, { type: 'mention', attrs: { text: '@Alex' } },
      { type: 'hardBreak' }, { type: 'text', text: 'Tested <input>' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Done' }] }
  ] }
  const pages = {
    'TEST-1': [first, { ...first, id: 1 }, log('2', '2026-02-28T22:59:00Z'), log('3', '2026-03-31T22:00:00Z')],
    'TEST-2': [log('4', '2026-03-05T13:00:00Z', 'other')],
    'TEST-3': [{ ...log('5', '2026-03-31T21:59:00Z'), comment: '  Plain text  ' }]
  }
  const searches = []
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    if (options.method === 'POST') return new Response('XSRF check failed', { status: 403 })
    const url = new URL(input)
    if (url.pathname.endsWith('/search/jql')) {
      searches.push(url.searchParams)
      return Response.json(url.searchParams.has('nextPageToken')
        ? { issues: [issue('TEST-2')], isLast: true }
        : { issues: [issue('TEST-1')], nextPageToken: 'next+/=', isLast: false })
    }
    if (url.pathname.endsWith('/issue/TEST-3')) return Response.json(issue('TEST-3'))
    const list = pages[url.pathname.split('/').at(-2)]
    const startAt = Number(url.searchParams.get('startAt'))
    return Response.json({ startAt, total: list.length, worklogs: list.slice(startAt, startAt + 1) })
  })
  const request = jira({ address: 'test@example.test', token: 'test' }, new AbortController().signal)
  const entries = await worklogs(request, 'me', '2026-03', ['TEST-1', 'TEST-3'])
  assert.deepEqual(searches.map(p => p.get('nextPageToken')), [null, 'next+/='])
  assert.match(searches[0].get('jql'), /worklogAuthor = currentUser\(\)/)
  assert.equal(searches[0].get('fields'), 'summary')
  assert.deepEqual(entries.map(e => [e.date, e.key]), [['2026-03-01', 'TEST-1'], ['2026-03-31', 'TEST-3']])
  assert.deepEqual(entries.map(e => e.comment), ['Spoke to @Alex\nTested <input>\nDone', 'Plain text'])
  const lines = tsv(entries, 'Alex').trim().split('\r\n')
  assert.equal(lines.length, 3)
  assert.equal(lines[1], "2026-03-01\tAlex\tTEST-1\t'=1+2 line break\t01:30")
  pages['TEST-2'].push(first)
  await assert.rejects(worklogs(request, 'me', '2026-03', []), { key: 'errors.sync' })
})

test('TSV preserves three 20 minute entries and sub-minute time without decimal rounding', () => {
  const entries = [1200, 1200, 1200, 61].map(seconds => ({ date: '2026-12-01', key: 'A-1', summary: 'Test', seconds }))
  const rows = tsv(entries, 'Alex').trim().split('\r\n').map(row => row.split('\t'))
  assert.deepEqual(rows[0], ['Date', 'Name', 'Issue key', 'Issue summary', 'Duration'])
  assert.deepEqual(rows.slice(1).map(row => row.at(-1)), ['00:20', '00:20', '00:20', '00:01:01'])
})

test('Jira respects retry hints, bounds attempts and stops on permanent errors or cancellation', async t => {
  const controller = new AbortController()
  const retries = []
  const request = jira({}, controller.signal, (...args) => retries.push(args))
  const codes = [429, 503, 200, 403, 500, 500, 500, 429]
  t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: codes.shift(), headers: { 'Retry-After': '0' } }))
  assert.deepEqual(await request('myself'), {})
  assert.deepEqual(retries, [[1, 0], [2, 0]])
  assert.equal(retryDelay('20', 0), 20000)
  await assert.rejects(request('myself'), { key: 'errors.jira403' })
  await assert.rejects(request('myself'), { key: 'errors.request', params: { status: 500, scope: 'read:jira-user' } })
  const pending = request('myself')
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})

test('an incomplete page fails the whole sync', async () => {
  const partial = async path => path.startsWith('search/jql?')
    ? { issues: [{ key: 'TEST-1', fields: { summary: 'Test' } }], isLast: true }
    : { startAt: 0, total: 1, worklogs: [] }
  await assert.rejects(worklogs(partial, 'me', month, []), { key: 'errors.incomplete' })
})

test('a shrinking worklog total cannot turn an incomplete read into a complete snapshot', async () => {
  const request = async path => {
    if (path.startsWith('search')) return { issues: [{ key: 'DEMO-1', fields: { summary: 'Test' } }] }
    const startAt = +new URL(path, 'https://example.test').searchParams.get('startAt')
    return startAt === 0
      ? { startAt, total: 2, worklogs: [{ author: { accountId: 'other' } }] }
      : { startAt, total: 1, worklogs: [] }
  }
  await assert.rejects(worklogs(request, 'me', month, []), { key: 'errors.incomplete' })
})
