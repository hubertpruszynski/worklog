import { createVault, derive, save } from './vault.js'
import { connectDevice, deviceConfig } from './share.js'
import { portable } from './backup.js'

const prefix = '#worklog-device='
const encoder = new TextEncoder()
const additionalData = encoder.encode('Worklog device setup v1')
const local = ['accountId', 'address', 'token', 'expires', 'writeWorklogs', 'month', 'selected', 'hideAmounts',
  'lockMinutes', 'reminders', 'hoursReminders', 'personalReminders', 'backupReminder', 'display', 'city', 'region',
  'showSchool', 'schoolOverrides', 'personalDates']

export async function deviceLink(vault, data) {
  const share = await deviceConfig(data)
  const settings = Object.fromEntries(local.map(k => [k, data[k]]))
  const profile = share ? null : portable({ ...data, reports: {}, history: {}, closing: {} })
  let bytes = encoder.encode(JSON.stringify({ settings, profile, share }))
  if (bytes.length > 24000) throw new Error('This profile is too large for a link. Sync to Share first.')
  if (bytes.length > 900 && typeof CompressionStream === 'function') {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, vault.key, bytes)
  const code = btoa(String.fromCharCode(...vault.salt, ...iv, ...new Uint8Array(encrypted)))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  return `${location.origin}${location.pathname}?setup=1${prefix}${code}`
}

// A Share sign-in can preserve the return path but lose the URL fragment.
// Only the setup flag may travel through the server.
export function takeDeviceLink() {
  const url = new URL(location.href)
  if (!url.hash.startsWith(prefix) && url.searchParams.get('setup') !== '1') return
  const code = url.hash.startsWith(prefix) ? url.hash.slice(prefix.length) : ''
  url.searchParams.delete('setup')
  history.replaceState(null, '', url.pathname + url.search)
  return code
}

export function setupCode(text) {
  let url
  try { url = new URL(text.trim()) } catch { return }
  const root = new URL('.', location.href)
  if (url.origin !== root.origin || ![root.pathname, `${root.pathname}index.html`].includes(url.pathname) ||
      !url.hash.startsWith(prefix)) return
  const code = url.hash.slice(prefix.length)
  if (/^[A-Za-z0-9_-]{60,33000}$/.test(code)) return code
}

export async function importDevice(code, password, records) {
  let payload
  try {
    if (code.length > 33000) throw new Error()
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
    const key = await derive(password, bytes.slice(0, 16))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(16, 28), additionalData }, key, bytes.slice(28))
    if (new Uint8Array(plain)[0] === 31) {
      const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))
      const reader = stream.getReader()
      const decoded = new Uint8Array(24000)
      let size = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        decoded.set(value, size)
        size += value.length
      }
      payload = JSON.parse(new TextDecoder().decode(decoded.subarray(0, size)))
    } else payload = JSON.parse(new TextDecoder().decode(plain))
  } catch {
    throw new Error('Cannot open this setup link. Check the local password and copy the complete link.')
  }
  const { settings, profile, share } = payload
  const vault = await createVault(settings.accountId, password, 1 + Math.max(0, ...records.map(r => r.number)))
  if (records.some(r => r.id === vault.id)) throw new Error('This account is already on this device. Choose its existing profile.')
  const saved = share ? await connectDevice(share, settings.accountId) : profile
  const data = { ...saved, ...settings, seenRelease: __RELEASE__, snapshot: null }
  await save(vault, data)
  return { data, vault }
}
