import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { releases, since } from '../src/releases.js'

test('release notes keep independent translation keys across versions', () => {
  const keys = releases.flatMap(release => release.changes.flat())
  assert.equal(new Set(keys).size, keys.length)
})

test('release notes cover skipped versions and stop before the last seen release', () => {
  const current = `v${JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version}`
  assert.equal(releases[0].version, current)
  assert.deepEqual(since(current), [])
  const recent = ['v2.5.9', 'v2.5.8', 'v2.5.7', 'v2.5.6', 'v2.5.5', 'v2.5.4', 'v2.5.3', 'v2.5.2', 'v2.5.1', 'v2.5.0', 'v2.4.3', 'v2.4.2', 'v2.4.1', 'v2.4.0', 'v2.3.1', 'v2.3.0', 'v2.2.2', 'v2.2.1', 'v2.2.0', 'v2.1.1', 'v2.1.0', 'v2.0.0', 'v1.15.0', 'v1.14.0', 'v1.13.0', 'v1.12.0', 'v1.11.0', 'v1.10.0', 'v1.9.0', 'v1.8.0', 'v1.7.0', 'v1.6.0', 'v1.5.1', 'v1.5.0', 'v1.4.0', 'v1.3.0']
  assert.deepEqual(since('v1.2.0').map(r => r.version), recent)
  assert.deepEqual(since().map(r => r.version), [...recent, 'v1.2.0'])
  assert.deepEqual(since('v1.1.0'), since())
})
