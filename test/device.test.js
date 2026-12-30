import assert from 'node:assert/strict'
import test from 'node:test'

globalThis.window = {}
globalThis.location = new URL('https://share.co3.io/worklog/index.html')
const { deviceLink, setupCode, takeDeviceLink } = await import('../src/device.js')

test('Share can drop the fragment at sign-in without sending setup back to the Jira form', async () => {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const link = await deviceLink({ key, salt: new Uint8Array(16) }, { token: 'example' })
  const code = setupCode(link)
  assert.ok(code)
  const url = new URL(link)
  assert.equal(url.search, '?setup=1')
  assert.ok(!link.includes('example'))
  globalThis.history = { replaceState: (_, __, to) => { globalThis.location = new URL(to, location) } }
  globalThis.location = new URL(url.pathname + url.search, url)
  assert.equal(takeDeviceLink(), '')
  assert.equal(takeDeviceLink(), undefined)
  assert.equal(setupCode(link.replace('index.html?setup=1', '')), code)
  assert.equal(setupCode(link.replace('/worklog/', '/other/')), undefined)
  assert.equal(setupCode(link.replace('share.co3.io', 'example.org')), undefined)
  globalThis.location = url
  assert.equal(takeDeviceLink(), code)
  assert.equal(location.href, 'https://share.co3.io/worklog/index.html')
})
