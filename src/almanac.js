import { getTimes, getMoonIllumination } from 'suncalc'
import { shift } from './month.js'

const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' })
const ordinal = date => 1 + (Date.parse(date) - Date.parse(`${date.slice(0, 4)}-01-01`)) / 86400000
const phases = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent']

export function almanac(date, city) {
  const thursday = shift(date, 4 - (new Date(date).getUTCDay() || 7))
  const noon = new Date(`${date}T11:00Z`)
  const moon = getMoonIllumination(noon)
  const info = { day: ordinal(date), week: Math.ceil(ordinal(thursday) / 7),
    moon: phases[Math.round(moon.phase * 8) % 8], lit: Math.round(moon.fraction * 100) }
  if (!city) return info
  const sun = d => getTimes(d, city.latitude, city.longitude, 0, 0)
  const { sunrise, sunset } = sun(noon)
  const yesterday = sun(new Date(+noon - 86400000))
  const length = sunset - sunrise
  const minutes = Math.round(length / 60000)
  return { ...info, sunrise: time.format(sunrise), sunset: time.format(sunset),
    length: `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
    difference: Math.round((length - (yesterday.sunset - yesterday.sunrise)) / 1000) }
}

export function personalEvents(dates = [], date) {
  return dates.filter(item => item.date.slice(5) === date.slice(5) && item.date <= date)
}

export async function birthdays(date, signal) {
  const day = date.slice(5)
  const key = `worklog:births:${day}`
  let list
  try { list = JSON.parse(localStorage.getItem(key)) } catch {}
  if (!Array.isArray(list)) {
    const url = `https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/births/${day.replace('-', '/')}`
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]), credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!response.ok) throw new Error('Birthdays unavailable')
    const { births } = await response.json()
    list = births.filter(b => b.pages?.[0]?.title && b.year > 0 && typeof b.text === 'string')
      .map(b => ({ year: b.year, text: b.text, page: b.pages[0].title }))
    try { localStorage.setItem(key, JSON.stringify(list)) } catch {}
  }
  return list.filter(b => b.year <= +date.slice(0, 4))
}
