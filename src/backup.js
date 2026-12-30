import { derive } from './vault.js'
import { calendar, isSaturdayOff, labels, shift } from './month.js'
import { invoiceLink } from './insights.js'
import { regions } from './holidays.js'

// Explicit allowlist: never include Jira/Share credentials, session keys or cached entries.
export function portable({ name, month, contracts, marks, extra, invoiceStart, issued = {}, allowances = {},
  history = {}, hideAmounts = false, theme = 'system', notes = {}, closing = {}, selected = {}, invoiceUrl = '', plans = [], reports = {}, carryover = {}, yearPlans = {} }) {
  return { name, month, contracts, marks, extra, invoiceStart, issued, allowances, history, hideAmounts, theme, notes, closing, selected, invoiceUrl, plans, reports, carryover, yearPlans }
}

export const maxBytes = 50_000_000

export function backup(data, password, activity) {
  return encryptRecord({ version: 2, accountId: data.accountId, ...portable(data), activity }, password)
}

export async function encryptRecord(record, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(password, salt)
  const text = new TextEncoder().encode(JSON.stringify(record))
  if (text.length + 44 > maxBytes) throw new Error('The encrypted backup exceeds 50 MB.')
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text)
  return new Blob([salt, iv, encrypted], { type: 'application/octet-stream' })
}

const month = value => typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value)
const map = (obj, valid) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.entries(obj).every(([key, value]) => valid(key, value))
const integer = n => Number.isSafeInteger(n) && n >= 0
const date = d => typeof d === 'string' && month(d.slice(0, 7)) && /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d)
function validYearPlan(year, plan) {
  return /^20\d\d$/.test(year) && integer(plan?.pool) && plan.pool <= 366 && integer(plan.reserve) &&
    [3, 4, 5, 7, 9, 14].includes(plan.minimum) && (plan.region === '' || regions.includes(plan.region)) &&
    ['', 'any', '06', '07', '08', '09'].includes(plan.summer) &&
    plan.reserve <= plan.pool && Array.isArray(plan.dates) && (plan.dates.length || Object.keys(plan.off ?? {}).length) &&
    map(plan.off ?? {}, (d, kind) => date(d) && d.startsWith(year) && !plan.dates.includes(d) &&
      (kind === 'free' || (typeof kind === 'string' && isSaturdayOff(kind)))) &&
    validMarks(Object.fromEntries(Object.entries(plan.off ?? {}).filter(([, kind]) => kind !== 'free'))) &&
    plan.dates.every((d, i) => date(d) && d.startsWith(year) && (!i || d > plan.dates[i - 1]))
}
function validMarks(marks) {
  const assigned = new Set()
  return map(marks, (d, kind) => {
    if (!date(d) || typeof kind !== 'string') return false
    if (!isSaturdayOff(kind)) return Object.hasOwn(labels, kind) && kind !== 'auto'
    const holiday = kind.slice(4)
    if (assigned.has(kind) || !date(holiday)) return false
    assigned.add(kind)
    const month = holiday.slice(0, 7)
    return d >= `${month}-01` && d < shift(`${month}-01`, 0, 2) &&
      calendar(month).some(day => day.date === holiday && day.weekday === 6 && day.holiday) &&
      calendar(d.slice(0, 7)).some(day => day.date === d && day.regular)
  })
}
const timestamp = t => integer(t) && t <= 8640000000000000
const strings = list => Array.isArray(list) && list.every(s => typeof s === 'string')
const hashes = (m, obj) => obj == null || map(obj, (d, value) => date(d) && d.startsWith(m) && typeof value === 'string')
const daily = (m, obj) => map(obj, (d, seconds) => date(d) && d.startsWith(m) && integer(seconds))
function validSubmission(m, saved) {
  return integer(saved.total) && integer(saved.required) && typeof saved.b2b === 'boolean' &&
    daily(m, saved.daily) && [saved.paid, saved.unpaid].every(list =>
      Array.isArray(list) && list.every(d => date(d) && d.startsWith(m)))
}
function validClosing(m, item) {
  return month(m) && item && ['confirmed', 'issuedAt', 'downloaded', 'sent', 'closed'].every(k => item[k] == null || timestamp(item[k])) &&
    hashes(m, item.confirmHashes) && (item.issueDate == null || date(item.issueDate)) &&
    (item.submitted == null || validSubmission(m, item.submitted)) &&
    (item.issuedNet == null || integer(item.issuedNet)) && hashes(m, item.baseline) && hashes(m, item.downloadHashes) &&
    (item.reviewed == null || strings(item.reviewed)) &&
    ['billing', 'confirmBilling', 'downloadBilling'].every(k => item[k] == null || typeof item[k] === 'string')
}

function validHistory(m, item) {
  return month(m) && item && integer(item.total) && timestamp(item.time) && hashes(m, item.hashes) &&
    (item.daily == null || daily(m, item.daily)) &&
    (item.projects == null || map(item.projects, (name, seconds) => /^[A-Za-z0-9_]+$/.test(name) && integer(seconds))) &&
    (item.flags == null || (Array.isArray(item.flags) && item.flags.every(f => typeof f?.id === 'string')))
}

export async function decryptRecord(file, password) {
  if (file.size < 45 || file.size > maxBytes) throw new Error('Choose a Worklog backup file up to 50 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  try {
    const key = await derive(password, bytes.slice(0, 16))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(16, 28) }, key, bytes.slice(28))
    return JSON.parse(new TextDecoder().decode(plain))
  } catch {
    throw new Error('Cannot open this backup. Check the file and backup password.')
  }
}

export async function restore(file, password, accountId, metadata) {
  const data = await decryptRecord(file, password)
  if (![1, 2].includes(data?.version)) throw new Error('Unsupported backup version.')
  if (data.accountId !== accountId) throw new Error('This backup belongs to another Jira account.')
  if (!(typeof data.name === 'string' && data.name.trim() && data.name.length <= 120 &&
    month(data.month) && month(data.invoiceStart) && typeof data.hideAmounts === 'boolean' &&
    (data.invoiceUrl === undefined || data.invoiceUrl === '' || invoiceLink(data.invoiceUrl)) &&
    (data.theme === undefined || ['system', 'light', 'dark'].includes(data.theme)) &&
    data.contracts?.initial && map(data.contracts, (key, c) => (month(key) || key === 'initial') &&
      (c?.type === 'UoP' || (c?.type === 'B2B' && integer(c.base) && c.base > 0 && c.base < 1e11))) &&
    validMarks(data.marks) &&
    Array.isArray(data.extra) && data.extra.every(k => typeof k === 'string' && /^[A-Z][A-Z0-9_]*-\d+$/.test(k)) &&
    map(data.issued, (m, flag) => month(m) && typeof flag === 'boolean') &&
    map(data.allowances, (y, n) => /^20\d\d$/.test(y) && integer(n) && n <= 366) &&
    map(data.carryover ?? {}, (y, c) => /^20\d\d$/.test(y) && date(c?.deadline) && c.deadline.startsWith(y) && integer(c.days) && c.days <= 366) &&
    map(data.yearPlans ?? {}, validYearPlan) &&
    (data.plans === undefined || (Array.isArray(data.plans) && data.plans.every(p =>
      date(p?.first) && date(p.last) && p.first <= p.last && p.last < shift(p.first, 0, 24)))) &&
    map(data.notes ?? {}, (d, note) => date(d) && typeof note === 'string' && note.length <= 1000) &&
    map(data.selected ?? {}, (m, d) => month(m) && date(d) && d.startsWith(m)) &&
    (data.version === 1 || map(data.reports, (m, f) => month(m) && timestamp(f?.time) && typeof f.text === 'string')) &&
    map(data.closing ?? {}, validClosing) && map(data.history, validHistory))) {
    throw new Error('Invalid profile in this backup.')
  }
  const saved = portable(data)
  if (metadata && typeof data.activity?.device === 'string' && strings(data.activity.changes)) {
    metadata.device = data.activity.device.slice(0, 60)
    metadata.changes = data.activity.changes.slice(0, 8).map(change => change.slice(0, 100))
  }
  if (data.version === 1) delete saved.reports
  return saved
}
