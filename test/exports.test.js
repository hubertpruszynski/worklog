import test from 'node:test'
import assert from 'node:assert/strict'
import { report } from '../src/month.js'
import { email, tsv } from '../src/exports.js'
import { yearReport } from '../src/insights.js'
import { yearTsv } from '../src/exports.js'

const name = 'Ala Żak', month = '2026-12', today = '2026-12-08'
const entries = [{ date: '2026-12-01', seconds: 28861, key: 'A-1', summary: '=A\tB\nłódź' }]
const marks = { '2026-12-02': 'paid', '2026-12-03': 'unpaid', '2026-12-04': 'sat:2026-12-26' }

for (const type of ['B2B', 'UoP']) {
  test(`${type} accounting files and email match the English release exactly`, () => {
    const b2b = type === 'B2B'
    const contract = { type, base: 1234567 }
    const r = report(month, entries, marks, contract, today)
    assert.deepEqual([r.total, r.required, r.invoice, r.deficit], [28861, 144, b2b ? 1175778 : null, 28739])
    assert.deepEqual(r.days.slice(0, 9).map(d => d.status),
      ['complete', 'off', 'off', 'off', 'off', 'off', 'missing', 'today', 'upcoming'])
    const invoice = b2b ? ' and invoice' : ''
    assert.deepEqual(email(month, name, type, r), {
      to: 'CO3 Accounting Team <accounting@co3.io>',
      subject: `December 2026 – Timesheet${invoice} – Ala Żak`,
      body: `Hi CO3 Accounting Team,\n\nPlease find attached my timesheet${invoice} for December 2026.\n\n` +
        'Total time logged: 8 h 1 min 1 s\nPaid leave: 1 day (Dec 2)\nUnpaid leave: 1 day (Dec 3)\n\nBest regards,\nAla Żak'
    })
    assert.equal(tsv(entries, name), 'Date\tName\tIssue key\tIssue summary\tDuration\r\n' +
      "2026-12-01\tAla Żak\tA-1\t'=A B łódź\t08:01:01\r\n")
    const history = { [month]: { total: r.total, projects: { A: r.total }, daily: { '2026-12-01': r.total } } }
    const annual = yearReport({ marks, contracts: { initial: contract }, issued: { [month]: b2b }, history }, '2026', today)
    assert.equal(yearTsv({ ...annual, rows: annual.rows.slice(-1) }),
      'Month\tLogged\tRequired\tBalance\tStatus\tInvoice\tIssued net (PLN)\r\n' +
      `2026-12\t8 h 1 min 1 s\t144:00\t−135 h 58 min 59 s\tIn progress\t${b2b ? 'Issued\t11757.78' : '—\t'}\r\n` +
      '\r\nJira space\tLogged\r\nA\t8 h 1 min 1 s\r\n')
  })
}
