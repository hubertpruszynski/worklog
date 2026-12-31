import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { shift } from './month.js'

const phone = window.matchMedia('(max-width: 730px)')
const mobilePages = ['planner', 'summary', 'settings']
function watchPhone(change) {
  phone.addEventListener('change', change)
  return () => phone.removeEventListener('change', change)
}

export function useNavigation({ month, currentMonth, commit, setError }) {
  const navigation = useRef({})
  const [dialog, setOverlay] = useState(() => {
    const view = window.history.state?.worklog
    return phone.matches && mobilePages.includes(view) ? { view, page: true } : null
  })
  // Keep the same component tree while the device rotates or the window resizes.
  function setDialog(next) {
    setOverlay(next && { ...next, page: mobilePages.includes(next.view) && (phone.matches || !!dialog?.page) })
  }
  const [todayView, setTodayView] = useState(() => phone.matches && window.history.state?.worklog === 'today')
  const [picked, setPicked] = useState('')
  const focusPicked = useRef(false)
  const [expanded, setExpanded] = useState(false)
  const [search, setSearch] = useState(false)
  const [full, setFull] = useState(false)
  const [direction, setDirection] = useState('')
  const onToday = todayView && currentMonth === month
  const mobile = useSyncExternalStore(watchPhone, () => phone.matches)
  const page = dialog?.page ? dialog.view : null
  const showDock = mobile || !!page
  const destination = page || (onToday ? 'today' : 'calendar')
  function navigate(action) {
    if (navigation.current.confirmLeave) navigation.current.confirmLeave(action)
    else action()
  }
  const close = () => setDialog(null)
  function choose(date, focus = false) {
    focusPicked.current = focus
    setPicked(date)
    commit(current => ({ selected: { ...current.selected, [date.slice(0, 7)]: date } })).catch(e => setError(e))
  }
  function go(date) {
    setTodayView(false)
    close()
    setExpanded(false)
    choose(date, true)
    select(date.slice(0, 7))
  }
  useLayoutEffect(() => {
    if (!focusPicked.current || !picked.startsWith(month)) return
    focusPicked.current = false
    const day = document.querySelector('#days button[aria-pressed=true]')
    day?.focus({ preventScroll: true })
    day?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [picked, month, destination])
  async function select(next, summary = false) {
    setError('')
    try {
      if (next !== month) {
        setTodayView(false)
        setDirection(next > month ? 'forward' : 'back')
        setSearch(false)
        setPicked(previous => previous.startsWith(next) ? previous : '')
        await commit({ month: next })
      }
      if (summary) setDialog({ view: 'summary' })
    }
    catch (e) { setError(e) }
  }
  async function showToday() {
    setFull(false)
    setSearch(false)
    await select(currentMonth)
    close()
    setTodayView(true)
  }
  function calendar() {
    close()
    setTodayView(false)
    setFull(false)
  }
  const restorePage = useEffectEvent(() => {
    const view = window.history.state?.worklog
    if (navigation.current.confirmLeave && view !== destination) {
      // Back already moved the history pointer. Keep the draft's page until confirmed.
      window.history.pushState({ worklog: destination }, '')
      navigate(() => window.history.back())
      return
    }
    if (view === 'today') showToday()
    else if (mobilePages.includes(view)) setDialog({ view })
    else calendar()
  })
  useEffect(() => {
    if (!showDock) return
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    window.addEventListener('popstate', restorePage)
    return () => {
      window.history.scrollRestoration = previous
      window.removeEventListener('popstate', restorePage)
    }
  }, [showDock])
  useLayoutEffect(() => setExpanded(false), [destination, month])
  useLayoutEffect(() => {
    if (!showDock || (dialog && !page)) return
    const stack = window.history
    if ((stack.state?.worklog ?? 'calendar') !== destination) {
      stack.pushState({ worklog: destination }, '')
    }
    const memory = navigation.current
    const key = `${destination}:${month}`
    window.scrollTo(0, memory[key] || 0)
    document.getElementById('pageTitle')?.focus({ preventScroll: true })
    const screen = document.querySelector('.mobilePage, #workspace')
    if (screen && memory.previous && memory.previous !== destination && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const order = ['calendar', 'today', 'planner', 'summary', 'settings']
      const x = order.indexOf(destination) > order.indexOf(memory.previous) ? 14 : -14
      screen.animate([{ opacity: .65, transform: `translateX(${x}px)` }, { opacity: 1, transform: 'none' }], { duration: 185, easing: 'ease-out' })
    }
    memory.previous = destination
    function saveScroll() { memory[key] = window.scrollY }
    if (page) return
    window.addEventListener('scroll', saveScroll)
    return () => window.removeEventListener('scroll', saveScroll)
  }, [showDock, destination])
  const pageBack = page && (() => window.history.back())
  useEffect(() => {
    const url = new URL(location.href)
    const view = url.searchParams.get('open')
    if (!view) return
    url.searchParams.delete('open')
    window.history.replaceState(null, '', url)
    if (view === 'today') showToday()
    if (view === 'planner' || view === 'summary') setDialog({ view })
  }, [])
  function move(offset) {
    const next = shift(`${month}-01`, 0, offset).slice(0, 7)
    if (next >= '2000-01' && next <= '2099-12') select(next)
  }
  return { navigation, navigate, dialog, setDialog, setTodayView, picked, expanded, setExpanded, search, setSearch,
    full, setFull, direction, onToday, mobile, page, showDock, destination, close, choose, go,
    select, showToday, calendar, pageBack, move }
}
