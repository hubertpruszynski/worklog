import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { leaveNotices, snoozed } from './notices.js'
import { contractAt, dueInvoices, hoursCheckDue, localDay, monthName, reminderDue, report } from './month.js'
import { compact, previousBalance } from './insights.js'
import { identity, jira, worklogs } from './jira.js'
import { personalEvents } from './almanac.js'

async function notify(tag, body) {
  const worker = await navigator.serviceWorker?.getRegistration()
  const options = { tag, renotify: true, body }
  if (worker?.active && worker.showNotification) return worker.showNotification('CO3 Worklog', options)
  const notification = new Notification('CO3 Worklog', options)
  notification.onclick = () => window.focus()
  return notification
}

function useHoursReminder(data, today, tag, commit, available) {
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
        await notify(`${tag}:hours`, `${monthName(month)}: ${compact(deficit)} still to log through yesterday.`)
      } catch {
        await commit({ hoursNotified: null })
        setError('Could not show the hours reminder. Check browser notifications.')
      }
    } catch (e) {
      if (!signal.aborted) setError(`Hours reminder: ${e.message}`)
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
  return data.hoursReminders && error
}

export function useInvoices(data, profile, commit, available) {
  const [today, setToday] = useState(localDay)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const desktop = useRef(null)
  const tag = `worklog:${new URL('.', location.href).pathname}:${profile}`
  const due = dueInvoices(data, today)
  const leave = useMemo(() => leaveNotices(data, today), [today, data.marks, data.yearPlans, data.plans])
  const hoursError = useHoursReminder(data, today, tag, commit, available)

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
          await notify(`${tag}:leave`, pending.map(n => n.title).join('\n'))
          setError('')
        } catch {
          await commit({ leaveNotified: null })
          setError('Could not show the leave reminder. Check browser notifications.')
        }
      }
      if (birthdayDue) {
        await commit({ personalNotified: date })
        try {
          await notify(`${tag}:personal`, `Today: ${personal.map(d => `${d.type} · ${d.title}`).join(', ')}`)
          setError('')
        } catch {
          await commit({ personalNotified: null })
          setError('Could not show the personal reminder. Check browser notifications.')
        }
      }
      if (!invoiceDue) return
      // Reserve today's reminder in the encrypted profile. A stale tab cannot claim it.
      await commit({ notified: date })
      try {
        desktop.current = await notify(tag, `Please issue your invoice${invoices.length > 1 ? 's' : ''} for ${invoices.map(monthName).join(', ')}.`)
        setError('')
      } catch {
        await commit({ notified: null })
        setError('Could not show the invoice reminder. Check browser notifications.')
      }
    } catch (e) {
      setError(e.message)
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

  return { today, due, leave, error: hoursError || (active || data.personalReminders || data.leaveReminders ? error : '') }
}

export function InvoiceIssued({ data, commit, issueDate, changedInvoice = false }) {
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
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <>
    <label className="issued">
      <Checkbox checked={!!issued[month] && !changedInvoice} disabled={busy || !/^20\d\d-\d\d-\d\d$/.test(issueDate)} onCheckedChange={toggle} />
      {changedInvoice ? 'Corrected invoice issued' : 'Invoice issued'}<span className="sr"> for {monthName(month)}</span>
    </label>
    <p role="alert">{error}</p>
  </>
}

export function ReminderSettings({ enabled, commit, hours = false, personal = false, leave = false }) {
  const [permission, setPermission] = useState(window.Notification?.permission)
  const [error, setError] = useState('')
  const on = !!enabled && window.Notification?.permission === 'granted'
  const title = leave ? 'Leave reminders' : personal ? 'Private dates' : hours ? 'Missing hours reminders' : 'Invoice reminders'
  async function toggle() {
    setError('')
    try {
      if (!on && Notification.permission !== 'granted') {
        const result = await Notification.requestPermission()
        setPermission(result)
        if (result !== 'granted') return
      }
      await commit({ [leave ? 'leaveReminders' : personal ? 'personalReminders' : hours ? 'hoursReminders' : 'reminders']: !on })
    } catch (e) { setError(e.message) }
  }
  return <section className="preference reminders">
    <div>
      <b>{title}</b>
      <small>{leave ? 'At 09:00 for unclaimed Saturday holidays and unconfirmed leave starting within 14 days.' :
        personal ? 'At 09:00 on birthdays and anniversaries saved in Day card settings. Notifications include names.' :
        hours ? 'Daily at 09:00 from the third-to-last workday if you’re short on hours through yesterday.' :
        'Daily at 09:00 from your last workday until you mark the invoice as issued.'}</small>
    </div>
    {!permission ? <small>This browser doesn’t support notifications.</small>
      : permission === 'denied' ? <small>Notifications blocked. Allow them in your browser’s site settings.</small>
        : <Switch aria-label={title} checked={on} onCheckedChange={toggle} />}
    <p role="alert">{error}</p>
  </section>
}
