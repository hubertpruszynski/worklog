import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewWorklog, saveWorklog, searchIssues, warsawStart } from '../src/jira.js'

const data = { writeWorklogs: true, accountId: 'me', month: '2026-07', address: 'alex@example.test', token: 'test' }
const fields = { issue: 'abc-12', date: '2026-07-01', start: '00:20', duration: '1:30', comment: 'One\nTwo' }
const signal = new AbortController().signal

test('issue picker sends text as a parameter and combines history and live results using plain titles', async () => {
  const term = 'Łódź & JQL = "test"'
  const item = { key: 'ABC-12', summary: '<b>HTML</b>', summaryText: 'Łódź' }
  const matches = await searchIssues(async path => {
    const url = new URL(path, 'https://example.test')
    assert.equal(url.pathname, '/issue/picker')
    assert.equal(url.searchParams.get('query'), term)
    assert(!url.searchParams.get('currentJQL').includes(term))
    return { sections: [{ issues: [item] }, { issues: [item, { key: 'B-8', summaryText: 'Another issue' }] }] }
  }, term)
  assert.deepEqual([...matches], [['ABC-12', 'Łódź'], ['B-8', 'Another issue']])
})

test('Warsaw times preserve the instant across month boundaries and reject gaps and ambiguous starts', () => {
  assert.equal(warsawStart(fields.date, fields.start), Date.parse('2026-06-30T22:20Z'))
  assert.throws(() => warsawStart('2026-03-29', '02:30'), { key: 'errors.warsaw' })
  assert.throws(() => warsawStart('2026-10-25', '02:30'), { key: 'errors.warsaw' })
  const second = Date.parse('2026-10-25T01:30Z')
  assert.equal(warsawStart('2026-10-25', '02:30', second), second)
})

test('review checks permissions without writing; a timed-out create is never automatically repeated', async t => {
  const writes = []
  let allowed = false
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('myself')) return Response.json({ accountId: 'me', displayName: 'Alex' })
    if (url.includes('mypermissions?')) return Response.json({ permissions: { WORK_ON_ISSUES: { havePermission: allowed } } })
    if (!init.method) return Response.json({ key: 'ABC-12', fields: { summary: 'Example' } })
    writes.push({ url, init })
    throw new TypeError('Lost connection')
  })
  await assert.rejects(reviewWorklog({ ...data, writeWorklogs: false }, fields, null, signal), { key: 'errors.editing' })
  await assert.rejects(reviewWorklog(data, fields, null, signal), { key: 'errors.logDenied' })
  allowed = true
  const draft = await reviewWorklog(data, fields, null, signal)
  assert.equal(writes.length, 0)
  assert.equal(await saveWorklog(data, draft, signal), null)
  assert.equal(writes.length, 1)
  const [{ url, init }] = writes
  assert.match(url, /issue\/ABC-12\/worklog\?adjustEstimate=leave$/)
  assert.equal(init.method, 'POST')
  const body = JSON.parse(init.body)
  assert.equal(body.timeSpentSeconds, 5400)
  assert.equal(body.started, '2026-06-30T22:20:00.000+0000')
  assert.deepEqual(body.comment.content.map(p => p.content[0].text), ['One', 'Two'])
})

test('editing rechecks ownership and revision, keeping rich text and visibility when only time changes', async t => {
  const current = {
    id: '32', author: { accountId: 'other' }, timeSpentSeconds: 300, started: '2026-07-01T00:20:00+0200',
    visibility: { type: 'role', value: 'Team' }, updated: 'v2',
    comment: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'mention', attrs: { text: '@Alex' } }] }] }
  }
  const log = { id: '32', key: 'ABC-12', seconds: 300, time: Date.parse(current.started), updated: 'v1', comment: '@Alex' }
  const writes = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('myself')) return Response.json({ accountId: 'me', displayName: 'Alex' })
    if (url.includes('mypermissions?')) return Response.json({ permissions: { EDIT_ALL_WORKLOGS: { havePermission: true } } })
    if (url.includes('fields=summary')) return Response.json({ key: log.key, fields: { summary: 'Example' } })
    if (init.method) writes.push({ url, init })
    return Response.json(current)
  })
  const draft = await reviewWorklog(data, { ...fields, comment: log.comment }, log, signal)
  await assert.rejects(saveWorklog(data, draft, signal), { key: 'errors.owner' })
  current.author.accountId = 'me'
  await assert.rejects(saveWorklog(data, draft, signal), { key: 'errors.owner' })
  assert.equal(writes.length, 0)
  current.updated = log.updated
  assert.equal(await saveWorklog(data, draft, signal), '32')
  assert.equal(writes[0].init.method, 'PUT')
  assert.match(writes[0].url, /worklog\/32\?adjustEstimate=leave$/)
  const body = JSON.parse(writes[0].init.body)
  assert.deepEqual(body.comment, current.comment)
  assert.deepEqual(body.visibility, current.visibility)
})

test('delete requires permission and a fresh own entry, sends one bodyless DELETE and accepts 204', async t => {
  const log = { id: '32', key: 'ABC-12', date: fields.date, time: warsawStart(fields.date, fields.start), seconds: 300, comment: '' }
  const draft = { ...log, log, remove: true }
  let allowed = false, author = 'other'
  const writes = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('myself')) return Response.json({ accountId: 'me', displayName: 'Alex' })
    if (url.includes('mypermissions?')) return Response.json({ permissions: { DELETE_OWN_WORKLOGS: { havePermission: allowed } } })
    if (!init.method) return Response.json({ id: log.id, author: { accountId: author }, started: new Date(log.time), timeSpentSeconds: 300 })
    writes.push({ url, init })
    return new Response(null, { status: 204 })
  })
  await assert.rejects(saveWorklog(data, draft, signal), { key: 'errors.deleteDenied' })
  allowed = true
  await assert.rejects(saveWorklog(data, draft, signal), { key: 'errors.owner' })
  author = 'me'
  assert.equal(await saveWorklog(data, draft, signal), log.id)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].init.method, 'DELETE')
  assert.equal(writes[0].init.body, undefined)
  assert.match(writes[0].url, /worklog\/32\?adjustEstimate=leave$/)
})
