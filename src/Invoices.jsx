import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { dueInvoices, localDay, monthName, reminderDue } from './month.js'

export function useInvoices(data, profile, commit) {
  const [today, setToday] = useState(localDay)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const desktop = useRef(null)
  const tag = `worklog:${new URL('.', location.href).pathname}:${profile}`
  const due = dueInvoices(data, today)

  const check = useEffectEvent(async () => {
    const now = Date.now()
    const date = localDay(now)
    if (date !== today) return setToday(date)
    if (busy.current || !reminderDue(data, due, now) || window.Notification?.permission !== 'granted') return

    busy.current = true
    try {
      // Reserve today's reminder in the encrypted profile. A stale tab cannot claim it.
      await commit({ notified: date })
      const options = { tag, renotify: true, body: `Please issue your invoice${due.length > 1 ? 's' : ''} for ${due.map(monthName).join(', ')}.` }
      try {
        const worker = await navigator.serviceWorker?.getRegistration()
        if (worker?.active && worker.showNotification) {
          await worker.showNotification('CO3 Worklog', options)
        } else {
          desktop.current = new Notification('CO3 Worklog', options)
          desktop.current.onclick = () => window.focus()
        }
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

  return { today, due, error: active ? error : '' }
}

export function InvoiceIssued({ data, commit }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { month, issued = {} } = data
  async function toggle(event) {
    setBusy(true)
    setError('')
    try { await commit({ issued: { ...issued, [month]: event.target.checked } }) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <>
    <label className="issued">
      <input type="checkbox" checked={!!issued[month]} disabled={busy} onChange={toggle} />
      Invoice issued<span className="sr"> for {monthName(month)}</span>
    </label>
    <p role="alert">{error}</p>
  </>
}

export function ReminderSettings({ enabled, commit }) {
  const [permission, setPermission] = useState(window.Notification?.permission)
  const [error, setError] = useState('')
  const on = !!enabled && permission === 'granted'
  async function toggle() {
    setError('')
    try {
      if (!on && permission !== 'granted') {
        const result = await Notification.requestPermission()
        setPermission(result)
        if (result !== 'granted') return
      }
      await commit({ reminders: !on })
    } catch (e) { setError(e.message) }
  }
  return <section className="preference reminders">
    <div>
      <b>Invoice reminders</b>
      <small>Daily from 09:00 Warsaw time, starting on your last working day. Keep Worklog open and unlocked.</small>
    </div>
    {!permission ? <small>This browser doesn’t support notifications.</small>
      : permission === 'denied' ? <small>Notifications blocked. Allow them in your browser’s site settings.</small>
        : <button type="button" role="switch" aria-label="Invoice reminders" aria-checked={on} onClick={toggle}>{on ? 'On' : 'Off'}</button>}
    <p role="alert">{error}</p>
  </section>
}
