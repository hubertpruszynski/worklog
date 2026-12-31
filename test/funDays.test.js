import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { gunzipSync } from 'node:zlib'
import { funDays } from '../src/funDays.js'
import { anniversaries, drawEvent, chooseEvent } from '../src/history.js'
import { languages } from '../src/i18n/languages.js'
import { polishOccasion } from '../src/almanac.js'
import { validate } from '../import-history.js'

const row = (name, category = 'Secular/Cultural') => ({ name, category, date: '09-19' })
const read = file => readFileSync(new URL('../src/' + file, import.meta.url))
test('a failed source or incomplete import never replaces the last release data', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'worklog-refresh-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(`${cwd}/src/almanac-data`, { recursive: true })
  const previous = `${cwd}/src/almanac-data/en-01.bin`
  writeFileSync(previous, 'previous')
  writeFileSync(`${cwd}/fun-days.pl.json`, JSON.stringify({ 'National Pizza Day': 'Dzień Pizzy' }))
  const importer = new URL('../import-history.js', import.meta.url).href
  for (const [response, expected] of [['new Response(null, {status:503})', /HTTP 503/],
    [`Response.json(url.includes('holidays.json') ? ${JSON.stringify([row('National Pizza Day')])} : {query:{pages:[{title:'January 1',revisions:[]}]}})`, /Missing revision for en 01-01/]]) {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e',
      `globalThis.fetch = async url => ${response}; process.argv[1] = new URL('${importer}').pathname; await import('${importer}')`],
    { cwd, encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr, expected)
    assert.deepEqual(readdirSync(`${cwd}/src`), ['almanac-data'])
    assert.equal(readFileSync(previous, 'utf8'), 'previous')
  }
})

test('all 366 dates have namedays, attributed histories and biographies in each language', () => {
  const dates = new Set(read('namedays.txt').toString().split('\n\n')[0].split('\n').filter(line => line.slice(6).trim()).map(line => line.slice(0, 5)))
  for (const code of Object.keys(languages)) {
    const days = {}
    for (let i = 1; i <= 12; i++) {
      const { credits, ...month } = JSON.parse(gunzipSync(read(`almanac-data/${code}-${String(i).padStart(2, '0')}.bin`)))
      assert.match(credits, /Wikipedia contributors.*CC BY-SA 4\.0/)
      Object.assign(days, month)
    }
    assert.equal(Object.keys(days).length, 366)
    for (let i = 0; i < 366; i++) {
      const key = new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(5, 10)
      assert.ok(dates.has(key), key)
      validate(code, key, days[key])
    }
    assert.ok(days['09-01'].events.some(([year, text]) => year === 1939 && /Poland|Polsk/i.test(text)))
  }
})

test('shipped holidays match the reviewed translations on every date', () => {
  const translations = JSON.parse(read('../fun-days.pl.json'))
  const en = JSON.parse(read('almanac-data/en.json'))
  const pl = JSON.parse(read('almanac-data/pl.json'))
  assert.deepEqual(new Set(Object.values(en).flat()), new Set(Object.keys(translations)))
  assert.deepEqual(Object.keys(en).sort(), Object.keys(pl).sort())
  for (const [date, names] of Object.entries(en)) {
    assert.deepEqual(pl[date], [...new Set(names.map(name => translations[name]))])
    assert.ok(names.every(name => translations[name]?.trim() && translations[name] !== name))
  }
})

test('Fat Thursday follows Easter, other Polish occasions are fixed', () => {
  for (const date of ['2025-02-27', '2026-02-12', '2027-02-04']) assert.equal(polishOccasion(date), 'thursday')
  assert.equal(polishOccasion('2026-01-21'), 'grandma')
  assert.equal(polishOccasion('2026-02-27'), undefined)
})

test('events must already have happened both today and before the displayed anniversary', () => {
  const days = { '02-29': { events: [[1940, 'old'], [2024, 'recent'], [2028, 'future']] } }
  assert.deepEqual(anniversaries(days, '2032-02-29', '2024-02-28'), [[1940, 'old']])
  assert.deepEqual(anniversaries(days, '2024-02-29', '2026-12-29'), [[1940, 'old']])
  assert.equal(anniversaries(days, '2028-02-29', '2026-12-29').length, 2)
})

test('every event appears once per shuffle, without immediate repeats across cycles', () => {
  const pool = [[1800, 'one'], [1800, 'two'], [1900, 'three'], [1901, 'four']].map(([year, name], i) => [year, name, name, Number(i === 0)])
  let last
  for (let cycle = 0; cycle < 10; cycle++) {
    const picks = pool.map(() => drawEvent('pl', '2026-12-29', pool, true))
    assert.notEqual(picks[0], last)
    assert.deepEqual(new Set(picks), new Set(pool))
    last = picks.at(-1)
  }
})

test('a failed write does not let readable but outdated storage repeat an event', t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => '["a"]', setItem() { throw new Error('Quota exceeded') }
  } })
  t.after(() => storage ? Object.defineProperty(globalThis, 'localStorage', storage) : delete globalThis.localStorage)
  t.mock.method(Math, 'random', () => 0)
  const events = ['a', 'b', 'c'].map(id => [1900, id, id])
  const draw = next => drawEvent('pl', '2026-02-11', events, next)[2]
  assert.deepEqual([draw(false), draw(true), draw(false), draw(true)], ['a', 'b', 'b', 'c'])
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

test('draws balance both groups until exhausted; the current ID survives language changes and reordering', () => {
  const pool = ['a', 'b', 'c', 'd', 'e'].map((id, i) => [1900, id, id, Number(i < 2)])
  let seen = [0, 'removed']
  for (const _ of pool) seen = chooseEvent(pool, seen, true, () => 0).seen
  assert.deepEqual(seen, ['a', 'c', 'b', 'd', 'e'])
  const date = '2026-12-28'
  const first = drawEvent('pl', date, pool)
  drawEvent('en', date, [pool[3]])
  assert.equal(drawEvent('pl', date, pool.toReversed()), first)
  assert.notEqual(drawEvent('pl', date, pool, true), first)
})
