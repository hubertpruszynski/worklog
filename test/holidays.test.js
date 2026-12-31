import test from 'node:test'
import assert from 'node:assert/strict'
import { holidayFeed, publicDifferences, schoolBreaks, validFeed } from '../src/holidays.js'
import { rangeDays } from '../src/month.js'

test('MEN takes priority over a conflicting feed and corrections apply only to their year and province', () => {
  const feed = { periods: [{ kind: 'winter', first: '2027-02-01', last: '2027-02-14', codes: ['PL-LU'] }] }
  const winter = schoolBreaks(2027, 'Lubuskie', {}, feed)[0]
  assert.equal(winter.first, '2027-02-15')
  assert.equal(winter.source, 'MEN')
  const changes = { [winter.key]: { first: '2027-02-10', last: '2027-02-23' } }
  assert.equal(schoolBreaks(2027, 'Lubuskie', changes, feed)[0].source, 'custom')
  assert.equal(schoolBreaks(2027, 'Lubelskie', changes, feed)[0].first, '2027-02-01')
  assert.equal(schoolBreaks(2028, 'Lubuskie', changes)[0].first, '2028-01-17')
  const national = schoolBreaks(2026, '')
  assert.deepEqual(national.map(p => p.first), [undefined, '2026-04-02', '2026-06-27', '2026-12-23'])
})

test('future dates require unambiguous regional coverage and public differences remain advisory', async t => {
  const winter = { startDate: '2029-01-15', endDate: '2029-01-28', subdivisions: [{ code: 'PL-PD' }],
    name: [{ language: 'PL', text: 'Ferie zimowe' }] }
  const rows = [winter, { ...winter, endDate: '2029-02-29' },
    { startDate: '2029-06-30', endDate: '2029-08-31', nationwide: true, name: [{ language: 'PL', text: 'Ferie letnie' }] }]
  const holidays = rangeDays('2029-01-01', '2029-12-31').filter(d => d.holiday).map(d => d.date)
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.credentials, 'omit')
    assert.equal(new URL(url).searchParams.get('languageIsoCode'), 'PL')
    assert.equal(new URL(url).searchParams.get('validTo'), '2029-12-31')
    return Response.json(url.includes('/School') ? rows :
      [...holidays.slice(1), '2029-03-01'].map(d => ({ startDate: d, endDate: d, nationwide: true })))
  })
  const feed = await holidayFeed(2029)
  assert.ok(validFeed(2029, feed))
  feed.periods[0].label = 'Winter break'
  assert.ok(validFeed(2029, feed))
  assert.equal(Object.hasOwn(schoolBreaks(2029, 'Podkarpackie', {}, feed)[0], 'label'), false)
  assert.equal(schoolBreaks(2029, 'Podkarpackie', {}, feed)[0].first, '2029-01-15')
  assert.equal(schoolBreaks(2029, 'Podlaskie', {}, feed)[0].first, undefined)
  assert.equal(schoolBreaks(2029, '', {}, feed)[2].source, 'OpenHolidays')
  assert.deepEqual(publicDifferences(2029, feed), { extra: ['2029-03-01'], missing: ['2029-01-01'] })
  feed.periods.push({ ...feed.periods[0], first: '2029-01-12' })
  assert.equal(schoolBreaks(2029, 'Podkarpackie', {}, feed)[0].first, undefined)
  assert.equal(rangeDays('2029-03-01', '2029-03-01')[0].regular, true)
})
