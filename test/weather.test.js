import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { airLabel, cities, outlook, pastPeriods, pastWeather } from '../src/weather.js'

const signal = new AbortController().signal
const city = { latitude: 52.41, longitude: 16.93 }

test('historical trips use complete years, preserve New Year and never move leap day to March', () => {
  assert.deepEqual(pastPeriods('2027-12-30', '2028-01-03', '2027-01-08', 2), [
    { start: '2025-12-30', end: '2026-01-03' },
    { start: '2024-12-30', end: '2025-01-03' }
  ])
  assert.deepEqual(pastPeriods('2028-02-29', '2028-03-02', '2027-10-10', 5), [
    { start: '2024-02-29', end: '2024-03-02' }
  ])
})

test('past weather counts wet days against the actual number of days and skips incomplete years', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    const params = new URL(url).searchParams
    const year = params.get('start_date').slice(0, 4)
    const time = [`${year}-02-28`, ...(year === '2024' ? ['2024-02-29'] : []), `${year}-03-01`]
    return Response.json({ daily: {
      time, temperature_2m_max: time.map(() => 8), temperature_2m_min: time.map(() => -2),
      precipitation_sum: [0.9, 1, 3].slice(0, time.length), sunshine_duration: time.map(() => year === '2023' ? null : 5400)
    } })
  })
  const rows = await pastWeather(city, pastPeriods('2026-02-28', '2026-03-01', '2026-01-01', 3), signal)
  assert.deepEqual(rows, [
    { year: '2025', days: 2, wet: 1, high: 8, low: -2, sun: 1.5 },
    { year: '2024', days: 3, wet: 2, high: 8, low: -2, sun: 1.5 }
  ])
})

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
