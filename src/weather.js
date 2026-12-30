import { shift } from './month.js'

async function get(host, path, params, signal) {
  const result = await fetch(`https://${host}.open-meteo.com/v1/${path}?${new URLSearchParams(params)}`, {
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
  })
  if (!result.ok) throw new Error('Open-Meteo unavailable.')
  return result.json()
}

export async function cities(name, signal, worldwide = false) {
  const { results = [] } = await get('geocoding-api', 'search', { name, ...(!worldwide && { countryCode: 'PL' }), count: 6, language: worldwide ? 'en' : 'pl' }, signal)
  return results.filter(r => (worldwide || r.country_code === 'PL') && typeof r.name === 'string' && Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
    .map(r => ({
      name: r.name, area: [...new Set([r.admin2, r.admin1, worldwide && r.country])].filter(s => s && s !== r.name).join(', '),
      latitude: +r.latitude.toFixed(2), longitude: +r.longitude.toFixed(2)
    }))
}

// Match the calendar dates, including trips over New Year. Never substitute March 1 for Feb 29.
export function pastPeriods(first, last, today, years) {
  const periods = []
  const cutoff = shift(today, -7)
  const span = +last.slice(0, 4) - +first.slice(0, 4)
  let year = Math.min(+first.slice(0, 4) - 1, +cutoff.slice(0, 4) - span)
  if (`${year + span}${last.slice(4)}` > cutoff) year--
  for (let i = 0; i < years; i++, year--) {
    const start = `${year}${first.slice(4)}`, end = `${year + span}${last.slice(4)}`
    if (shift(start) !== start || shift(end) !== end) continue
    periods.push({ start, end })
  }
  return periods
}

export async function pastWeather({ latitude, longitude }, periods, signal) {
  const rows = []
  for (let i = 0; i < periods.length; i += 2) {
    const batch = await Promise.allSettled(periods.slice(i, i + 2).map(async ({ start, end }) => {
      const { daily } = await get('archive-api', 'archive', { latitude, longitude, timezone: 'auto',
        start_date: start, end_date: end, daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration' }, signal)
      const days = daily.time.length
      if (!days || shift(start, days - 1) !== end || daily.time.some((d, j) => d !== shift(start, j))) return
      const { temperature_2m_max: high, temperature_2m_min: low, precipitation_sum: rain, sunshine_duration: sun } = daily
      if (![high, low, rain, sun].every(values => values?.length === days && values.every(Number.isFinite))) return
      const avg = values => values.reduce((a, b) => a + b, 0) / days
      return { year: start.slice(0, 4), high: avg(high), low: avg(low), wet: rain.filter(mm => mm >= 1).length,
        days, sun: avg(sun) / 3600 }
    }))
    signal.throwIfAborted()
    rows.push(...batch.map(result => result.value).filter(Boolean))
  }
  return rows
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
