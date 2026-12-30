const bytes = new TextEncoder()
const random = size => crypto.getRandomValues(new Uint8Array(size))
const store = 'profiles'
const sessionId = 'session'
const dbName = `co3-worklog:${new URL('.', location.href).pathname}`
export const locks = window.BroadcastChannel ? new BroadcastChannel(dbName) : null
let db

export async function profiles(restore = false) {
  if (!window.isSecureContext || !crypto.subtle) throw new Error('Open Worklog over HTTPS or localhost.')
  db ??= await new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(store, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(new Error('Allow site storage in this browser to use Worklog.'))
  })
  const rows = await new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).getAll()
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  const records = rows.filter(row => row.id !== sessionId).sort((a, b) => b.updated - a.updated)
  const saved = rows.find(row => row.id === sessionId)
  const record = records.find(row => row.id === saved?.profile)
  if (restore && record) {
    try {
      const session = await decrypt(record, saved.key)
      if (!session.data.lockMinutes || Date.now() - saved.active < session.data.lockMinutes * 60000) return { records, session }
      await remember(null)
    }
    catch { await remember(null) }
  }
  return { records, session: null }
}

// Keep one non-extractable CryptoKey only when this browser is explicitly trusted.
export function remember(vault) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    const table = tx.objectStore(store)
    if (vault) table.put({ id: sessionId, profile: vault.id, key: vault.key, active: Date.now() })
    else table.delete(sessionId)
    tx.oncomplete = resolve
    tx.onabort = () => reject(new Error('Could not update the saved session. Check browser storage.'))
  })
}

export async function derive(password, salt, wrappable = false) {
  const material = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material, { name: 'AES-GCM', length: 256 }, wrappable, ['encrypt', 'decrypt'])
}

export async function createVault(accountId, password, number) {
  const id = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.encode(accountId)))).join('-')
  const salt = random(16)
  return { id, number, salt, revision: 0, key: await derive(password, salt) }
}

export async function unlock(record, password) {
  return decrypt(record, await derive(password, record.salt))
}

async function decrypt({ iv, ciphertext, ...record }, key, opening = true) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
    .catch(() => { throw new Error('Cannot unlock this profile. Check the password and selected profile.') })
  const data = JSON.parse(new TextDecoder().decode(plain))
  if (opening && !navigator.onLine && data.snapshot && !data.cache?.some(item => item.month === data.month)) data.month = data.snapshot.month
  return { vault: { ...record, key }, data }
}

export async function latest(vault) {
  const record = await new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).get(vault.id)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  if (!record || record.revision <= vault.revision) return
  const { data } = await decrypt(record, vault.key, false)
  vault.passkey = record.passkey
  vault.revision = record.revision
  return data
}

// Compare revisions in the same transaction so a stale tab cannot overwrite edits.
export function change(record, replacement, revoke = false) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    const table = tx.objectStore(store)
    const req = table.get(record.id)
    req.onsuccess = () => {
      if ((req.result?.revision ?? 0) !== record.revision) {
        reject(new Error(record.revision ? 'Profile changed in another tab. Reload before editing.' : 'Account already saved. Unlock its existing profile.'))
        tx.abort()
        return
      }
      if (replacement) table.put(replacement)
      else table.delete(record.id)
      if (!replacement || revoke) {
        const session = table.get(sessionId)
        session.onsuccess = () => {
          if (session.result?.profile === record.id) table.delete(sessionId)
        }
      }
    }
    tx.oncomplete = resolve
    tx.onabort = () => reject(new Error('Could not save your changes. Check browser storage.'))
  })
}

export async function save(vault, data, revoke = false, passkey = vault.passkey) {
  const { id, number, salt, key } = vault
  const iv = random(12)
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes.encode(JSON.stringify(data)))
  const revision = vault.revision + 1
  await change(vault, { id, number, salt, iv, ciphertext, revision, updated: Date.now(), passkey: revoke ? undefined : passkey }, revoke)
  vault.revision = revision
  locks?.postMessage(revoke ? id : { id, revision })
}

// Only a verified platform credential with PRF output can unwrap the local profile key.
async function wrappingKey({ credential, input }, created) {
  const response = created?.getClientExtensionResults().prf?.results ? created :
    await navigator.credentials.get({ publicKey: {
      challenge: random(32), userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: credential, transports: ['internal'] }],
      extensions: { prf: { eval: { first: input } } }
    } })
  const secret = response?.getClientExtensionResults().prf?.results?.first
  if (!secret) throw new Error('This passkey does not support local unlock (WebAuthn PRF). Use your password.')
  return crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['wrapKey', 'unwrapKey'])
}

export async function enrollPasskey(vault, password) {
  const record = (await profiles()).records.find(r => r.id === vault.id)
  const key = await derive(password, vault.salt, true)
  await decrypt(record, key, false)
  const input = random(32)
  const created = await navigator.credentials.create({ publicKey: {
    challenge: random(32), rp: { name: 'CO3 Worklog' },
    user: { id: random(32), name: `Worklog profile ${vault.number}`, displayName: `Worklog profile ${vault.number}` },
    pubKeyCredParams: [-7, -257].map(alg => ({ type: 'public-key', alg })),
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    extensions: { prf: { eval: { first: input } } }
  } })
  if (!created?.getClientExtensionResults().prf?.enabled) throw new Error('Local passkey unlock is not supported on this device.')
  const passkey = { input, credential: created.rawId, iv: random(12) }
  const wrapping = await wrappingKey(passkey, created)
  passkey.wrapped = await crypto.subtle.wrapKey('raw', key, wrapping, { name: 'AES-GCM', iv: passkey.iv, additionalData: bytes.encode(vault.id) })
  return passkey
}

export async function unlockPasskey(record) {
  const { passkey } = record
  const key = await crypto.subtle.unwrapKey('raw', passkey.wrapped, await wrappingKey(passkey),
    { name: 'AES-GCM', iv: passkey.iv, additionalData: bytes.encode(record.id) },
    'AES-GCM', false, ['encrypt', 'decrypt'])
  return decrypt(record, key)
}

export async function changePassword(vault, current, password) {
  const { records } = await profiles()
  const record = records.find(r => r.id === vault.id)
  if (!record || record.revision !== vault.revision) throw new Error('Profile changed. Reload and try again.')
  const { data } = await unlock(record, current)
  const replacement = await createVault(data.accountId, password, vault.number)
  replacement.revision = record.revision
  await save(replacement, data, true)
}

export function touchSession(vault) {
  const table = db.transaction(store, 'readwrite').objectStore(store)
  const req = table.get(sessionId)
  req.onsuccess = () => {
    if (req.result?.profile === vault.id) table.put({ ...req.result, active: Date.now() })
  }
}
