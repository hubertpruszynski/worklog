import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from './ui.jsx'
import { useLanguage } from './i18n/LanguageProvider.jsx'

export const PageMemory = createContext(null)

export function usePageTab(view, fallback, requested) {
  const memory = useContext(PageMemory)
  const [tab, setTab] = useState(requested ?? memory?.[view]?.tab ?? fallback)
  useLayoutEffect(() => {
    if (!memory) return
    const state = memory[view] ??= { offsets: {} }
    state.tab = tab
    const page = document.querySelector('.mobilePage')
    const scroller = page?.querySelector('.settingsBody, #planner-content [role=tabpanel]:not([hidden])') || page
    if (!scroller) return
    scroller.scrollTop = state.offsets[tab] || 0
    const save = () => { state.offsets[tab] = scroller.scrollTop }
    scroller.addEventListener('scroll', save)
    return () => scroller.removeEventListener('scroll', save)
  }, [tab, memory, view])
  return [tab, setTab]
}

export function PullRefresh({ refresh }) {
  const { t } = useLanguage()
  const [distance, setDistance] = useState(0)
  useEffect(() => {
    if (!refresh) return
    const root = document.getElementById('workspace')
    let start, dy = 0
    function reset() { start = null; dy = 0; setDistance(0) }
    function begin(e) {
      reset()
      if (window.scrollY <= 0 && e.touches.length === 1 && !e.target.closest('input,select,textarea,.entries,.openDay,[data-range]')) start = e.touches[0]
    }
    function drag(e) {
      if (!start) return
      const p = e.touches[0]
      dy = p.clientY - start.clientY
      if (dy < 0 || Math.abs(p.clientX - start.clientX) > Math.max(12, dy) || e.touches.length > 1 || e.defaultPrevented) return reset()
      if (e.cancelable) e.preventDefault()
      setDistance(Math.min(dy, 100))
    }
    function end() {
      if (dy >= 80) refresh()
      reset()
    }
    root.addEventListener('touchstart', begin, { passive: true })
    root.addEventListener('touchmove', drag, { passive: false })
    root.addEventListener('touchend', end)
    root.addEventListener('touchcancel', reset)
    return () => {
      root.removeEventListener('touchstart', begin)
      root.removeEventListener('touchmove', drag)
      root.removeEventListener('touchend', end)
      root.removeEventListener('touchcancel', reset)
    }
  }, [refresh])
  return distance > 8 && <span className="pullRefresh" role="status">{t(distance >= 80 ? 'calendar.release' : 'calendar.pull')}</span>
}

export function useTouchDates(edit, select, expanded, write, planned, confirmLeave, todayView) {
  const { t, shortDate } = useLanguage()
  const table = useRef(null)
  const [menu, setMenu] = useState('')
  const [anchor, setAnchor] = useState('')
  const [last, setLast] = useState('')
  const [firstDate, setFirstDate] = useState('')
  const suppress = useRef(false)
  useEffect(() => {
    const node = table.current
    if (!node) return
    let origin, timer, first, to, holding = false
    function cancel() {
      clearTimeout(timer)
      holding = false
      origin = null
      setLast('')
      setFirstDate('')
    }
    function start(e) {
      cancel()
      suppress.current = false
      first = e.target.closest('[data-date]')?.dataset.date
      if (!first || e.touches.length !== 1 || anchor) return
      origin = e.touches[0]
      to = first
      timer = setTimeout(() => {
        holding = true
        suppress.current = true
        setFirstDate(first)
        setLast(first)
      }, 420)
    }
    function drag(e) {
      if (!origin || e.touches.length !== 1) return cancel()
      const p = e.touches[0]
      if (!holding) {
        if (Math.hypot(p.clientX - origin.clientX, p.clientY - origin.clientY) > 10) cancel()
        return
      }
      if (e.cancelable) e.preventDefault()
      const date = document.elementFromPoint(p.clientX, p.clientY)?.closest('[data-date]')?.dataset.date
      if (date) { to = date; setLast(to) }
    }
    function end(e) {
      if (holding) {
        if (e.cancelable) e.preventDefault()
        if (to === first) setMenu(first)
        else edit(...[first, to].sort())
      }
      cancel()
    }
    node.addEventListener('touchstart', start, { passive: true })
    node.addEventListener('touchmove', drag, { passive: false })
    node.addEventListener('touchend', end, { passive: false })
    node.addEventListener('touchcancel', cancel)
    return () => {
      clearTimeout(timer)
      node.removeEventListener('touchstart', start)
      node.removeEventListener('touchmove', drag)
      node.removeEventListener('touchend', end)
      node.removeEventListener('touchcancel', cancel)
    }
  }, [anchor, expanded, todayView])
  function choose(day, range) {
    if (anchor) {
      edit(...[anchor, day.date].sort())
      setAnchor('')
    } else select(day, range)
  }
  function close() {
    suppress.current = false
    setMenu('')
  }
  const actions = menu && <Dialog view="day-actions" title={shortDate(menu)} close={close}>
    <Button onClick={() => { close(); select({ date: menu }); expanded(true) }}>{t('calendar.viewDay')}</Button>
    <Button onClick={() => { close(); edit(menu) }}>{t('calendar.editDay')}</Button>
    <Button onClick={() => { close(); setAnchor(menu) }}>{t('calendar.selectRange')}</Button>
    {planned(menu)?.kind === 'leave' && <Button onClick={() => { close(); confirmLeave(menu, menu) }}>{t('calendar.confirmLeave')}</Button>}
    {write && <Button onClick={() => { close(); write(menu) }}>{t('calendar.logTime')}</Button>}
  </Dialog>
  const [from, to] = [firstDate, last].sort()
  return { table, choose, actions, suppress, from, to, anchor, cancel: () => setAnchor('') }
}
