import { backup, decryptRecord, encryptRecord, maxBytes, portable, restore } from './backup.js'
import { isSaturdayOff, shift } from './month.js'

export const versionLimit = 5

async function digest(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

// Browsing a different date or refreshing identical Jira totals is not a profile edit.
export function profileState(data) {
  const { month, selected, hideAmounts, history, ...settings } = portable(data)
  // An upgrade alone must not change the stored sync fingerprint.
  if (!Object.keys(settings.yearPlans).length) delete settings.yearPlans
  return JSON.stringify(settings)
}

export function totalsState(history = {}) {
  return JSON.stringify(Object.keys(history).sort().map(m => {
    const { time, ...values } = history[m]
    return [m, values]
  }))
}

// Treat each date, contract, saved break and closing month as an independent edit.
// Keep the invoice, closing record and original file together.
function fields(data) {
  const { month, selected, hideAmounts, history, plans, issued, closing, reports, ...values } = portable(data)
  const result = new Map()
  for (const [field, value] of Object.entries(values)) {
    if (['marks', 'notes', 'contracts', 'allowances', 'carryover', 'yearPlans'].includes(field)) {
      for (const [key, item] of Object.entries(value)) result.set(`${field}/${key}`, item)
    } else result.set(field, value)
  }
  for (const plan of plans) result.set(`plans/${plan.first}:${plan.last}`, plan)
  for (const m of Object.keys({ ...issued, ...closing, ...reports })) {
    result.set(`billing/${m}`, { issued: issued[m], closing: closing[m], reports: reports[m] })
  }
  return result
}

const settings = { name: 'Name', theme: 'Theme', extra: 'Jira issue keys', invoiceUrl: 'Invoicing app',
  invoiceStart: 'Invoice tracking', contracts: 'Contract and rate', allowances: 'Leave limit',
  carryover: 'Carried leave', yearPlans: 'Year plan', notes: 'Note', marks: 'Calendar' }

export function changedSettings(data, saved) {
  const before = fields(data), after = fields(saved)
  return [...new Set([...before.keys(), ...after.keys()])].flatMap(key => {
    const [field, date] = key.split('/')
    if (!settings[field] || JSON.stringify(before.get(key)) === JSON.stringify(after.get(key))) return []
    return [{ key, label: [settings[field], date].filter(Boolean).join(' · '), value: after.get(key) }]
  })
}

export function restoreSetting(data, saved, key) {
  const item = changedSettings(data, saved).find(d => d.key === key)
  if (!item) throw new Error('Review this version again.')
  const [field, id] = key.split('/')
  const result = portable(data)
  if (!id) result[field] = item.value
  else {
    const next = { ...result[field] }
    if (item.value === undefined) delete next[id]
    else next[id] = item.value
    if (field === 'marks' && isSaturdayOff(item.value) && Object.values(next).filter(v => v === item.value).length > 1)
      throw new Error('That Saturday is already assigned. Remove the other date first.')
    result[field] = next
  }
  if (field === 'extra') result.history = {}
  return result
}

async function baseline(data) {
  return Object.fromEntries(await Promise.all([...fields(data)].map(async ([key, value]) =>
    [key, await digest(JSON.stringify(value))])))
}

async function merge(base, local, remote, conflicts, preferRemote = false) {
  const result = structuredClone(portable(local))
  const [ours, theirs] = await Promise.all([baseline(local), baseline(remote)])
  const incoming = fields(remote)
  for (const key of Object.keys({ ...base, ...ours, ...theirs })) {
    if (ours[key] === theirs[key] || theirs[key] === base[key]) continue
    if (ours[key] !== base[key]) {
      if (!conflicts) return null
      conflicts.push(key.replace('/', ': '))
      if (!preferRemote) continue
    }
    const [field, id] = key.split('/')
    const value = incoming.get(key)
    if (!id) result[field] = value
    else if (field === 'plans') {
      result.plans = result.plans.filter(p => `${p.first}:${p.last}` !== id)
      if (value) result.plans.push(value)
    } else {
      for (const name of field === 'billing' ? ['issued', 'closing', 'reports'] : [field]) {
        const item = field === 'billing' ? value?.[name] : value
        if (item === undefined) delete result[name][id]
        else result[name][id] = item
      }
    }
  }
  // Two devices can assign the same Saturday to different dates independently.
  const booked = new Map()
  for (const [date, kind] of Object.entries(result.marks)) {
    if (!isSaturdayOff(kind)) continue
    if (booked.has(kind)) {
      if (!conflicts) return null
      conflicts.push(`Saturday holiday: ${kind.slice(4)}`)
      const preferred = preferRemote ? remote : local
      for (const d of [booked.get(kind), date]) {
        if (preferred.marks[d]) result.marks[d] = preferred.marks[d]
        else delete result.marks[d]
      }
    }
    booked.set(kind, date)
  }
  if (result.extra.join() === remote.extra.join()) {
    result.history = { ...remote.history }
    if (local.extra.join() === remote.extra.join()) {
      for (const [m, row] of Object.entries(local.history ?? {})) {
        if (!result.history[m] || row.time > result.history[m].time) result.history[m] = row
      }
    }
  }
  return result
}

export function differences(data, saved) {
  const local = portable(data)
  const labels = { name: 'Name', contracts: 'Contracts and rates', extra: 'Jira issue keys', invoiceStart: 'Invoice tracking',
    invoiceUrl: 'Invoicing app', theme: 'Theme', plans: 'Saved breaks' }
  const result = []
  for (const [key, label] of Object.entries(labels)) {
    if (JSON.stringify(local[key]) !== JSON.stringify(saved[key])) result.push(label)
  }
  for (const [key, label] of Object.entries({ marks: 'Calendar', notes: 'Notes', allowances: 'Allowances',
    carryover: 'Carried leave', yearPlans: 'Year plans', issued: 'Invoices', closing: 'Month closing', reports: 'Archived reports' })) {
    const keys = Object.keys({ ...local[key], ...saved[key] }).filter(k =>
      JSON.stringify(local[key][k]) !== JSON.stringify(saved[key]?.[k]))
    if (keys.length) result.push(`${label}: ${keys.slice(0, 4).join(', ')}${keys.length > 4 ? ` +${keys.length - 4}` : ''}`)
  }
  if (totalsState(local.history) !== totalsState(saved.history)) result.push('Jira totals')
  return result
}

// Each immutable file names its parents. Two simultaneous writers leave two tips,
// never a shared "latest" file that the slower device could silently overwrite.
export function versionList(rows, folder) {
  const versions = []
  for (const { path, size } of rows) {
    if (!path.startsWith(folder)) continue
    const match = /^([1-9]\d{0,9})-(\d{13})-([a-f0-9]{24})((?:_[a-f0-9]{24})*)\.backup$/.exec(path.slice(folder.length))
    if (!match) continue
    const [, sequence, time, id, parents] = match
    versions.push({ path, size, sequence: Number(sequence), time: Number(time), id, parents: parents.split('_').slice(1) })
  }
  versions.sort((a, b) => b.sequence - a.sequence || b.time - a.time || a.id.localeCompare(b.id))
  const previous = new Set(versions.flatMap(v => v.parents))
  const heads = versions.filter(v => !previous.has(v.id))
  if (versions.length && !heads.length) throw new Error('Invalid Share version history.')
  return { versions, heads, revision: heads.map(v => v.id).sort().join('_') }
}

export function expiredVersions({ versions, heads }) {
  // Keep unresolved branches. Delete oldest first so an interruption cannot revive a parent.
  return heads.length === 1 ? versions.slice(versionLimit).reverse() : []
}

const hour = 3600000
function deviceName(id) {
  const ua = navigator.userAgent
  const platform = /iPhone|iPad|Android|Windows|Macintosh|Linux/.exec(ua)?.[0] ?? 'Browser'
  return `${platform} · ${id.slice(0, 4).toUpperCase()}`
}

function activityFor(config, share, choice) {
  const device = deviceName(share.deviceId)
  if (choice) return { device, changes: [choice.restored ? `Restored ${choice.restored}` : 'Version restored or conflict resolved'] }
  if (!config.base) return { device, changes: ['Initial backup'] }
  const labels = { marks: 'Calendar', yearPlans: 'Year plan', contracts: 'Contract', notes: 'Note', allowances: 'Leave limit',
    carryover: 'Carried leave', billing: 'Billing', extra: 'Jira issues', invoiceUrl: 'Invoicing app', invoiceStart: 'Invoice tracking' }
  const changes = []
  for (const key of Object.keys({ ...config.base, ...share.base })) {
    if (config.base[key] === share.base[key]) continue
    const [field, date] = key.split('/')
    changes.push([labels[field] ?? field, date].filter(Boolean).join(' · '))
  }
  if (config.totals !== share.totals) changes.push('Jira totals')
  if (changes.length > 8) changes.splice(7, Infinity, `+${changes.length - 7} more`)
  return { device, changes: changes.length ? changes : ['Merged changes'] }
}

async function storage(config, accountId, signal) {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(config.project) || !config.apiKey) throw new Error('Enter a Share project ID and API key.')
  const url = `https://share.co3.io/api/v1/projects/${config.project}/files`
  const folder = `worklog-backups/${(await digest(accountId)).slice(0, 32)}/`
  async function request(path = '', method = 'GET', body) {
    const response = await fetch(url + (path && `/${path}`), {
      method, body, headers: { 'X-Api-Key': config.apiKey }, cache: 'no-store', credentials: 'omit',
      redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(30000)])
    })
    if ([401, 403].includes(response.status)) throw new Error('Share denied access. Check the project ID and API key.')
    if (!response.ok) throw new Error(`Share returned HTTP ${response.status}. Check the project and try again.`)
    return response
  }
  async function rows() {
    const files = await (await request()).json()
    const path = `${folder}${config.deviceId}.revoked`
    if (config.deviceId && files.some(f => f.path === path)) {
      const notice = await decryptRecord(await (await request(path)).blob(), config.password)
      if (notice.accountId !== accountId || notice.disconnect !== config.deviceId) throw new Error('Invalid device request.')
      throw new DeviceRevoked('This device was disconnected remotely.')
    }
    return files
  }
  async function list() {
    const files = await rows()
    return { ...versionList(files, folder), devices: files.filter(f => f.path.startsWith(folder) &&
      /^[a-f0-9]{32}\.(device|revoked)$/.test(f.path.slice(folder.length))) }
  }
  async function put(name, file) {
    const form = new FormData()
    form.append('file', file, name)
    const result = await (await request(folder + name, 'PUT', form)).json()
    if (result.path !== folder + name || result.size !== file.size) throw new Error('Share could not verify the upload.')
  }
  async function read(version) {
    if (version.size > maxBytes) throw new Error('This backup exceeds 50 MB.')
    const blob = await (await request(version.path)).blob()
    if (blob.size !== version.size) throw new Error('Incomplete backup download. Try again.')
    const metadata = { checked: Date.now() }
    const saved = await restore(blob, config.password, accountId, metadata)
    version.metadata = metadata
    return saved
  }
  async function upload(data, index, activity) {
    const file = await backup(data, config.password, activity)
    const id = crypto.randomUUID().replaceAll('-', '').slice(0, 24)
    const sequence = (index.versions[0]?.sequence ?? 0) + 1
    const name = `${sequence}-${Date.now()}-${id}${index.revision ? '_' + index.revision : ''}.backup`
    const path = folder + name
    await put(name, file)
    const next = await list()
    const version = next.versions.find(v => v.id === id && v.size === file.size)
    if (!version) throw new Error('Backup missing from Share. Sync again.')
    const verified = await read(version)
    if (JSON.stringify(verified) !== JSON.stringify(portable(data))) throw new Error('Backup verification failed. Check Share.')
    let warning = ''
    for (const old of expiredVersions(next)) {
      try {
        await request(old.path, 'DELETE')
        next.versions.splice(next.versions.indexOf(old), 1)
      } catch {
        warning = 'Backup saved. Older versions could not be removed.'
        break
      }
    }
    return { next, id, sequence, warning }
  }
  return { list, read, upload, request, folder, put, rows }
}

export class DeviceRevoked extends Error {}

export function deviceWarning(record, today) {
  if (record.revoked) return ''
  const { expires, issue } = record
  const expiry = /^20\d\d-\d\d-\d\d$/.test(expires) && expires <= shift(today, 14)
    ? `Jira token ${expires < today ? 'expired' : 'expires'} ${expires}` : ''
  return [typeof issue === 'string' && issue, expiry].filter(Boolean).join(' · ')
}

export async function revokeDevice(share, accountId, id, signal) {
  if (id === share.deviceId || !/^[a-f0-9]{32}$/.test(id)) throw new Error('Choose a different device.')
  const store = await storage(share, accountId, signal)
  const rows = await store.rows()
  if (!rows.some(r => r.path === `${store.folder}${id}.device`)) throw new Error('Device no longer registered.')
  await store.put(`${id}.revoked`, await encryptRecord({ accountId, disconnect: id }, share.password))
}

export async function checkAccess(share, accountId, signal) {
  await (await storage(share, accountId, signal)).rows()
}

// Only a random component of the transfer key goes to Share. No profile or token.
export async function issueTicket(share, accountId, secret, expires) {
  const store = await storage(share, accountId, AbortSignal.timeout(20000))
  const id = `${expires}-${crypto.randomUUID().replaceAll('-', '')}`
  await store.rows()
  await store.put(`${id}.ticket`, new Blob([secret]))
  return { project: share.project, apiKey: share.apiKey, accountId, id }
}

export async function claimTicket(ticket) {
  const { id, accountId } = ticket
  const message = 'Setup code expired, already used or scanned twice. Create a new code.'
  if (!/^\d{13}-[a-f0-9]{32}$/.test(id) || Number(id.slice(0, 13)) <= Date.now()) throw new Error(message)
  const store = await storage(ticket, accountId, AbortSignal.timeout(30000))
  const path = `${store.folder}${id}.ticket`
  const claim = `${id}-${crypto.randomUUID().replaceAll('-', '')}.claim`
  const valid = files => files.some(f => f.path === path && f.size === 32)
  if (!valid(await store.rows())) throw new Error(message)
  // Share DELETE is idempotent. Publish a unique claim before checking a single
  // directory snapshot for both the live ticket and competing scanners.
  await store.put(claim, new Blob(['1']))
  const files = await store.rows()
  const claims = files.filter(f => f.path.startsWith(`${store.folder}${id}-`) && f.path.endsWith('.claim'))
  if (!valid(files) || claims.length !== 1 || claims[0].path !== store.folder + claim) throw new Error(message)
  const key = await (await store.request(path)).arrayBuffer()
  await store.request(path, 'DELETE')
  if (key.byteLength !== 32 || Date.now() >= Number(id.slice(0, 13))) throw new Error(message)
  await store.request(store.folder + claim, 'DELETE').catch(() => {})
  return key
}

// Presence is separate from immutable profile versions: a second reader does not
// create a version, invalidate a merge base or count against backup retention.
export async function registerDevice(share, accountId, signal, status = {}) {
  const { put } = await storage(share, accountId, signal)
  const id = share.deviceId
  const file = await encryptRecord({ accountId, id, name: deviceName(id), time: Date.now(),
    expires: status.expires, issue: status.issue }, share.password)
  await put(`${id}.device`, file)
}

export async function listDevices(share, accountId, signal, files) {
  const { request, folder, rows } = await storage(share, accountId, signal)
  const devices = []
  files ??= await rows()
  for (const { path, size } of files) {
    if (!path.startsWith(folder) || !/^[a-f0-9]{32}\.device$/.test(path.slice(folder.length)) || size > 4096) continue
    const record = await decryptRecord(await (await request(path)).blob(), share.password)
    if (record.accountId === accountId && path === `${folder}${record.id}.device` && typeof record.name === 'string'
      && Number.isSafeInteger(record.time)) devices.push({ ...record, revoked: files.some(f => f.path === `${folder}${record.id}.revoked`) })
  }
  return devices.sort((a,b) => b.time - a.time)
}

export async function forgetDevice(share, accountId, signal) {
  if (!share.deviceId) return
  const { request, folder } = await storage(share, accountId, signal)
  await request(`${folder}${share.deviceId}.device`, 'DELETE')
}

export async function versionPreview(data, id, signal) {
  const store = await storage(data.share, data.accountId, signal)
  const index = await store.list()
  const version = index.versions.find(v => v.id === id)
  if (!version) throw new Error('Version no longer available. Sync again.')
  return { ...index, version, saved: await store.read(version) }
}

// Pairing a device must never upload a blank profile or pick a side of a conflict.
export async function connectDevice(config, accountId) {
  const store = await storage(config, accountId, new AbortController().signal)
  const { heads } = await store.list()
  if (heads.length !== 1) throw new Error('Sync Share on the original device and resolve any conflicts first.')
  const [head] = heads
  const saved = await store.read(head)
  return { ...saved, share: { ...config, head: head.id, sequence: head.sequence, lastBackup: head.time,
    lastSync: Date.now(), base: await baseline(saved), hash: await digest(profileState(saved)),
    totals: await digest(totalsState(saved.history)) } }
}

export async function deviceConfig(data) {
  if (!data.share) return null
  const { project, apiKey, password, hash } = data.share
  if (await digest(profileState(data)) !== hash) throw new Error('Sync your changes to Share first.')
  return { project, apiKey, password }
}

export async function syncShare(data, config, signal, choice) {
  const store = await storage(config, data.accountId, signal)
  let index = await store.list()
  if (choice?.setting) {
    if (index.heads.length !== 1 || index.revision !== config.head) throw new Error('Sync first before restoring a single setting.')
    choice = { revision: choice.revision, saved: restoreSetting(data, choice.saved, choice.setting), restored: choice.setting }
  }
  const latest = index.heads[0]
  if (choice && choice.revision !== index.revision) throw new Error('Share changed. Sync again before choosing a version.')
  if (config.head && !latest) throw new Error('No backups found in the linked project. Check Share before reconnecting.')
  const hash = await digest(profileState(data))
  const remoteChanged = latest && config.head !== index.revision
  let remote = remoteChanged && !choice ? await store.read(latest) : null
  let remoteHash = remote && await digest(profileState(remote))
  const editedHere = hash !== config.hash
  const conflict = () => ({ ...index, conflict: true, version: latest, saved: remote })
  if (remote && !config.head) return conflict()
  let merged
  if (remote && index.heads.length > 1) {
    const [first, second] = index.heads
    const parent = index.versions.find(v => first.parents.includes(v.id) && second.parents.includes(v.id))
    if (index.heads.length !== 2 || !parent) return conflict()
    const other = await store.read(second)
    const combined = await merge(await baseline(await store.read(parent)), remote, other)
    if (!combined) return conflict()
    remote = combined
    remoteHash = await digest(profileState(remote))
  } else if (remote && latest.sequence <= config.sequence) return conflict()
  if (remote && editedHere && remoteHash !== config.hash && hash !== remoteHash) {
    let base = config.base
    if (!base) {
      const previous = index.versions.find(v => v.id === config.head)
      if (!previous) return conflict()
      base = await baseline(await store.read(previous))
    }
    const overlaps = []
    merged = await merge(base, data, remote, overlaps)
    if (overlaps.length) return { ...conflict(), overlaps, localChoice: merged,
      remoteChoice: await merge(base, data, remote, [], true) }
  }
  const incoming = choice ? choice.saved : merged ?? (editedHere ? null : remote)
  const patch = {}
  if (incoming && (choice || remoteHash !== hash)) {
    const { month, selected, hideAmounts, ...shared } = incoming
    Object.assign(patch, shared, { undo: null, edits: [] })
    // An explicit restore must re-fetch Jira before exports can use the restored fingerprints.
    if (data.extra.join() !== shared.extra.join()) Object.assign(patch, { snapshot: null, cache: [] })
    else if (!choice) delete patch.extra
  }
  if (remote && data.extra.join() === remote.extra.join()) {
    patch.history = { ...remote.history }
    for (const [m, row] of Object.entries(data.history ?? {})) {
      if (!patch.history[m] || row.time > patch.history[m].time) patch.history[m] = row
    }
  }
  const updated = { ...data, ...patch }
  const totals = await digest(totalsState(updated.history))
  const share = { ...config, hash: incoming ? await digest(profileState(updated)) : hash, totals }
  share.deviceId ??= crypto.randomUUID().replaceAll('-', '')
  if (!share.base || share.hash !== config.hash) share.base = await baseline(updated)
  const baseTotals = remote ? await digest(totalsState(remote.history)) : config.totals
  const write = choice ? choice.version?.id !== index.revision
    : !latest || index.heads.length > 1 || share.hash !== (remoteHash || config.hash) || totals !== baseTotals
  // Verify retained files even when a profile is only read. Never prune on a failed check.
  const checks = {}
  for (const v of index.versions.slice(0, versionLimit)) {
    const cached = config.checks?.[v.id]
    if (!v.metadata && (!cached || Date.now() - cached.checked >= 24 * hour || cached.size !== v.size)) {
      try { await store.read(v) }
      catch (error) { throw new Error(`Could not verify backup ${v.sequence}. ${error.message}`) }
    }
    checks[v.id] = v.metadata ? { ...v.metadata, size: v.size } : cached
  }
  let warning
  if (write) {
    const result = await store.upload(updated, index, activityFor(config, share, choice))
    index = result.next
    warning = result.warning
    share.head = result.id
    share.sequence = result.sequence
  } else {
    share.head = latest.id
    share.sequence = latest.sequence
  }
  share.lastSync = Date.now()
  if (!config.cleanup || share.lastSync - config.cleanup >= hour) {
    for (const file of await store.rows()) {
      if (file.path.startsWith(store.folder) && /^\d{13}-[a-f0-9]{32}(\.ticket|-[a-f0-9]{32}\.claim)$/.test(file.path.slice(store.folder.length))
          && Number(file.path.slice(store.folder.length, store.folder.length + 13)) < share.lastSync) {
        await store.request(file.path, 'DELETE').catch(() => {})
      }
    }
    share.cleanup = share.lastSync
  }
  share.lastBackup = index.versions.find(v => v.id === share.head).time
  share.checks = {}
  for (const v of index.versions) {
    if (v.metadata) checks[v.id] = { ...v.metadata, size: v.size }
    if (checks[v.id]) share.checks[v.id] = checks[v.id]
  }
  return { ...index, patch: { ...patch, share }, warning, conflict: index.heads.length > 1 }
}
