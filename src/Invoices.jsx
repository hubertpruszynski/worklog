import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { contractAt, dueInvoices, hoursCheckDue, localDay, monthName, reminderDue, report } from './month.js'
import { compact, previousBalance } from './insights.js'
import { identity, jira, worklogs } from './jira.js'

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
    if (data.month === month && !available) return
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
      await commit({ hoursNotified: today })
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
  const hoursError = useHoursReminder(data, today, tag, commit, available)

  const check = useEffectEvent(async () => {
    const now = Date.now()
    const date = localDay(now)
    if (date !== today) return setToday(date)
    if (busy.current || !reminderDue(data, due, now) || window.Notification?.permission !== 'granted') return

    busy.current = true
    try {
      // Reserve today's reminder in the encrypted profile. A stale tab cannot claim it.
      await commit({ notified: date })
      try {
        desktop.current = await notify(tag, `Please issue your invoice${due.length > 1 ? 's' : ''} for ${due.map(monthName).join(', ')}.`)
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
  }, [today, data.reminders, data.issued, data.marks, data.contracts])

  const active = data.reminders && due.length > 0
  useEffect(() => {
    if (active || !data.notified) return
    desktop.current?.close()
    navigator.serviceWorker?.getRegistration()
      .then(worker => worker?.getNotifications?.({ tag }))
      .then(list => list?.forEach(notification => notification.close()))
      .catch(() => {})
  }, [active, data.notified, tag])

  return { today, due, error: hoursError || (active ? error : '') }
}

export function InvoiceIssued({ data, commit, issueDate, changedInvoice = false }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { month, issued = {} } = data
  async function toggle(event) {
    setBusy(true)
    setError('')
    const checked = event.target.checked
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
      <input type="checkbox" checked={!!issued[month] && !changedInvoice} disabled={busy || !/^20\d\d-\d\d-\d\d$/.test(issueDate)} onChange={toggle} />
      {changedInvoice ? 'Corrected invoice issued' : 'Invoice issued'}<span className="sr"> for {monthName(month)}</span>
    </label>
    <p role="alert">{error}</p>
  </>
}

export function ReminderSettings({ enabled, commit, hours = false }) {
  const [permission, setPermission] = useState(window.Notification?.permission)
  const [error, setError] = useState('')
  const on = !!enabled && window.Notification?.permission === 'granted'
  const title = hours ? 'Missing hours reminders' : 'Invoice reminders'
  async function toggle() {
    setError('')
    try {
      if (!on && Notification.permission !== 'granted') {
        const result = await Notification.requestPermission()
        setPermission(result)
        if (result !== 'granted') return
      }
      await commit({ [hours ? 'hoursReminders' : 'reminders']: !on })
    } catch (e) { setError(e.message) }
  }
  return <section className="preference reminders">
    <div>
      <b>{title}</b>
      <small>{hours ? 'Daily at 09:00 from the third-to-last workday if you’re short on hours through yesterday.' :
        'Daily at 09:00 from your last workday until you mark the invoice as issued.'}</small>
    </div>
    {!permission ? <small>This browser doesn’t support notifications.</small>
      : permission === 'denied' ? <small>Notifications blocked. Allow them in your browser’s site settings.</small>
        : <button type="button" role="switch" aria-label={title} aria-checked={on} onClick={toggle}>{on ? 'On' : 'Off'}</button>}
    <p role="alert">{error}</p>
  </section>
}
