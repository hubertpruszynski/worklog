import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.window = {}
globalThis.location = { href: 'https://share.co3.io/worklog/' }
const { syncShare, versionPreview, versionList, expiredVersions, differences, deviceConfig, connectDevice, registerDevice,
  listDevices, forgetDevice, issueTicket, claimTicket, revokeDevice, DeviceRevoked, deviceWarning, changedSettings } = await import('../src/share.js')
const { backup, encryptRecord, restore } = await import('../src/backup.js')
const { snapshotFor } = await import('../src/insights.js')
const { syncProfile } = await import('../src/shareSync.js')
const { currentSnapshot } = await import('../src/sync.js')

const config = { project: 'my-project', apiKey: 'example-api-key', password: 'a test password' }
const profile = {
  accountId: 'user', name: 'Test', month: '2026-12', invoiceStart: '2026-12', extra: [], marks: {},
  contracts: { initial: { type: 'UoP' } }, reports: { '2026-11': { text: 'Date\tName\r\n2026-11-02\tTest', time: 12 } }
}
const signal = new AbortController().signal

test('pre-language backups keep their calendar, selected day and archived TSV', async () => {
  const legacy = { ...profile, version: 2, issued: {}, allowances: {}, history: {}, hideAmounts: false,
    selected: { '2026-12': '2026-12-04' }, marks: { '2026-12-04': 'sat:2026-12-26' } }
  const saved = await restore(await encryptRecord(legacy, config.password), config.password, profile.accountId)
  for (const key of ['selected', 'month', 'marks', 'reports', 'contracts']) assert.deepEqual(saved[key], legacy[key])
  assert.equal(saved.language, undefined)
})

function mockShare(t) {
  const files = new Map()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const root = 'https://share.co3.io/api/v1/projects/my-project/files'
    assert.equal(options.headers['X-Api-Key'], config.apiKey)
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    if (url === root) return Response.json([...files].map(([path, file]) => ({ path, size: file.size })))
    assert(url.startsWith(`${root}/worklog-backups/`))
    const path = url.slice(root.length + 1)
    if (options.method === 'GET') return new Response(files.get(path))
    if (options.method === 'DELETE') {
      assert(files.delete(path))
      return new Response(null, { status: 204 })
    }
    assert.equal(options.method, 'PUT')
    if (!path.endsWith('.device')) assert(!files.has(path))
    const file = options.body.get('file')
    files.set(path, file)
    return Response.json({ path, size: file.size })
  })
  return files
}

test('file restore, device setup and subsequent Share sync preserve language and archives', async t => {
  mockShare(t)
  const a = { ...profile, language: 'pl' }
  const saved = await restore(await backup(a, config.password), config.password, profile.accountId)
  assert.equal(saved.language, 'pl')
  const first = await syncShare(a, config, signal)
  const b = { ...profile, ...await connectDevice(config, profile.accountId) }
  assert.equal(b.language, 'pl')
  await syncShare({ ...a, language: 'en' }, first.patch.share, signal)
  const { patch } = await syncShare(b, b.share, signal)
  assert.equal(patch.language, 'en')
  assert.deepEqual(patch.reports, profile.reports)
})

test('one-use tickets reject expiry, replay and competing claims', async t => {
  const files = mockShare(t)
  const secret = crypto.getRandomValues(new Uint8Array(32))
  const ticket = await issueTicket(config, profile.accountId, secret, Date.now() + 600000)
  assert.deepEqual(new Uint8Array(await claimTicket(ticket)), secret)
  assert.equal(files.size, 0)
  await assert.rejects(claimTicket(ticket), { key: 'errors.expired' })
  const past = await issueTicket(config, profile.accountId, secret, Date.now() - 10)
  await assert.rejects(claimTicket(past), { key: 'errors.expired' })
  const next = await issueTicket(config, profile.accountId, secret, Date.now() + 600000)
  const results = await Promise.allSettled([claimTicket(next), claimTicket(next)])
  assert.ok(results.filter(r => r.status === 'fulfilled').length <= 1)
  await syncShare(profile, config, signal)
  assert.ok(![...files.keys()].some(path => path.includes(past.id)))
})

test('reported issues are encrypted; remote disconnect stops reads and uploads for just that device', async t => {
  const files = mockShare(t)
  const first = (await syncShare(profile, config, signal)).patch.share
  const other = { ...profile, ...await connectDevice(config, profile.accountId) }
  const second = (await syncShare(other, other.share, signal)).patch.share
  await registerDevice(second, profile.accountId, signal, { issue: 'Jira sync failed', expires: '2027-01-03' })
  const [record] = await listDevices(first, profile.accountId, signal)
  assert.deepEqual(deviceWarning(record, '2026-12-30'), { status: 'failed', expiry: '2027-01-03' })
  assert.deepEqual(deviceWarning(record, '2026-11-30'), { status: 'failed', expiry: null })
  assert.ok(!(await [...files.values()].at(-1).text()).includes('Jira sync failed'))
  await assert.rejects(revokeDevice(first, profile.accountId, first.deviceId, signal), { key: 'errors.differentDevice' })
  await revokeDevice(first, profile.accountId, second.deviceId, signal)
  await assert.rejects(versionPreview({ ...profile, share: second }, second.head, signal), DeviceRevoked)
  await assert.rejects(syncShare({ ...other, name: 'Stale' }, second, signal), DeviceRevoked)
  assert.equal((await syncShare(profile, first, signal)).versions.length, 1)
  assert.equal((await listDevices(first, profile.accountId, signal))[0].revoked, true)
})

test('restore only one dated setting as a new version while retaining current changes and archives', async t => {
  mockShare(t)
  const a = { ...profile, marks: { '2026-12-08': 'paid' } }
  const first = await syncShare(a, config, signal)
  const b = { ...profile, theme: 'dark', marks: { '2026-12-08': 'unpaid', '2026-12-09': 'paid' } }
  Object.assign(b, (await syncShare(b, first.patch.share, signal)).patch)
  const preview = await versionPreview(b, first.revision, signal)
  assert.deepEqual(changedSettings(b, preview.saved).map(o => o.key).sort(), ['marks/2026-12-08', 'marks/2026-12-09', 'theme'])
  const edit = { ...preview, setting: 'marks/2026-12-08' }
  const result = await syncShare(b, b.share, signal, edit)
  assert.equal(result.versions.length, 3)
  const saved = await connectDevice(config, profile.accountId)
  assert.equal(saved.theme, 'dark')
  assert.deepEqual(saved.marks, { '2026-12-08': 'paid', '2026-12-09': 'paid' })
  assert.deepEqual(saved.reports, b.reports)
  await assert.rejects(syncShare(b, b.share, signal, edit), { key: 'errors.restore' })
})

test('encrypted device records track readers without creating backups; version history identifies the editor', async t => {
  const files = mockShare(t)
  const first = (await syncShare(profile, config, signal)).patch.share
  await registerDevice(first, profile.accountId, signal)
  const other = { ...profile, ...await connectDevice(config, profile.accountId) }
  const second = (await syncShare(other, other.share, signal)).patch.share
  await registerDevice(second, profile.accountId, signal)
  assert.notEqual(first.deviceId, second.deviceId)
  assert.equal((await listDevices(first, profile.accountId, signal)).length, 2)
  assert.equal(files.size, 3)
  const edit = { ...other, marks: { '2026-12-10': 'paid' } }
  const { patch: { share } } = await syncShare(edit, second, signal)
  await registerDevice(share, profile.accountId, signal)
  const { version } = await versionPreview({ ...profile, share: first }, share.head, signal)
  assert.deepEqual(version.metadata.changes, ['marks/2026-12-10'])
  assert.ok(version.metadata.device.endsWith(second.deviceId.slice(0, 4).toUpperCase()))
  await forgetDevice(share, profile.accountId, signal)
  assert.deepEqual((await listDevices(first, profile.accountId, signal)).map(d => d.id), [first.deviceId])
})

test('a daily check detects same-size damage in an older backup and stops before publishing edits', async t => {
  const files = mockShare(t)
  const first = (await syncShare(profile, config, signal)).patch.share
  const { patch: { share } } = await syncShare({ ...profile, name: 'Updated' }, first, signal)
  const [path, file] = [...files][0]
  files.set(path, new Blob([new Uint8Array(file.size)]))
  share.checks[first.head].checked -= 86_400_000
  await assert.rejects(syncShare({ ...profile, name: 'Next' }, share, signal), { key: 'errors.versionCheck', params: { sequence: 1 } })
  assert.equal(files.size, 2)
})

test('device setup reads the latest backup without publishing or replacing unsynced changes', async t => {
  const files = mockShare(t)
  await assert.rejects(connectDevice(config, profile.accountId), { key: 'errors.conflict' })
  const data = { ...profile, ...(await syncShare(profile, config, signal)).patch }
  const link = await deviceConfig(data)
  assert.deepEqual(link, config)
  data.marks = { '2026-12-31': 'paid' }
  await assert.rejects(deviceConfig(data), { key: 'errors.pending' })
  Object.assign(data, (await syncShare(data, data.share, signal)).patch)
  const restored = await connectDevice(link, data.accountId)
  assert.deepEqual(restored.marks, data.marks)
  assert.deepEqual(restored.reports, data.reports)
  assert.equal(restored.share.head, data.share.head)
  await syncShare({ ...restored, accountId: data.accountId }, restored.share, signal)
  assert.equal(files.size, 2)
})

test('encrypted backups carry exact TSV files, never credentials, and reject other accounts and passwords', async () => {
  const file = await backup({ ...profile, share: config, token: 'token', snapshot: { entries: [{}] } }, config.password)
  assert(!(await file.text()).includes(profile.reports['2026-11'].text))
  const saved = await restore(file, config.password, profile.accountId)
  assert.deepEqual(saved.reports, profile.reports)
  for (const key of ['share', 'token', 'snapshot']) assert(!Object.hasOwn(saved, key))
  await assert.rejects(restore(file, config.password, 'other'), { key: 'errors.account' })
  await assert.rejects(restore(file, 'wrong password', profile.accountId), { key: 'errors.open' })
})

test('linking, pulling, independent edits and restoring an older version never overwrite a file', async t => {
  const files = mockShare(t)
  const first = await syncShare(profile, config, signal)
  const a = { ...profile, ...first.patch }
  const b = { ...profile, month: '2027-01', reports: {} }
  const link = await syncShare(b, config, signal)
  assert(link.conflict)
  assert.deepEqual(differences(b, link.saved), ['reports/2026-11'])
  const accepted = await syncShare(b, config, signal, link)
  Object.assign(b, accepted.patch)
  assert.equal(b.month, '2027-01')
  assert.deepEqual(b.reports, a.reports)
  await syncShare(b, b.share, signal)
  assert.equal(files.size, 1)
  a.notes = { '2026-12-10': 'A' }
  Object.assign(a, (await syncShare(a, a.share, signal)).patch)
  Object.assign(b, (await syncShare(b, b.share, signal)).patch)
  assert.deepEqual(b.notes, a.notes)
  b.marks = { '2026-12-14': 'paid' }
  a.notes = { '2026-12-10': 'B' }
  Object.assign(a, (await syncShare(a, a.share, signal)).patch)
  const updated = await syncShare(b, b.share, signal)
  assert(!updated.conflict)
  Object.assign(b, updated.patch)
  assert.deepEqual(b.notes, a.notes)
  assert.equal(b.marks['2026-12-14'], 'paid')
  assert.equal(files.size, 4)
  await assert.rejects(syncShare(b, b.share, signal, link), { key: 'errors.revision' })
  const old = await versionPreview(b, first.revision, signal)
  const restored = await syncShare(b, b.share, signal, old)
  assert.deepEqual(restored.patch.marks, {})
  assert.deepEqual(restored.patch.notes, {})
  assert.equal(files.size, 5)
})

test('a different Share fingerprint keeps the old Jira entries for preview only, even when hours match', async t => {
  mockShare(t)
  const month = profile.month
  const row = (time, hash) => ({ time, total: 3600, daily: { '2026-12-01': 3600 }, hashes: { '2026-12-01': hash } })
  const snapshot = { month, time: 1, entries: [{ seconds: 3600, summary: 'old' }] }
  const a = { ...profile, snapshot, history: { [month]: row(1, 'old') } }
  const { patch } = await syncShare(a, config, signal)
  await syncShare({ ...a, history: { [month]: row(2, 'new') } }, patch.share, signal)
  let updated = { ...a, ...patch }
  await syncProfile(updated, { config: patch.share, fill: true }, {
    signal, devices() {},
    reader: () => assert.fail('refresh the active month before backfilling history'),
    commit: change => (updated = { ...updated, ...change(updated) })
  })
  assert.deepEqual(updated.history[month], row(2, 'new'))
  assert.equal(updated.snapshot, null)
  assert.deepEqual(snapshotFor(updated), snapshot)
  assert.equal(currentSnapshot(updated, snapshot), false)
})

test('year plans merge independently across devices and reject dates outside their saved year', async t => {
  mockShare(t)
  const first = await syncShare(profile, config, signal)
  const linked = { ...profile, ...first.patch }
  const plan = { dates: ['2027-08-13'], pool: 10, reserve: 2, minimum: 4, region: '', summer: '08',
    off: { '2027-01-04': 'sat:2026-12-26', '2027-01-01': 'free' } }
  const other = { ...plan, dates: ['2028-07-03'], summer: 'any', off: {} }
  await syncShare({ ...linked, yearPlans: { 2027: plan } }, linked.share, signal)
  const result = await syncShare({ ...linked, yearPlans: { 2028: other } }, linked.share, signal)
  assert.deepEqual(result.patch.yearPlans, { 2027: plan, 2028: other })
  assert.deepEqual(result.patch.marks, {})
  const file = await backup({ ...profile, yearPlans: { 2028: plan } }, config.password)
  await assert.rejects(restore(file, config.password, profile.accountId), { key: 'errors.profile' })
})

test('only conflicting dates require a choice; distinct changes and deletions survive either choice', async t => {
  mockShare(t)
  const user = { ...profile, notes: { '2026-12-01': 'old' } }
  const { patch } = await syncShare(user, config, signal)
  await syncShare({ ...user, marks: { '2026-12-09': 'paid' }, notes: {} }, patch.share, signal)
  const local = { ...user, marks: { '2026-12-09': 'work', '2026-12-11': 'paid' } }
  const conflict = await syncShare(local, patch.share, signal)
  assert.deepEqual(conflict.overlaps, ['marks/2026-12-09'])
  for (const version of [conflict.localChoice, conflict.remoteChoice]) {
    assert.deepEqual(version.notes, {})
    assert.equal(version.marks['2026-12-11'], 'paid')
  }
  assert.equal(conflict.remoteChoice.marks['2026-12-09'], 'paid')
  assert.equal(conflict.localChoice.marks['2026-12-09'], 'work')
  const edited = { ...local, notes: { ...local.notes, '2026-12-12': 'another tab' } }
  const refreshed = { ...local, history: { [local.month]: { total: 3600, time: 1 } } }
  await assert.rejects(syncShare(refreshed, patch.share, signal, conflict), { key: 'errors.local' })
  for (const saved of [conflict.localChoice, conflict.remoteChoice]) {
    await assert.rejects(syncShare(edited, patch.share, signal, { ...conflict, saved }), { key: 'errors.local' })
  }
  const fresh = await syncShare(edited, patch.share, signal)
  const resolved = await syncShare(edited, patch.share, signal, { ...fresh, saved: fresh.remoteChoice })
  assert.equal(resolved.patch.notes['2026-12-12'], 'another tab')
  assert.equal(resolved.patch.marks['2026-12-09'], 'paid')
})

test('two devices cannot consume the same Saturday twice, including across New Year', async t => {
  mockShare(t)
  const { patch } = await syncShare(profile, config, signal)
  const source = 'sat:2026-12-26'
  const dec = { '2026-12-31': source }, jan = { '2027-01-04': source }
  await syncShare({ ...profile, marks: dec }, patch.share, signal)
  const conflict = await syncShare({ ...profile, marks: jan }, patch.share, signal)
  assert.deepEqual(conflict.overlaps, ['saturday/2026-12-26'])
  assert.deepEqual(conflict.localChoice.marks, jan)
  assert.deepEqual(conflict.remoteChoice.marks, dec)
  for (const marks of [{ ...jan, ...dec }, { '2027-02-01': source }, { '2027-01-04': 'sat:2026-12-25' }]) {
    const file = await backup({ ...profile, marks }, config.password)
    await assert.rejects(restore(file, config.password, profile.accountId), { key: 'errors.profile' })
  }
})

test('a same-size corrupt upload never triggers pruning', async t => {
  const files = mockShare(t)
  const data = { ...profile }
  for (let i = 0; i < 5; i++) {
    data.name = `Name ${i}`
    Object.assign(data, (await syncShare(data, data.share ?? config, signal)).patch)
  }
  t.mock.method(files, 'get', path => new Blob([new Uint8Array(Map.prototype.get.call(files, path).size)]))
  data.name = 'Edited'
  await assert.rejects(syncShare(data, data.share, signal), { key: 'errors.open' })
  assert.equal(files.size, 6)
})

test('simultaneous uploads produce two reviewable versions rather than a silent last writer', async t => {
  const files = mockShare(t)
  const { patch } = await syncShare(profile, config, signal)
  const device = { ...profile, ...patch }
  await Promise.all(['One', 'Two'].map(name => syncShare({ ...device, name }, device.share, signal)))
  const next = await syncShare(device, device.share, signal)
  assert.equal(next.heads.length, 2)
  assert(next.conflict)
  const merged = await syncShare(device, device.share, signal, next)
  assert.equal(merged.heads.length, 1)
  assert.equal(files.size, 4)
})

test('five full backups retain previous and current year data after pruning', async t => {
  const files = mockShare(t)
  const history = { '2025-12': { time: 1, total: 7200 }, '2026-01': { time: 2, total: 3600 } }
  const data = { ...profile, history }
  let latest
  for (let i = 1; i <= 7; i++) {
    data.name = `Revision ${i}`
    latest = await syncShare(data, data.share ?? config, signal)
    Object.assign(data, latest.patch)
  }
  assert.equal(files.size, 5)
  assert.deepEqual(latest.versions.map(v => v.sequence), [7, 6, 5, 4, 3])
  const { saved } = await versionPreview(data, latest.versions.at(-1).id, signal)
  assert.equal(saved.name, 'Revision 3')
  assert.deepEqual(saved.history, history)
  assert.deepEqual(saved.reports, profile.reports)
})

test('cleanup skips unrelated files and waits for concurrent versions to be resolved', () => {
  const id = n => String(n).padStart(24, '0')
  const rows = Array.from({ length: 7 }, (_, n) => ({
    path: `own/${n + 1}-1770000000000-${id(n + 1)}_${id(n)}.backup`
  }))
  const index = versionList([...rows, { path: 'own/note' }, { path: 'other/file.backup' }], 'own/')
  assert.equal(index.versions.length, 7)
  assert.deepEqual(expiredVersions(index).map(v => v.id), [id(1), id(2)])
  rows.push({ path: `own/7-1770000000000-${id(8)}_${id(6)}.backup` })
  assert.deepEqual(expiredVersions(versionList(rows, 'own/')), [])
})
