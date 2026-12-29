import { useEffect, useRef, useState } from 'react'

const interval = 4 * 60 * 60 * 1000

export function useUpdates() {
  const [worker, setWorker] = useState(null)
  const [status, setStatus] = useState('idle')
  const check = useRef(null)

  useEffect(() => {
    if (!import.meta.env.PROD) return
    const sw = navigator.serviceWorker
    let registration, timer, lastCheck = Date.now(), busy = false
    let controller = sw?.controller
    function changed() {
      if (controller) location.reload()
      controller = sw.controller
    }
    function inspect(event) {
      if (event?.target.state === 'redundant') {
        setStatus('failed')
      } else if (registration.active && registration.waiting) {
        setWorker(registration.waiting)
        setStatus('ready')
      } else if (registration.installing) {
        setStatus('checking')
        registration.installing.addEventListener('statechange', inspect, { once: true })
      } else {
        setStatus(busy ? 'current' : 'automatic')
      }
    }
    async function run() {
      if (busy || registration.installing || registration.waiting) return
      if (!navigator.onLine) {
        lastCheck = 0
        return setStatus('offline')
      }
      busy = true
      lastCheck = Date.now()
      setStatus('checking')
      try {
        await registration.update()
        inspect()
      } catch {
        setStatus('failed')
      } finally {
        busy = false
        schedule()
      }
    }
    function schedule() {
      clearTimeout(timer)
      const delay = lastCheck + interval - Date.now()
      if (delay > 0) timer = setTimeout(schedule, delay)
      else if (navigator.onLine) run()
    }
    async function start() {
      sw.addEventListener('controllerchange', changed)
      registration = await sw.register('./sw.js', { updateViaCache: 'none' })
      registration.addEventListener('updatefound', inspect)
      check.current = run
      inspect()
      schedule()
      window.addEventListener('focus', schedule)
      window.addEventListener('online', schedule)
      document.addEventListener('visibilitychange', schedule)
    }
    start().catch(() => setStatus('unavailable'))
    return () => {
      clearTimeout(timer)
      registration?.removeEventListener('updatefound', inspect)
      sw?.removeEventListener('controllerchange', changed)
      window.removeEventListener('focus', schedule)
      window.removeEventListener('online', schedule)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [])

  return { worker, status, check: () => check.current?.() }
}
