import { readdirSync, readFileSync } from 'node:fs'
import { basename, extname } from 'node:path'

const endpoint = 'https://share.co3.io/api/v1/projects/01MB0QKE744ZTKJJSRV1PW8TPJ/files'
const key = process.env.SHARE_API_KEY?.trim()
if (!key) throw new Error('Set SHARE_API_KEY to the Worklog project API key.')

async function share(path = '', body) {
  const response = await fetch(endpoint + path, {
    method: body ? 'PUT' : 'GET', body,
    headers: { 'X-Api-Key': key },
    redirect: 'error', signal: AbortSignal.timeout(30000)
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(`Share ${path || 'file list'}: HTTP ${response.status} ${error.code ?? ''}`)
  }
  return response.json()
}

const types = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream' }
const paths = readdirSync('dist/assets').map(file => `assets/${file}`)
// Publish dependencies before either entry point. Older tabs still need their hashed files.
paths.push('co3.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'manifest.pl.webmanifest', 'index.html', 'sw.js')
const sizes = new Map()
for (const path of paths) {
  const file = new File([readFileSync(`dist/${path}`)], basename(path), { type: types[extname(path)] })
  const form = new FormData()
  form.set('file', file)
  const uploaded = await share(`/${path}`, form)
  if (uploaded.path !== path || uploaded.size !== file.size) throw new Error(`Unexpected upload result: ${path}`)
  sizes.set(path, file.size)
  console.log(`Uploaded ${path} (${file.size} bytes)`)
}

const remote = await share()
for (const [path, size] of sizes) {
  if (!remote.some(file => file.path === path && file.size === size)) throw new Error(`Verification failed: ${path}`)
}
console.log(`Verified ${sizes.size} paths and sizes on Share.`)
