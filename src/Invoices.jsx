import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { leaveNotices, noticeText, snoozed } from './notices.js'
import { contractAt, dueInvoices, hoursCheckDue, localDay, reminderDue, report } from './month.js'
import { previousBalance } from './insights.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { identity, jira, worklogs } from './jira.js'
import { personalEvents } from './almanac.js'

async function notify(tag, body, lang) {
  const worker = await navigator.serviceWorker?.getRegistration()
  const options = { tag, renotify: true, body, lang }
  if (worker?.active && worker.showNotification) return worker.showNotification('CO3 Worklog', options)
  const notification = new Notification('CO3 Worklog', options)
  notification.onclick = () => window.focus()
  return notification
}

function useHoursReminder(data, today, tag, commit, available) {
  const { t, errorText, monthName, compact, code } = useLanguage()
  const send = useEffectEvent((month, deficit) => notify(`${tag}:hours`,
    t('notifications.hoursBody', { month: monthName(month), time: compact(deficit) }), code))
  const [error, setError] = useState('')
  const checking = useRef(false)
  const last = useRef(0)
  const check = useEffectEvent(async signal => {
    const now = Date.now()
    if (checking.current || !navigator.onLine || !data.token || window.Notification?.permission !== 'granted' ||
      !hoursCheckDue(data, now) || localDay(now) !== today) return
    const month = today.slice(0, 7)
    if (snoozed(data, `hours:${month}`, today) || (data.month === month && !available)) return
    checking.current = true
    try {
      let entries
      if (data.snapshot?.month === month && now - data.snapshot.time < 300000) {
        entries = data.snapshot.entries
      } else {
        if (now - last.current < 1800000) return
        last.current = now
        const request = jira(data, signal)
        await identity(request, data.accountId)
        entries = await worklogs(request, data.accountId, month, data.extra)
      }
      signal.throwIfAborted()
      const { deficit } = report(month, entries, data.marks, { type: 'UoP' }, today, previousBalance(data, month))
      setError('')
      if (!deficit) return
      await commit({ hoursNotified: today, hoursShort: deficit })
      try {
        await send(month, deficit)
      } catch {
        await commit({ hoursNotified: null })
        setError({ key: 'notifications.hoursFailed' })
      }
    } catch (e) {
      if (!signal.aborted) setError(e)
    } finally { checking.current = false }
  })
  useEffect(() => {
    if (!data.hoursReminders) return
    const controller = new AbortController()
    const run = () => check(controller.signal)
    run()
    const timer = setInterval(run, 60000)
    window.addEventListener('focus', run)
    return () => {
      controller.abort()
      clearInterval(timer)
      window.removeEventListener('focus', run)
    }
  }, [today, data.hoursReminders, data.token, data.marks, data.extra, data.month, data.closing, available])
  return data.hoursReminders && error && t('notifications.hoursError', { error: errorText(error) })
}

export function useInvoices(data, profile, commit, available) {
  const language = useLanguage()
  const { t, monthName, personalType, errorText, code } = language
  const [today, setToday] = useState(localDay)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const desktop = useRef(null)
  const tag = `worklog:${new URL('.', location.href).pathname}:${profile}`
  const due = dueInvoices(data, today)
  const leave = useMemo(() => leaveNotices(data, today), [today, data.marks, data.yearPlans, data.plans])
  const hoursError = useHoursReminder(data, today, tag, commit, available)
  const sendLeave = useEffectEvent(pending => notify(`${tag}:leave`, pending.map(n => noticeText(n, language).title).join('\n'), code))
  const sendPersonal = useEffectEvent(personal => notify(`${tag}:personal`, t('notifications.personalBody', {
    events: personal.map(d => `${personalType(d.type)} · ${d.title}`).join(', ')
  }), code))
  const sendInvoices = useEffectEvent(invoices => notify(tag, t('notifications.invoiceBody', {
    count: invoices.length, months: invoices.map(monthName).join(', ')
  }), code))

  const check = useEffectEvent(async () => {
    const now = Date.now()
    const date = localDay(now)
    if (date !== today) return setToday(date)
    if (busy.current || window.Notification?.permission !== 'granted') return
    const personal = personalEvents(data.personalDates, today)
    const birthdayDue = !snoozed(data, `personal:${date}`, today) && reminderDue({ reminders: data.personalReminders, notified: data.personalNotified }, personal, now)
    const invoices = due.filter(m => !snoozed(data, `invoice:${m}`, today))
    const invoiceDue = reminderDue(data, invoices, now)
    const pending = leave.filter(n => !snoozed(data, n.id, today))
    const leaveDue = reminderDue({ reminders: data.leaveReminders, notified: data.leaveNotified }, pending, now)
    if (!birthdayDue && !invoiceDue && !leaveDue) return

    busy.current = true
    try {
      if (leaveDue) {
        await commit({ leaveNotified: date })
        try {
          await sendLeave(pending)
          setError('')
        } catch {
          await commit({ leaveNotified: null })
          setError({ key: 'notifications.leaveFailed' })
        }
      }
      if (birthdayDue) {
        await commit({ personalNotified: date })
        try {
          await sendPersonal(personal)
          setError('')
        } catch {
          await commit({ personalNotified: null })
          setError({ key: 'notifications.personalFailed' })
        }
      }
      if (!invoiceDue) return
      // Reserve today's reminder in the encrypted profile. A stale tab cannot claim it.
      await commit({ notified: date })
      try {
        desktop.current = await sendInvoices(invoices)
        setError('')
      } catch {
        await commit({ notified: null })
        setError({ key: 'notifications.invoiceFailed' })
      }
    } catch (e) {
      setError(e)
    } finally {
      busy.current = false
    }
  })

  useEffect(() => {
    check()
    const timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [today, data.reminders, data.issued, data.marks, data.contracts, data.personalReminders, data.personalDates, data.leaveReminders, leave])

  const active = data.reminders && due.length > 0
  useEffect(() => {
    if (active || !data.notified) return
    desktop.current?.close()
    navigator.serviceWorker?.getRegistration()
      .then(worker => worker?.getNotifications?.({ tag }))
      .then(list => list?.forEach(notification => notification.close()))
      .catch(() => {})
  }, [active, data.notified, tag])

  return { today, due, leave, error: hoursError || (active || data.personalReminders || data.leaveReminders ? errorText(error) : '') }
}

export function InvoiceIssued({ data, commit, issueDate, changedInvoice = false }) {
  const { t, monthName, errorText } = useLanguage()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { month, issued = {} } = data
  async function toggle(checked) {
    setBusy(true)
    setError('')
    try {
      await commit(current => ({
        issued: { ...current.issued, [month]: checked },
        closing: { ...current.closing, [month]: { ...current.closing?.[month], issuedAt: checked ? Date.now() : null,
          issueDate: checked ? issueDate : null,
          issuedNet: checked ? report(month, [], current.marks, contractAt(current.contracts, month)).invoice : null } }
      }))
    }
    catch (e) { setError(e) }
    finally { setBusy(false) }
  }
  return <>
    <label className="issued">
      <Checkbox checked={!!issued[month] && !changedInvoice} disabled={busy || !/^20\d\d-\d\d-\d\d$/.test(issueDate)} onCheckedChange={toggle} />
      {t(changedInvoice ? 'notifications.corrected' : 'notifications.issued')}<span className="sr"> · {monthName(month)}</span>
    </label>
    <p role="alert">{errorText(error)}</p>
  </>
}

export function ReminderSettings({ data, contract, commit }) {
  const { t } = useLanguage()
  const [permission, setPermission] = useState(window.Notification?.permission)
  useEffect(() => {
    const refresh = () => setPermission(window.Notification?.permission)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const blocked = !permission || permission === 'denied'
  const settings = { invoice: 'reminders', hours: 'hoursReminders', leave: 'leaveReminders', personal: 'personalReminders' }
  return <>
    {blocked && <small role="status" tabIndex={-1}>{t(permission ? 'notifications.blocked' : 'notifications.unsupported')}</small>}
    {Object.entries(settings).map(([kind, key]) =>
      (kind !== 'invoice' || contract.type === 'B2B' || data.reminders) &&
      <Reminder key={kind} kind={kind} enabled={data[key]} permission={permission} setPermission={setPermission}
        blocked={blocked} save={value => commit({ [key]: value })} />)}
  </>
}

function Reminder({ kind, enabled, permission, setPermission, blocked, save }) {
  const { t, errorText } = useLanguage()
  const [error, setError] = useState('')
  const on = !!enabled && permission === 'granted'
  const title = t(`notifications.${kind}Settings`)
  async function toggle() {
    setError('')
    try {
      if (!on && Notification.permission !== 'granted') {
        const result = await Notification.requestPermission()
        setPermission(result)
        if (result !== 'granted') return
      }
      await save(!on)
    } catch (e) { setError(e) }
  }
  return <section className="preference reminders">
    <div>
      <b>{title}</b>
      <small>{t(`notifications.${kind}Schedule`)}</small>
    </div>
    {!blocked && <Switch aria-label={title} checked={on} onCheckedChange={toggle} />}
    <p role="alert">{errorText(error)}</p>
  </section>
}
