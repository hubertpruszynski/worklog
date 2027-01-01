import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, annualLeave, billingKey, cacheMonth, changedDates, compareEntries, fingerprints, compareProjects, frequentIssues, matchesEntry, missingMonths,
  closingProgress, forecast, health, invoiceLink, matches, paceHints, previousBalance, savedTotal, snapshotFor, spaces, submissionChanged, weeks, weekStatus, yearReport } from '../src/insights.js'
import { yearTsv } from '../src/exports.js'
import { workPatterns } from '../src/trends.js'
import { calendarEdit, hoursCheckDue, rangePreview, report, undoCalendar, unpaidScenario } from '../src/month.js'

const today = '2026-12-29'
const entry = { id: 'a', time: 1, date: '2026-12-05', key: 'ABC-1', seconds: 3600 }
const profile = { name: 'Alex', contracts: { initial: { type: 'B2B', base: 2100000 } }, marks: {} }

test('automatic history sync covers only elapsed months of this year and last, resuming incomplete months', () => {
  const data = { month: '2026-03', history: { '2026-01': { hashes: {} }, '2026-02': { stale: true, hashes: {} } } }
  const pending = missingMonths(data, '2026-04-10')
  assert.equal(pending.length, 14)
  assert.deepEqual(pending.slice(0, 3), ['2026-04', '2026-02', '2025-12'])
  assert.equal(pending.at(-1), '2025-01')
})

test('year search includes comments and ranks frequency before duration; comparison crosses New Year', () => {
  const logs = [entry, { ...entry, comment: 'Test in Safari' }, { ...entry, key: 'B-3', seconds: 9000 }]
  assert.equal(logs.filter(e => matchesEntry(e, 'safari')).length, 1)
  assert.equal(frequentIssues(logs)[0].seconds, 7200)
  const history = { '2026-12': { projects: { A: 90, B: 12 } }, '2027-01': { projects: { A: 30, C: 300 } } }
  assert.deepEqual(compareProjects(history, '2027-01').map(r => [r.key, r.change]), [['C', 300], ['A', -60], ['B', -12]])
  assert.equal(compareProjects(history, '2026-12'), null)
})

test('only the immediately preceding sent and closed report adjusts plans across New Year', () => {
  const record = { submitted: { total: 157 * 3600, required: 160 } }
  const data = { ...profile, closing: { '2026-12': record }, history: { '2026-12': { total: 170 * 3600 } } }
  const previous = () => previousBalance(data, '2027-01')
  const result = () => report('2027-01', [], {}, profile.contracts.initial, '2027-01-05', previous())
  record.closed = 2
  assert.equal(previous(), undefined)
  record.sent = 1
  assert.equal(previousBalance(data, '2027-02'), undefined)
  assert.equal(result().carry, -3 * 3600)
  assert.equal(result().required, 152)
  assert.equal(result().plan, 155 * 3600)
  assert.equal(result().deficit, 11 * 3600)
  assert.equal(result().invoice, profile.contracts.initial.base)
  record.submitted.total = 169 * 3600
  assert.equal(result().plan, 143 * 3600)
  assert.equal(result().deficit, 0)
  record.closed = null
  assert.equal(previous(), undefined)
  assert.equal(result().plan, 152 * 3600)
})

test('a legacy balance needs unchanged, verified worklogs and billing', () => {
  const month = '2026-12'
  const record = { sent: 1, closed: 2, baseline: { [entry.date]: 'original' }, billing: billingKey(profile, month) }
  const saved = { hashes: record.baseline, total: 169 * 3600 }
  const data = { ...profile, closing: { [month]: record }, history: { [month]: saved } }
  assert.equal(previousBalance(data, '2027-01').carry, 3600)
  saved.hashes = { [entry.date]: 'updated' }
  assert.equal(previousBalance(data, '2027-01').carry, null)
  saved.hashes = record.baseline
  data.marks = { '2026-12-01': 'paid' }
  assert.equal(previousBalance(data, '2027-01').carry, null)
})

test('pace uses finished days, and today can be shorter without double-counting today’s logs', () => {
  const logs = [{ date: '2026-12-01', seconds: 8.75 * 3600 }, { date: '2026-12-02', seconds: 2 * 3600 }]
  const day = '2026-12-02'
  const result = report('2026-12', logs, {}, profile.contracts.initial, day)
  assert.deepEqual(paceHints(result, day), [
    { type: 'shorter', seconds: 2700 }, { type: 'finish', date: '2026-12-30' }
  ])
})

test('an unpaid scenario subtracts additional days without touching the actual invoice or calendar', () => {
  const contract = profile.contracts.initial
  const result = report('2026-12', [], { '2026-12-01': 'unpaid', '2026-12-02': 'lieu' }, contract)
  assert.deepEqual(unpaidScenario(result, contract, 3), { net: 1700000, loss: 300000, hours: 128 })
  assert.equal(unpaidScenario(result, contract, 20), null)
  assert.equal(unpaidScenario(result, contract, 1.5), null)
  assert.equal(result.invoice, 2000000)
  assert.equal(result.required, 152)
})

test('undoing overlapping edits restores both marks and notes, leaving older edits intact', () => {
  const date = '2026-12-31'
  const initial = { marks: {}, notes: {} }
  const first = calendarEdit(initial, { [date]: 'paid' }, { [date]: 'original' })
  const second = calendarEdit(first, { [date]: 'unpaid', '2027-01-04': 'paid' }, {})
  const third = calendarEdit(second, {}, { [date]: 'new note' })
  const reverted = undoCalendar(third, 2)
  assert.deepEqual(reverted.marks, first.marks)
  assert.deepEqual(reverted.notes, first.notes)
  assert.deepEqual(reverted.edits, first.edits)
})

test('closing resumes from a verified report, handles corrections and skips invoices for UoP', () => {
  const month = '2026-12'
  const record = {}
  const hashes = { [entry.date]: 'first' }
  const data = { ...profile, month, closing: { [month]: record }, history: { [month]: { hashes } } }
  const progress = () => closingProgress(data, report(month, [entry], data.marks, data.contracts.initial))
  assert.equal(progress().next, 'Review')
  Object.assign(record, { confirmed: 1, confirmHashes: hashes, confirmBilling: progress().billing })
  assert.equal(progress().next, 'Report')
  Object.assign(record, { downloaded: 2, downloadHashes: hashes, downloadBilling: progress().billing })
  assert.equal(progress().next, 'Invoice')
  data.issued = { [month]: true }
  record.issuedNet = 2100000
  assert.equal(progress().next, 'Email')
  data.history[month].hashes = { [entry.date]: 'second' }
  assert.equal(progress().next, 'Review')
  record.confirmHashes = data.history[month].hashes
  assert.equal(progress().next, 'Report')
  data.marks = { '2026-12-01': 'unpaid' }
  assert.equal(progress().next, 'Review')
  assert.equal(progress().changedInvoice, true)
  record.confirmBilling = record.downloadBilling = progress().billing
  record.downloadHashes = record.confirmHashes
  assert.equal(progress().next, 'Invoice')
  assert.equal(progress().issued, false)
  record.issuedNet = 2000000
  assert.equal(progress().next, 'Email')
  data.contracts = { initial: { type: 'UoP' } }
  data.issued = {}
  record.confirmBilling = record.downloadBilling = progress().billing
  assert.deepEqual(progress().steps, ['Review', 'Report', 'Email'])
  assert.equal(progress().changedInvoice, false)
  assert.equal(progress().next, 'Email')
  data.closing[month] = { sent: 3, closed: 4 }
  assert.equal(progress().next, 'Done')
})

test('report differences survive unchanged Jira syncs and identify local edits separately', () => {
  const month = '2026-12'
  const original = { [entry.date]: 'first' }
  const record = { confirmed: 1, confirmHashes: original, confirmBilling: billingKey(profile, month) }
  const data = { ...profile, month, closing: { [month]: record }, history: { [month]: { hashes: original } } }
  const changes = () => closingProgress(data, {}).reportChanges
  assert.equal(changes(), null)
  data.history[month].hashes = { [entry.date]: 'edited' }
  assert.deepEqual(compareEntries([entry], [entry]), [])
  assert.deepEqual(changes().worklogs, [entry.date])
  assert.equal(changes().since, 'confirmation')
  data.history[month].hashes = original
  data.marks = { '2026-12-11': 'paid', '2027-01-05': 'paid' }
  assert.deepEqual(changes().worklogs, [])
  assert.deepEqual(changes().calendar, ['2026-12-11'])
  data.name = 'New name'
  data.contracts = { initial: { type: 'B2B', base: 2400000 } }
  assert.deepEqual(changes().fields, ['reportName', 'monthlyRate'])
  Object.assign(record, { downloaded: 2, downloadHashes: original, downloadBilling: record.confirmBilling })
  record.confirmBilling = billingKey(data, month)
  assert.equal(changes().since, 'download')
  Object.assign(record, { sent: 3, baseline: original, billing: record.downloadBilling })
  assert.equal(changes().since, 'submission')
  assert.equal(submissionChanged(data, month), true)
  data.marks = {}
  data.name = profile.name
  data.contracts = profile.contracts
  assert.equal(changes(), null)
})

test('invoice shortcuts accept only HTTPS links without credentials', () => {
  assert.equal(invoiceLink('https://www.ifirma.pl/app').hostname, 'www.ifirma.pl')
  for (const url of ['', undefined, 'javascript:alert(1)', 'http://example.test', 'https://user:pass@example.test']) {
    assert.equal(invoiceLink(url), null)
  }
})

test('leave preview crosses New Year, skips holidays and weekends and uses each year’s allowance and rate', () => {
  const data = { ...profile, allowances: { 2026: 4, 2027: 2 },
    contracts: { ...profile.contracts, '2027-01': { type: 'UoP' } }, marks: { '2026-12-30': 'holiday' } }
  const paid = rangePreview(data, '2026-12-23', '2027-01-06', 'paid')
  assert.deepEqual(Object.keys(paid.marks).filter(d => paid.marks[d] === 'paid'),
    ['2026-12-23', '2026-12-28', '2026-12-29', '2026-12-31', '2027-01-04', '2027-01-05'])
  assert.deepEqual(paid.allowances.map(a => a.left), [0, 0])
  assert.equal(paid.skipped, 9)
  assert.deepEqual(paid.impacts.map(i => i.hours), [-32, -16])
  const unpaid = rangePreview(data, '2026-12-31', '2027-01-04', 'unpaid')
  assert.equal(unpaid.impacts[0].delta, -105000)
  assert.equal(unpaid.impacts[1].amount, null)
  assert.deepEqual(data.marks, { '2026-12-30': 'holiday' })
})

test('submission comparison survives reordering and detects edits, additions and removals on the affected dates', async () => {
  const next = { ...entry, id: 'b', date: '2026-12-06' }
  const list = [entry, next, { ...entry, id: 'c' }]
  const baseline = await fingerprints(list)
  assert.deepEqual(changedDates(baseline, await fingerprints(list.toReversed())), [])
  const hashes = await fingerprints([{ ...entry, comment: 'Changed' }, list[2], { ...next, date: '2026-12-07' }])
  assert.deepEqual(changedDates(baseline, hashes), ['2026-12-05', '2026-12-06', '2026-12-07'])
  const month = '2026-12'
  const data = { ...profile, closing: { [month]: { sent: 1, closed: 2, baseline, billing: billingKey(profile, month) } },
    history: { [month]: { hashes: baseline } } }
  assert.equal(submissionChanged(data, month), false)
  assert.equal(submissionChanged({ ...data, marks: { '2026-12-10': 'paid' } }, month), true)
  assert.equal(submissionChanged({ ...data, history: { [month]: { hashes } } }, month), true)
})

test('health review and worklog search retain each distinct log, even on leave', async () => {
  const long = { ...entry, seconds: 46800, date: '2026-12-30', comment: 'Team meeting' }
  const entries = [long, { ...long, id: 'b', comment: 'Review' }]
  const result = report('2026-12', entries, { [long.date]: 'paid' }, { type: 'UoP' }, today)
  const { duplicates } = analyze(entries)
  const flags = health(result, duplicates, await fingerprints(entries))
  assert.deepEqual(flags.map(f => f.type), ['onLeave', 'overDay', 'long', 'future', 'long', 'future', 'duplicates'])
  assert.match(flags[1].id, /^2026-12-30:Over 24 h in one day \(26 h\):/)
  assert.equal(new Set(flags.map(f => f.id)).size, flags.length)
  const day = result.days[29]
  assert.equal(matches(day, 'MEETING', 'leave', duplicates), long.seconds)
  assert.equal(matches(day, 'abc', 'duplicates', duplicates), long.seconds * 2)
  assert.equal(matches(day, '', 'weekend', duplicates), null)
})

test('outdated Jira history is excluded consistently without losing the saved invoice or cached data', async () => {
  const month = '2026-12'
  const saved = await savedTotal([entry], month, profile, today)
  const data = { ...profile, issued: { [month]: true }, closing: { [month]: { issuedNet: 12345 } }, history: { [month]: saved } }
  assert.equal(yearReport(data, 2026, today).totals.logged, entry.seconds)
  saved.stale = true
  const { rows, totals, projects } = yearReport(data, 2026, today)
  assert.equal(rows[11].stale, true)
  assert.equal(rows[11].saved, undefined)
  assert.equal(totals.logged, 0)
  assert.equal(totals.complete, 0)
  assert.equal(totals.net, 12345)
  assert.deepEqual(projects, [])
  const patterns = workPatterns(data, 2026, today)
  assert.equal(patterns.months[11].logged, null)
  assert.equal(patterns.dates.find(d => d.date === entry.date).stale, true)
  assert.equal(saved.total, entry.seconds)
})

test('year stats count a worked weekend once, keep issued amounts and omit them from hidden exports', async () => {
  const logs = [entry, { ...entry, id: 'b', date: '2026-12-06', key: 'XYZ-1' }]
  const month = '2026-12'
  const data = { ...profile, issued: { [month]: true }, closing: { [month]: { issuedNet: 2012345 } },
    history: { [month]: await savedTotal(logs, month, profile, today) } }
  const year = yearReport(data, 2026, today)
  assert.equal(year.totals.net, 2012345)
  assert.equal(year.totals.worked, 2)
  assert.equal(year.weekends, 1)
  assert.deepEqual(year.projects, [['ABC', 3600], ['XYZ', 3600]])
  assert.match(yearTsv(year, false), /20123\.45/)
  assert.doesNotMatch(yearTsv(year, true), /20123\.45|PLN/)
})

test('revisiting a cached month replaces its snapshot without evicting another month', () => {
  let data = {}
  for (const month of ['01', '02', '03', '04', '05', '06', '02', '07']) {
    const snapshot = { month, time: 1, entries: [], changes: ['temporary'] }
    data = { snapshot, cache: cacheMonth(data, snapshot) }
  }
  assert.equal(snapshotFor(data, '01'), undefined)
  assert.deepEqual(data.cache.map(s => s.month), ['02', '06', '05', '04', '03'])
  assert.equal(snapshotFor(data, '02').changes, undefined)
})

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

test('a Sunday alone has no target; a met month covers a short week without changing its balance', () => {
  const { days } = report('2026-11', [], {}, { type: 'UoP' }, today)
  const [sunday, short] = weeks(days, today)
  assert.equal(weekStatus(sunday, true), 'off')
  assert.equal(weekStatus(short, false), 'short')
  assert.equal(weekStatus(short, true), 'covered')
  assert.equal(short.balance, -40 * 3600)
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
    '2026-12-02': 'unpaid', '2027-01-04': 'paid', '2026-12-18': 'sat:2026-12-26' }
  assert.deepEqual(annualLeave(marks, 2026, today), {
    used: ['2026-12-04'], planned: ['2026-12-31'], unpaid: ['2026-12-02'], lieu: ['2026-12-30'], saturday: ['2026-12-18']
  })
  const profile = { hoursReminders: true, marks }
  assert.equal(hoursCheckDue(profile, Date.parse('2026-12-22T13:00Z')), false)
  assert.equal(hoursCheckDue(profile, Date.parse('2026-12-23T07:59Z')), false)
  assert.equal(hoursCheckDue(profile, Date.parse('2026-12-23T08:00Z')), true)
  assert.equal(hoursCheckDue({ ...profile, hoursNotified: today }, Date.parse('2026-12-29T11:00Z')), false)
})
