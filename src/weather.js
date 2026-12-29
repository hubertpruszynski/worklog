import { shift } from './month.js'

async function get(host, path, params, signal) {
  const result = await fetch(`https://${host}.open-meteo.com/v1/${path}?${new URLSearchParams(params)}`, {
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
  })
  if (!result.ok) throw new Error('Open-Meteo unavailable.')
  return result.json()
}

export async function cities(name, signal) {
  const { results = [] } = await get('geocoding-api', 'search', { name, countryCode: 'PL', count: 6, language: 'pl' }, signal)
  return results.filter(r => r.country_code === 'PL' && typeof r.name === 'string' && Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
    .map(r => ({
      name: r.name, area: [r.admin2, r.admin1].filter(s => s && s !== r.name).join(', '),
      latitude: +r.latitude.toFixed(2), longitude: +r.longitude.toFixed(2)
    }))
}

export function condition(code, night) {
  if (!Number.isInteger(code)) return ''
  if (code === 0) return night ? 'Clear night' : 'Sunny'
  if (code <= 2) return 'Partly cloudy'
  if (code === 3) return 'Overcast'
  if (code <= 48) return 'Fog'
  if (code <= 57) return 'Drizzle'
  if (code >= 95) return 'Thunderstorms'
  if ((code >= 71 && code <= 77) || code >= 85) return 'Snow'
  return 'Rain'
}

export function airLabel(value) {
  if (!Number.isFinite(value) || value < 0) return ''
  return ['Good', 'Fair', 'Moderate', 'Poor', 'Very poor', 'Extremely poor']
    .at([20, 40, 60, 80, 100].filter(n => value > n).length)
}

export async function outlook({ latitude, longitude }, month, today, signal) {
  const start_date = `${month}-01`
  const last = shift(start_date, -1, 1)
  const request = (host, path, ahead, fields) => {
    const limit = shift(today, ahead)
    if (start_date > limit || start_date < '2023-01-01') return
    return get(host, path, { latitude, longitude, timezone: 'Europe/Warsaw', start_date,
      end_date: last < limit ? last : limit, ...fields }, signal)
  }
  const [weather, air] = await Promise.allSettled([
    request('api', 'forecast', 13, { daily: 'weather_code,temperature_2m_max,temperature_2m_min', current: 'temperature_2m,weather_code,is_day' }),
    request('air-quality-api', 'air-quality', 3, { hourly: 'european_aqi', current: 'european_aqi' })
  ])
  const days = {}
  const { daily, current } = weather.value ?? {}
  daily?.time?.forEach((date, i) => {
    days[date] = {
      low: daily.temperature_2m_min?.[i], high: daily.temperature_2m_max?.[i],
      temperature: date === today ? null : daily.temperature_2m_max?.[i],
      sky: date === today ? '' : condition(daily.weather_code?.[i])
    }
  })
  const { hourly, current: reading } = air.value ?? {}
  hourly?.time?.forEach((time, i) => {
    const date = time.slice(0, 10)
    const index = hourly.european_aqi?.[i]
    if (date === today || !Number.isFinite(index) || index < 0) return
    const day = days[date] ??= {}
    day.aqi = Math.max(day.aqi ?? 0, index)
  })
  // Never label a daily high or peak as a current reading.
  if (today.startsWith(month)) {
    const day = days[today] ??= {}
    if (current?.time?.startsWith(today) && Number.isFinite(current.temperature_2m)) {
      day.temperature = current.temperature_2m
      day.sky = condition(current.weather_code, current.is_day === 0)
    }
    if (reading?.time?.startsWith(today)) day.aqi = reading.european_aqi
  }
  return { days, failed: weather.status === 'rejected' || air.status === 'rejected' }
}
