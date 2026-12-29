import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { funDays, loadFunDays } from '../src/funDays.js'
import { anniversaries, drawEvent } from '../src/history.js'

const row = (name, category = 'Secular/Cultural') => ({ name, category, date: '09-19' })

test('all 366 dates have multiple distinct Wikipedia entries, including major historical events', () => {
  const { credits, ...days } = JSON.parse(readFileSync(new URL('../src/onthisday.json', import.meta.url)))
  assert.equal(Object.keys(days).length, 366)
  for (let i = 0; i < 366; i++) {
    const key = new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(5, 10)
    const entries = days[key]
    assert.ok(entries.length > 1)
    assert.equal(new Set(entries.map(([, text]) => text)).size, entries.length)
    assert.ok(entries.every(([year, text]) => Number.isInteger(year) && text.trim() && !/synthetic marker|citation needed/i.test(text)))
  }
  assert.ok(days['09-01'].some(([year, text]) => year === 1939 && /Poland/.test(text)))
  assert.match(credits, /Wikipedia contributors.*CC BY-SA 4\.0/)
})

test('events must already have happened both today and before the displayed anniversary', () => {
  const days = { '02-29': [[1940, 'old'], [2024, 'recent'], [2028, 'future']] }
  assert.deepEqual(anniversaries(days, '2032-02-29', '2024-02-28'), [[1940, 'old']])
  assert.deepEqual(anniversaries(days, '2024-02-29', '2026-12-29'), [[1940, 'old']])
  assert.equal(anniversaries(days, '2028-02-29', '2026-12-29').length, 2)
})

test('every event appears once per shuffle, without immediate repeats across cycles', () => {
  const pool = [[1800, 'one'], [1800, 'two'], [1900, 'three'], [1901, 'four']]
  let last
  for (let cycle = 0; cycle < 10; cycle++) {
    const picks = pool.map(() => drawEvent('12-29', pool))
    assert.notEqual(picks[0], last)
    assert.deepEqual(new Set(picks), new Set(pool))
    last = picks.at(-1)
  }
})

test('playful occasions lead the card even when the source mixes unrelated observances', () => {
  const days = funDays([
    row('National Pizza Day'), row('International Red Panda Day'),
    row('World Animal Health Day'), row('National Rescue Dog Day'),
    row('International Talk Like a Pirate Day', 'UN/International'),
    row('National Pro-Life Cupcake Day'), row('World Chocolate Memorial Day'),
    row('St. Panda', 'Christian'), row('National Unity Day'), null
  ])
  assert.deepEqual(days['09-19'], [
    'International Talk Like a Pirate Day', 'International Red Panda Day', 'National Pizza Day'
  ])
  assert.deepEqual(funDays([row('Day of Remembrance'), row('Flag Day', 'National')]), {})
})

test('multiple labels for May the Fourth produce a single Star Wars Day', () => {
  const entries = ['Star Wars Day (international)', 'Star Wars Day / May the Fourth']
  assert.deepEqual(funDays(entries.map(name => ({ ...row(name), date: '05-04' }))), { '05-04': ['Star Wars Day'] })
})

test('only filtered names are cached and a failed refresh keeps the last good selection', async t => {
  let saved
  t.after(() => { delete globalThis.localStorage })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => saved,
    setItem: (_, value) => { saved = value }
  } })
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json([row('World Penguin Day'), row('National Unity Day')]))
  const signal = new AbortController().signal
  const days = await loadFunDays(signal)
  assert.deepEqual(days, { '09-19': ['World Penguin Day'] })
  assert.doesNotMatch(saved, /Unity/)
  assert.deepEqual(await loadFunDays(signal), days)
  assert.equal(fetch.mock.callCount(), 1)
  saved = JSON.stringify({ ...JSON.parse(saved), time: 0 })
  fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }))
  assert.deepEqual(await loadFunDays(signal), days)
  assert.equal(fetch.mock.callCount(), 2)
})
