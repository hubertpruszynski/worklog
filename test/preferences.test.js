import test from 'node:test'
import assert from 'node:assert/strict'
import { preferences, preferencePatch } from '../src/preferences.js'

const profile = {
  month: '2026-11', name: 'Before', contracts: { initial: { type: 'B2B', base: 10000 } },
  address: 'demo@example.org', token: 'old', allowances: { 2026: 20 }, extra: []
}

test('a name-only draft keeps a contract change and Jira disconnect from another tab', () => {
  const original = preferences(profile)
  const latest = { ...profile, contracts: { initial: { type: 'UoP' } }, token: '', remoteDisconnected: true }
  assert.deepEqual(preferencePatch(latest, profile.month, original, { ...original, name: 'After' }), { name: 'After' })
  assert.throws(() => preferencePatch(latest, profile.month, original, {
    ...original, contract: { type: 'B2B', base: 12000 }
  }), { key: 'errors.concurrent' })
})

test('annual edits retain other years and recheck dependent fields against concurrent edits', () => {
  const original = preferences(profile)
  const current = { ...profile, allowances: { 2026: 20, 2027: 26 } }
  const save = draft => preferencePatch(current, profile.month, original, { ...original, ...draft })
  assert.deepEqual(save({ allowance: undefined }), { allowances: { 2027: 26 } })
  current.allowances[2026] = 2
  assert.throws(() => save({ carried: { days: 3, deadline: '2026-09-30' } }), { key: 'errors.concurrent' })
})
