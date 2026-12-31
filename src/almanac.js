import { getTimes, getMoonIllumination } from 'suncalc'
import { easterSunday, shift } from './month.js'

const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' })
const ordinal = date => 1 + (Date.parse(date) - Date.parse(`${date.slice(0, 4)}-01-01`)) / 86400000
const phases = ['newMoon', 'waxingCrescent', 'firstQuarter', 'waxingGibbous', 'fullMoon', 'waningGibbous', 'lastQuarter', 'waningCrescent']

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
    length: minutes * 60,
    difference: Math.round((length - (yesterday.sunset - yesterday.sunrise)) / 1000) }
}

export function personalEvents(dates = [], date) {
  return dates.filter(item => item.date.slice(5) === date.slice(5) && item.date <= date)
}

export function polishOccasion(date) {
  if (date === shift(easterSunday(+date.slice(0, 4)), -52)) return 'thursday'
  return { '01-21': 'grandma', '01-22': 'grandpa', '09-30': 'boys', '11-29': 'andrew' }[date.slice(5)]
}
