import { derive } from './vault.js'
import { labels, shift } from './month.js'
import { invoiceLink } from './insights.js'

// Only portable preferences and monthly totals. Credentials and browser permissions stay local.
function portable({ name, month, contracts, marks, extra, invoiceStart, issued = {}, allowances = {},
  history = {}, hideAmounts = false, theme = 'system', notes = {}, closing = {}, selected = {}, invoiceUrl = '', plans = [] }) {
  return { name, month, contracts, marks, extra, invoiceStart, issued, allowances, history, hideAmounts, theme, notes, closing, selected, invoiceUrl, plans }
}

export async function backup(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(password, salt)
  const text = JSON.stringify({ version: 1, accountId: data.accountId, ...portable(data) })
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))
  return new Blob([salt, iv, encrypted], { type: 'application/octet-stream' })
}

const month = value => typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value)
const map = (obj, valid) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.entries(obj).every(([key, value]) => valid(key, value))
const integer = n => Number.isSafeInteger(n) && n >= 0
const date = d => typeof d === 'string' && month(d.slice(0, 7)) && /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d)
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

export async function restore(file, password, accountId) {
  if (file.size < 45 || file.size > 5000000) throw new Error('Choose a Worklog backup file.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let data
  try {
    const key = await derive(password, bytes.slice(0, 16))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(16, 28) }, key, bytes.slice(28))
    data = JSON.parse(new TextDecoder().decode(plain))
  } catch {
    throw new Error('Cannot open this backup. Check the file and backup password.')
  }
  if (data?.version !== 1) throw new Error('Unsupported backup version.')
  if (data.accountId !== accountId) throw new Error('This backup belongs to another Jira account.')
  if (!(typeof data.name === 'string' && data.name.trim() && data.name.length <= 120 &&
    month(data.month) && month(data.invoiceStart) && typeof data.hideAmounts === 'boolean' &&
    (data.invoiceUrl === undefined || data.invoiceUrl === '' || invoiceLink(data.invoiceUrl)) &&
    (data.theme === undefined || ['system', 'light', 'dark'].includes(data.theme)) &&
    data.contracts?.initial && map(data.contracts, (key, c) => (month(key) || key === 'initial') &&
      (c?.type === 'UoP' || (c?.type === 'B2B' && integer(c.base) && c.base > 0 && c.base < 1e11))) &&
    map(data.marks, (d, kind) => date(d) &&
      typeof kind === 'string' && Object.hasOwn(labels, kind) && kind !== 'auto') &&
    Array.isArray(data.extra) && data.extra.every(k => typeof k === 'string' && /^[A-Z][A-Z0-9_]*-\d+$/.test(k)) &&
    map(data.issued, (m, flag) => month(m) && typeof flag === 'boolean') &&
    map(data.allowances, (y, n) => /^20\d\d$/.test(y) && integer(n) && n <= 366) &&
    (data.plans === undefined || (Array.isArray(data.plans) && data.plans.every(p =>
      date(p?.first) && date(p.last) && p.first <= p.last && p.last < shift(p.first, 0, 24)))) &&
    map(data.notes ?? {}, (d, note) => date(d) && typeof note === 'string' && note.length <= 1000) &&
    map(data.selected ?? {}, (m, d) => month(m) && date(d) && d.startsWith(m)) &&
    map(data.closing ?? {}, validClosing) && map(data.history, validHistory))) {
    throw new Error('Invalid profile in this backup.')
  }
  return portable(data)
}
