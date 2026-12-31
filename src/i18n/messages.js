import { languages } from './languages.js'
import { formatters } from './format.js'
import { markKinds, isSaturdayOff } from '../month.js'
import { dateList, weekendHints } from '../plannerLabels.js'

// Older encrypted Share activity records contain the original English labels.
const legacyChanges = new Map(Object.entries({
  Calendar: 'marks', 'Year plan': 'yearPlans', Contract: 'contracts', Note: 'notes', 'Leave limit': 'allowances',
  'Carried leave': 'carryover', Billing: 'billing', 'Jira issues': 'extra', 'Invoicing app': 'invoiceUrl',
  'Invoice tracking': 'invoiceStart', 'Jira totals': 'history', 'Merged changes': 'merged',
  'Initial backup': 'initial', 'Version restored or conflict resolved': 'restored'
}))

export function translator(code, messages) {
  const plural = new Intl.PluralRules(languages[code].locale)
  function t(key, params = {}) {
    const value = messages[key]
    const pattern = typeof value === 'string' ? value : value?.[plural.select(params.count)]
    if (pattern == null) throw new Error(`Missing ${code} translation: ${key}`)
    return pattern.replace(/\{(\w+)\}/g, (_, name) => params[name])
  }
  const formats = formatters(code)
  const labels = Object.fromEntries([...markKinds, 'auto'].map(kind => [kind, t(`dates.${kind}`)]))
  const markLabel = kind => isSaturdayOff(kind) ? t('dates.saturday', { date: formats.shortDate(kind.slice(4)) }) : labels[kind]
  const holidayName = id => id && t(`dates.${id}`)
  function shareChange(change) {
    const [field, ...ids] = change.replace(/^Restored /, 'restore/').replace(/^\+(\d+) more$/, 'more/$1').split(/\/| · /)
    if (field === 'restore') return t('share.restore', { field: shareChange(ids.join('/')) })
    if (field === 'more') return t('share.more', { count: ids[0] })
    const key = `share.${legacyChanges.get(field) ?? field}`
    if (!messages[key]) return t('share.unknown')
    function date(value) {
      if (value === 'initial') return t('share.first')
      if (!Number.isFinite(Date.parse(value))) return value
      return value.length === 10 ? formats.shortDate(value) : value.length === 7 ? formats.monthName(value) : value
    }
    const dates = ids.slice(0, 4).map(id => id.split(':').map(date).join(' – '))
    return [t(key), dates.join(', ')].filter(Boolean).join(' · ') + (ids.length > 4 ? ` +${ids.length - 4}` : '')
  }
  return {
    code, t, ...formats, labels, markLabel, holidayName,
    shareChange,
    deviceName: name => name.replace(/^Browser · /, `${t('share.browser')} · `),
    warningText(warning, today) {
      if (!warning) return ''
      const { status, expiry } = warning
      return [status && t(`share.${status}`), expiry && t(expiry < today ? 'share.expired' : 'share.expires',
        { date: formats.shortDate(expiry) })].filter(Boolean).join(' · ')
    },
    dayLabel: day => markLabel(day.kind) || holidayName(day.holiday) || (day.regular ? labels.work : t('dates.weekend')),
    statusLabel: id => t(`dates.${id}`),
    personalType: type => t(type === 'Birthday' ? 'dates.birthday' : 'dates.anniversary'),
    tabLabel: name => t(`common.tab${name.replace(/\W/g, '')}`),
    dateList: dates => dateList(dates, formats.shortDate),
    weekendHints(...args) {
      const hints = weekendHints(...args)
      for (const [day, count] of hints) hints.set(day, count ? t('dates.bridge', { count }) : t('dates.longWeekend'))
      return hints
    },
    errorText: error => !error ? '' : error.key && messages[error.key] ? t(error.key, error.params) : t('common.unknownError')
  }
}
