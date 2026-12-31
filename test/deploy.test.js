import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

test('Share publishes dependencies first and stops before switching HTML on a failed upload', async t => {
  const cwd = process.cwd()
  const dir = mkdtempSync(join(tmpdir(), 'worklog-deploy-'))
  const previous = process.env.SHARE_API_KEY
  t.after(() => {
    process.chdir(cwd)
    rmSync(dir, { recursive: true })
    if (previous === undefined) delete process.env.SHARE_API_KEY
    else process.env.SHARE_API_KEY = previous
  })
  process.chdir(dir)
  process.env.SHARE_API_KEY = 'test'
  mkdirSync('dist/assets', { recursive: true })
  const paths = ['assets/app.css', 'assets/events.json', 'assets/pl-01.bin', 'co3.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'manifest.pl.webmanifest', 'index.html', 'sw.js']
  for (const path of paths) writeFileSync(`dist/${path}`, path)

  const stored = []
  let fail = true
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const request = new Request(url, options)
    assert.equal(request.headers.get('X-Api-Key'), 'test')
    if (request.method === 'GET') return Response.json(stored)
    assert.equal(request.method, 'PUT')
    const path = url.split('/files/')[1]
    const file = (await request.formData()).get('file')
    if (path.endsWith('.webmanifest')) assert.equal(file.type, 'application/manifest+json')
    if (path.endsWith('.json')) assert.equal(file.type, 'application/json')
    if (path.endsWith('.bin')) assert.equal(file.type, 'application/octet-stream')
    assert.equal(await file.text(), path)
    if (fail && path === 'co3.png') return Response.json({ code: 'FORBIDDEN' }, { status: 403 })
    stored.push({ path, size: file.size })
    return Response.json(stored.at(-1))
  })
  await assert.rejects(import('../deploy.js?failed'), /403 FORBIDDEN/)
  assert.deepEqual(stored.map(file => file.path), ['assets/app.css', 'assets/events.json', 'assets/pl-01.bin'])
  fail = false
  stored.length = 0
  await import('../deploy.js?success')
  assert.deepEqual(stored.map(file => file.path), paths)
})
