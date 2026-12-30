import { rangeDays, shift } from './month.js'

// Ministry of Education: https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego
const winters = {
  2026: ['01-19', 'Mazowieckie Pomorskie Podlaskie Świętokrzyskie Warmińsko-mazurskie',
    'Dolnośląskie Kujawsko-pomorskie Łódzkie Zachodniopomorskie Małopolskie Opolskie',
    'Podkarpackie Lubelskie Wielkopolskie Lubuskie Śląskie'],
  2027: ['01-18', 'Podkarpackie Podlaskie Dolnośląskie Łódzkie Śląskie Opolskie',
    'Mazowieckie Pomorskie Świętokrzyskie Lubelskie',
    'Lubuskie Kujawsko-pomorskie Warmińsko-mazurskie Wielkopolskie Zachodniopomorskie Małopolskie'],
  2028: ['01-17', 'Podlaskie Kujawsko-pomorskie Świętokrzyskie Wielkopolskie Zachodniopomorskie Lubuskie Pomorskie',
    'Mazowieckie Warmińsko-mazurskie Łódzkie Podkarpackie',
    'Opolskie Lubelskie Małopolskie Śląskie Dolnośląskie']
}
export const regions = winters[2027].slice(1).join(' ').split(' ').sort((a, b) => a.localeCompare(b, 'pl'))

export function winterBreak(year, region) {
  if (!winters[year] || !region) return
  const [start, ...groups] = winters[year]
  const index = groups.findIndex(g => g.split(' ').includes(region))
  if (index < 0) return
  const first = shift(`${year}-${start}`, 14 * index)
  return { first, last: shift(first, 13) }
}

// National breaks in the published 2025/26 and 2026/27 MEN school calendars.
const national = {
  2025: { christmas: ['12-22', '12-31'] },
  2026: { spring: ['04-02', '04-07'], summer: ['06-27', '08-31'], christmas: ['12-23', '12-31'] },
  2027: { spring: ['03-25', '03-30'], summer: ['06-26', '08-31'] }
}
export const breaks = { winter: 'Winter break', spring: 'Spring break', summer: 'Summer break', christmas: 'Christmas break' }
const kinds = new Map([
  ['Ferie zimowe', 'winter'], ['Wiosenna przerwa świąteczna', 'spring'],
  ['Ferie letnie', 'summer'], ['Zimowa przerwa świąteczna', 'christmas']
])
// OpenHolidays subdivision codes, not ISO 3166-2.
const provinces = {
  Dolnośląskie: 'DS', 'Kujawsko-pomorskie': 'KP', Lubelskie: 'LB', Lubuskie: 'LU',
  Łódzkie: 'LD', Małopolskie: 'MA', Mazowieckie: 'MZ', Opolskie: 'OP', Podkarpackie: 'PD',
  Podlaskie: 'PK', Pomorskie: 'PM', Śląskie: 'SK', Świętokrzyskie: 'SL',
  'Warmińsko-mazurskie': 'WN', Wielkopolskie: 'WP', Zachodniopomorskie: 'ZP'
}

function validDate(date, year) {
  return typeof date === 'string' && date.startsWith(`${year}-`) && /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date)
}

export async function holidayFeed(year) {
  async function get(type) {
    const query = `countryIsoCode=PL&languageIsoCode=PL&validFrom=${year}-01-01&validTo=${year}-12-31`
    const response = await fetch(`https://openholidaysapi.org/${type}Holidays?${query}`, {
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: AbortSignal.timeout(10000)
    })
    if (!response.ok) throw new Error('Holiday data unavailable.')
    const rows = await response.json()
    return rows.filter(r => validDate(r?.startDate, year) && validDate(r.endDate, year) && r.startDate <= r.endDate)
  }
  const [school, holidays] = await Promise.all([get('School'), get('Public')])
  const periods = []
  for (const row of school) {
    const kind = kinds.get(row.name?.find(n => n.language === 'PL')?.text)
    if (!kind) continue
    const codes = row.nationwide ? null : row.subdivisions?.map(s => s.code) ?? []
    periods.push({ kind, first: row.startDate, last: row.endDate, codes })
  }
  const publicDays = holidays.filter(r => r.nationwide && r.startDate === r.endDate).map(r => r.startDate)
  return { periods, publicDays, time: Date.now() }
}

export function schoolBreaks(year, region, corrections, feed) {
  return Object.entries(breaks).map(([kind, label]) => {
    const key = `${year}:${kind}${kind === 'winter' ? `:${region}` : ''}`
    const dates = national[year]?.[kind]
    const men = kind === 'winter' ? winterBreak(year, region) :
      dates && { first: `${year}-${dates[0]}`, last: `${year}-${dates[1]}` }
    const entry = { kind, key, label }
    if (kind === 'winter' && !region) return entry
    if (corrections?.[key]) return { ...entry, ...corrections[key], source: 'Custom' }
    if (men) return { ...entry, ...men, source: 'MEN' }
    const matches = feed?.periods.filter(p => p.kind === kind && (!p.codes || (kind === 'winter'
      ? p.codes.includes(`PL-${provinces[region]}`)
      : Object.values(provinces).every(code => p.codes.includes(`PL-${code}`)))))
    if (matches?.length !== 1) return entry
    const { first, last } = matches[0]
    return { ...entry, first, last, source: 'OpenHolidays' }
  })
}

export function validFeed(year, feed) {
  return Number.isFinite(feed?.time) && Array.isArray(feed.publicDays) && feed.publicDays.every(d => validDate(d, year)) &&
    Array.isArray(feed.periods) && feed.periods.every(p => validDate(p?.first, year) && validDate(p.last, year) &&
      p.first <= p.last && (p.codes === null || Array.isArray(p.codes)))
}

export function publicDifferences(year, feed) {
  if (!feed?.publicDays.length) return
  const local = rangeDays(`${year}-01-01`, `${year}-12-31`).filter(d => d.holiday).map(d => d.date)
  return {
    extra: feed.publicDays.filter(d => !local.includes(d)),
    missing: local.filter(d => !feed.publicDays.includes(d))
  }
}
