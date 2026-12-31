import { languages } from './languages.js'

export function formatters(code) {
  const { locale, currency, hour } = languages[code]
  const date = (options, region = locale) => {
    const format = new Intl.DateTimeFormat(region, { timeZone: 'UTC', ...options })
    return value => format.format(new Date(value))
  }
  const pl = code === 'pl'
  const month = date({ month: 'long', year: 'numeric' }, pl ? locale : 'en-US')
  const shortDate = pl ? date({ day: '2-digit', month: '2-digit', year: 'numeric' }) : date({ month: 'short', day: 'numeric' }, 'en-US')
  const spanDate = date({ month: 'short', day: 'numeric' })
  function spanLabel(first, last, includeYear = true) {
    const start = first.slice(0, 4), end = last.slice(0, 4)
    const suffix = includeYear ? ` ${end}` : ''
    if (first === last) return spanDate(first) + suffix
    if (first.slice(0, 7) === last.slice(0, 7)) return `${Number(first.slice(-2))}–${spanDate(last)}${suffix}`
    return `${spanDate(first)}${start === end || !includeYear ? '' : ` ${start}`} – ${spanDate(last)}${suffix}`
  }
  const money = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })
  const elapsed = seconds => `${Math.floor(seconds / 3600)} ${hour} ${Math.floor(seconds / 60) % 60} min` +
    (seconds % 60 ? ` ${seconds % 60} s` : '')
  const compact = seconds => {
    const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60
    return [(!seconds || hours) && `${hours} ${hour}`, minutes && `${minutes} min`, seconds % 60 && `${seconds % 60} s`].filter(Boolean).join(' ')
  }
  return {
    locale, hour, elapsed, compact,
    balance: seconds => (seconds > 0 ? '+' : seconds < 0 ? '−' : '') + compact(Math.abs(seconds)),
    amount: cents => `${money.format(cents / 100)} ${currency}`,
    monthName: value => month(`${value}-01`).replace(/^./u, letter => letter.toLocaleUpperCase(locale)),
    shortDate, spanLabel,
    longDate: date({ weekday: 'long', day: 'numeric', month: 'long' }),
    weekday: date({ weekday: 'short' }),
    clock: date({ timeZone: 'Europe/Warsaw', timeStyle: 'short', hourCycle: 'h23' }),
    timestamp: date({ timeZone: 'Europe/Warsaw', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' })
  }
}
