import { Button } from '@/components/ui/button'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { snoozed } from './notices.js'
import { carriedLeave, nextLeave } from './planner.js'
import { localDay, shift } from './month.js'
import { submissionChanged } from './insights.js'
import { deviceWarning } from './share.js'
import { personalEvents } from './almanac.js'

export function Alerts({ data, today, cloud, setDialog, openRecap, go }) {
  const { t, monthName, shortDate, timestamp, locale, warningText, deviceName } = useLanguage()
  const currentMonth = today.slice(0, 7)
  const otherDevice = data.share && cloud.devices.find(d => deviceWarning(d, today))
  const carry = carriedLeave(data, today)
  const vacation = nextLeave(data.marks, today)
  const personal = personalEvents(data.personalDates, today)
  const lastYear = +today.slice(0, 4) - 1
  const changed = submissionChanged(data, data.month)
  return <>
    {otherDevice && <Button className="plain Short" onClick={() => setDialog({ view: 'settings', tab: 'Backup & sync' })}>
      {deviceName(otherDevice.name)} · {warningText(deviceWarning(otherDevice, today), today)}</Button>}
    {currentMonth.endsWith('-01') && data.recapSeen !== lastYear && <Button className="plain recapLink" onClick={openRecap}>{t('shell.recap', { year: lastYear })}</Button>}
    {vacation && <Button className="plain" onClick={() => go(vacation.date)}>
      {t(vacation.days === 0 ? 'planner.leaveToday' : vacation.days === 1 ? 'planner.leaveTomorrow' : 'planner.leaveIn', { count: vacation.days })}
    </Button>}
    {!!personal.length && !snoozed(data, `personal:${today}`, today) && <Button className="plain" onClick={() => go(today)}>{t('shell.personal', { count: personal.length })}</Button>}
    {carry?.soon && <Button className="plain Short" onClick={() => setDialog({ view: 'planner', tab: 'Year plan', year: +today.slice(0, 4) })}>
      {t(carry.deadline < today ? 'shell.expiredLeave' : 'shell.carried', { count: carry.left, date: shortDate(carry.deadline) })}</Button>}
    {changed ? <Button className="plain Short" onClick={() => setDialog({ view: 'summary' })}>{t('shell.submittedChanges')}</Button> : null}
    {data.token && data.expires && data.expires <= shift(today, 14) && !snoozed(data, `expiry:${data.expires}`, today) && <Button className="plain Short" onClick={() => setDialog({ view: 'settings', tab: 'Jira' })}>
      {t(data.expires < today ? 'shell.expired' : 'shell.expires', { date: shortDate(data.expires) })}</Button>}
    {data.share ?
      <Button className={`plain ${cloud.conflict || cloud.error || cloud.warning ? 'Short' : ''}`} title={t('shell.lastSync', { time: timestamp(data.share.lastSync) })}
        onClick={() => setDialog({ view: 'settings', tab: 'Backup & sync' })}>{cloud.conflict ? t('shell.compare') : cloud.error || cloud.warning ? t('shell.check')
          : cloud.filling ? t('shell.filling', { month: monthName(cloud.filling) }) : cloud.busy ? t('shell.syncing') : !navigator.onLine ? t('shell.shareOffline') :
            `Share · ${localDay(data.share.lastSync) === today ? new Date(data.share.lastSync).toLocaleTimeString(locale, { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }) : timestamp(data.share.lastSync)}`}</Button>
      : data.backupReminder && !snoozed(data, 'backup', today) && Date.now() - Math.max(data.lastBackup || 0, data.share?.lastSync || 0) >= 30 * 86400000 &&
        <Button className="plain Short" onClick={() => setDialog({ view: 'settings', tab: 'Backup & sync' })}>{t('shell.backup')}</Button>}
  </>
}
