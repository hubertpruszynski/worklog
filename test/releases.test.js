import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { releases, since } from '../src/releases.js'

test('release notes cover skipped versions and stop before the last seen release', () => {
  const current = `v${JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version}`
  assert.equal(releases[0].version, current)
  assert.deepEqual(since(current), [])
  assert.deepEqual(since('v1.2.0').map(r => r.version), ['v1.3.0'])
  assert.deepEqual(since().map(r => r.version), ['v1.3.0', 'v1.2.0'])
  assert.deepEqual(since('v1.1.0'), since())
})
