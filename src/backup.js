import { derive } from './vault.js'
import { labels } from './month.js'

// Only portable preferences and monthly totals. Credentials and browser permissions stay local.
function portable({ name, month, contracts, marks, extra, invoiceStart, issued = {}, allowances = {},
  history = {}, hideAmounts = false, theme = 'system' }) {
  return { name, month, contracts, marks, extra, invoiceStart, issued, allowances, history, hideAmounts, theme }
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
    (data.theme === undefined || ['system', 'light', 'dark'].includes(data.theme)) &&
    data.contracts?.initial && map(data.contracts, (key, c) => (month(key) || key === 'initial') &&
      (c?.type === 'UoP' || (c?.type === 'B2B' && integer(c.base) && c.base > 0 && c.base < 1e11))) &&
    map(data.marks, (date, kind) => month(date.slice(0, 7)) && /^20\d\d-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date) &&
      typeof kind === 'string' && Object.hasOwn(labels, kind) && kind !== 'auto') &&
    Array.isArray(data.extra) && data.extra.every(k => typeof k === 'string' && /^[A-Z][A-Z0-9_]*-\d+$/.test(k)) &&
    map(data.issued, (m, flag) => month(m) && typeof flag === 'boolean') &&
    map(data.allowances, (y, n) => /^20\d\d$/.test(y) && integer(n) && n <= 366) &&
    map(data.history, (m, item) => month(m) && integer(item?.total) && integer(item.time) && item.time <= 8640000000000000))) {
    throw new Error('Invalid profile in this backup.')
  }
  return portable(data)
}
