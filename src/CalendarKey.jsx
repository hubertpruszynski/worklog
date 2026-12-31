import { useLanguage } from './i18n/LanguageProvider.jsx'

const meanings = ['holidayHint', 'weekendHint', 'schoolDay', 'previewLeave', 'plannedDay', 'confirmedOff']

export function CalendarKey({ tones, breaks, className = '' }) {
  const { t } = useLanguage()
  return <div className={`calendarKey ${className}`} role="group" aria-label={t('calendar.legend')}>
    {meanings.map(tone => {
      const title = t(`calendar.${tone}Description`)
      if (tone === 'schoolDay' && breaks?.length) return breaks.map(text =>
        <span key={text} className={tone} title={title}>{text}</span>)
      if (tones && !tones.has(tone)) return null
      return <span key={tone} className={tone} title={title}>{t(`calendar.${tone}`)}</span>
    })}
  </div>
}
