import test from 'node:test'
import assert from 'node:assert/strict'
import { currentSnapshot, loadHistory, loadMonth } from '../src/sync.js'

const profile = { month: '2026-11', contracts: { initial: { type: 'UoP' } }, marks: {}, extra: ['ABC-1'] }
const { signal } = new AbortController()

test('only the current Jira read paired with its own history can enable export', async () => {
  let state = profile
  const snapshot = await loadMonth(profile, {
    signal, recent: new Set(['ABC-2']),
    read: async (month, keys) => {
      assert.equal(month, profile.month)
      assert.deepEqual(keys, ['ABC-1', 'ABC-2'])
      return []
    },
    commit: patch => { state = { ...state, ...patch(state) } }
  })
  assert.ok(currentSnapshot(state, snapshot))
  assert.ok(!currentSnapshot({ ...state, snapshot: null, cache: [snapshot] }, snapshot))
  const row = state.history[profile.month]
  for (const change of [{ stale: true }, { time: row.time + 1 }, { hashes: undefined }]) {
    assert.ok(!currentSnapshot({ ...state, history: { [profile.month]: { ...row, ...change } } }, snapshot))
  }
})

test('a history refresh saves completed months but discards a read across a settings change', async () => {
  let state = profile
  const loaded = []
  await assert.rejects(loadHistory(profile, ['2026-01', '2026-02'], {
    signal, progress() {}, details: row => loaded.push(row.month),
    read: async month => {
      if (month === '2026-02') state = { ...state, extra: [] }
      return []
    },
    commit: patch => (state = { ...state, ...patch(state) })
  }), { key: 'errors.settings' })
  assert.deepEqual(loaded, ['2026-01'])
  assert.deepEqual(Object.keys(state.history), loaded)
})
