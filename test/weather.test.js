import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { airLabel, cities, outlook } from '../src/weather.js'

const signal = new AbortController().signal
const city = { latitude: 52.41, longitude: 16.93 }

test('the offline name day calendar covers every date including leap day', () => {
  const rows = readFileSync(new URL('../src/namedays.txt', import.meta.url), 'utf8').split('\n\n')[0].split('\n')
  assert.equal(rows.length, 366)
  rows.forEach((row, i) => {
    assert.equal(row.slice(0, 5), new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(5, 10))
    assert.ok(row.slice(6).trim())
  })
})

test('city search keeps Polish results and rounds coordinates before storage', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).searchParams.get('name'), 'Poznań')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    return Response.json({ results: [
      { country_code: 'PL', name: 'Poznań', latitude: 52.4064, longitude: 16.9252 },
      { country_code: 'DE', name: 'Other', ...city }
    ] })
  })
  assert.deepEqual(await cities('Poznań', signal), [{ name: 'Poznań', area: '', ...city }])
})

test('use Warsaw dates through the repeated DST hour, current readings today and daily peaks otherwise', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async url => {
    const params = new URL(url).searchParams
    assert.equal(params.get('timezone'), 'Europe/Warsaw')
    assert.equal(params.get('latitude'), String(city.latitude))
    assert.equal(params.get('longitude'), String(city.longitude))
    calls.push(params.get('end_date'))
    return Response.json(params.has('daily') ? {
      daily: { time: ['2026-10-25', '2026-10-26'], temperature_2m_max: [17, 18], weather_code: [63, 0] },
      current: { time: '2026-10-26T20:00', temperature_2m: 8, weather_code: 0, is_day: 0 }
    } : {
      hourly: { time: ['2026-10-25T02:00', '2026-10-25T02:00', '2026-10-25T03:00', '2026-10-26T07:00'],
        european_aqi: [20, 72, null, 100] },
      current: { time: '2026-10-26T20:00', european_aqi: 20 }
    })
  })
  const { days } = await outlook(city, '2026-10', '2026-10-26', signal)
  assert.equal(days['2026-10-25'].temperature, 17)
  assert.equal(airLabel(days['2026-10-25'].aqi), 'Poor')
  assert.equal(days['2026-10-26'].temperature, 8)
  assert.equal(days['2026-10-26'].sky, 'Clear night')
  assert.equal(airLabel(days['2026-10-26'].aqi), 'Good')
  await outlook(city, '2026-12', '2026-10-26', signal)
  assert.deepEqual(calls, ['2026-10-31', '2026-10-29'])
})

test('a failed feed leaves the other usable and stale readings never become current', async t => {
  t.mock.method(globalThis, 'fetch', async url => url.includes('air-quality')
    ? new Response(null, { status: 503 })
    : Response.json({
      daily: { time: ['2026-12-29', '2026-12-30'], temperature_2m_max: [8, 4] },
      current: { time: '2026-12-28T23:45', temperature_2m: 6 }
    }))
  const { failed, days } = await outlook(city, '2026-12', '2026-12-29', signal)
  assert.equal(failed, true)
  assert.equal(days['2026-12-29'].temperature, null)
  assert.equal(days['2026-12-30'].temperature, 4)
  assert.equal(airLabel(days['2026-12-30'].aqi), '')
})
