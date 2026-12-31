import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { useEffect, useMemo, useRef, useState } from 'react'
import { calendar, isSaturdayOff, shift } from './month.js'
import { movedBreak } from './planner.js'
import { Icon } from './ui.jsx'
import { dateTone } from './plannerLabels.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'

export function YearGrid({ year, today, marks, periods, paid, days, off, toggle, excess, preview, confirming, logged, options, relocate, moving, setMoving, showSaturday }) {
  const { t, monthName, shortDate, spanLabel, weekday, weekendHints, markLabel, holidayName } = useLanguage()
  const headers = Array.from({ length: 7 }, (_, i) => weekday(`2024-01-0${i + 1}`)[0].toUpperCase())
  const [drag, setDrag] = useState(null)
  const startDay = useRef('')
  const [anchor, setAnchor] = useState('')
  const [range, setRange] = useState(false)
  useEffect(() => {
    if (moving) {
      setAnchor('')
      setRange(false)
      document.querySelector(`[data-pick="${moving}"]`)?.focus()
    }
  }, [moving])
  const movingFrom = moving || (drag && paid.has(drag.first) ? drag.first : '')
  const proposed = movingFrom && drag && movedBreak(options, movingFrom, drag.last, today, marks, off)
  const suppress = useRef(false)
  function start(e) {
    const first = e.target.dataset.pick
    suppress.current = false
    if (range || moving || !first || (e.pointerType !== 'mouse' && !paid.has(first)) || e.button !== 0 || off[first]) return
    startDay.current = first
  }
  function move(e) {
    const first = startDay.current
    if (!first || e.buttons !== 1) return
    const last = document.elementFromPoint(e.clientX, e.clientY)?.dataset.pick || ''
    if (last === (drag?.last ?? first)) return
    if (!drag) e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ first, last })
  }
  function finish() {
    startDay.current = ''
    if (drag && drag.last && drag.last !== drag.first) {
      if (movingFrom) relocate(proposed)
      else toggle(drag.first, drag.last)
    }
    suppress.current = !!drag
    setDrag(null)
  }
  function pick(date) {
    if (suppress.current) { suppress.current = false; return }
    if (moving) {
      relocate(movedBreak(options, moving, date, today, marks, off))
      setMoving('')
      return
    }
    if (range && !anchor) return setAnchor(date)
    toggle(anchor || date, date)
    setRange(false)
    setAnchor('')
  }
  const weekends = useMemo(() => weekendHints(marks, year, today), [year, today, marks, weekendHints])
  function navigate(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[event.key]
    if (!step || !event.target.dataset.pick) return
    event.preventDefault()
    let next = shift(event.target.dataset.pick, step)
    while (next.startsWith(String(year))) {
      const target = event.currentTarget.querySelector(`[data-pick="${next}"]`)
      if (target) return target.focus()
      next = shift(next, step)
    }
  }
  return <div className="annualGrid" role="group" aria-label={t('planner.selectDates')} onKeyDown={navigate}
    onPointerDown={start} onPointerMove={move} onPointerUp={finish}
    onPointerCancel={() => { startDay.current = ''; setDrag(null) }}>
    <div className="mobilePlanTools">
      <Button className="reviewYear" onClick={() => document.getElementById('planTotals').focus()}>
        {moving ? t('planner.newStart') : anchor ? t('planner.pickEnd', { date: shortDate(anchor) }) : range ? t('planner.pickStart') :
          excess > 0 ? t('planner.excess', { count: excess }) : days.size ? t('planner.mobileTotal', { paid: paid.size, days: days.size }) : t('planner.noDates')} <span>{t('planner.review')} ↑</span>
      </Button>
      <Button aria-pressed={range} onClick={() => { setMoving(''); setRange(!range && !moving); setAnchor('') }}>{range || moving ? t('common.cancel') : t('planner.range')}</Button>
    </div>
    {Array.from({ length: 12 }, (_, i) => {
      const m = `${year}-${String(i + 1).padStart(2, '0')}`
      const month = calendar(m)
      const available = d => off[d.date] || (d.date >= today && d.regular && !marks[d.date])
      const first = month.find(available)
      return <div key={m}>
        <b>{monthName(m).split(' ')[0]}</b>
        <div>{headers.map((d,i) => <span key={i}>{d}</span>)}
          {Array.from({ length: (month[0].weekday + 6) % 7 }, (_, i) => <span key={i} />)}
          {month.map(day => {
            const { date, holiday } = day
            const school = periods.find(p => date >= p.first && date <= p.last)?.label
            const weekend = weekends.get(date)
            const suggested = preview && date >= preview.first && date <= preview.last
            const conflict = logged[date] && (paid.has(date) || isSaturdayOff(off[date]))
            const dragging = movingFrom ? proposed?.dates?.includes(date) || date === moving :
              drag?.last && available(day) && !off[date] && (drag.first <= date && date <= drag.last || drag.last <= date && date <= drag.first)
            const kind = marks[date]
            const planned = paid.has(date) || !!off[date]
            const tone = dateTone(day, kind, weekend, school, planned, suggested && preview.dates.includes(date))
            const confirmed = tone === 'confirmedOff'
            const label = [spanLabel(date, date), confirmed && t('planner.confirmed'), markLabel(off[date]) || markLabel(kind), holidayName(holiday), school, weekend,
              conflict && t('planner.logged'),
              confirming?.has(date) ? t('planner.toConfirm') : planned ? t('planner.planned') : suggested && t('planner.suggested')].filter(Boolean).join(' · ')
            const style = [tone, school && tone !== 'schoolDay' && 'schoolOverlap',
              paid.has(date) && 'book', confirming?.has(date) && 'confirmDay',
              conflict && 'planConflict', (dragging || anchor === date) && 'dragDay',
              suggested && tone !== 'previewLeave' && 'previewBreak'].filter(Boolean).join(' ')
            if (confirmed) return <Popover key={date}>
              <PopoverTrigger asChild>
                <Button className={style} aria-label={label} title={label}>{+date.slice(-2)}</Button>
              </PopoverTrigger>
              <PopoverContent className="confirmedDetail">
                <b>{shortDate(date)} · {t('planner.confirmed')}</b>
                <p>{markLabel(kind)}</p>
                {school && <small>{school}</small>}
                {isSaturdayOff(kind) && <Button className="plain" onClick={() => showSaturday({ holiday: kind.slice(4) })}>
                  {t('planner.saturdayDetails')} <Icon name="right" />
                </Button>}
              </PopoverContent>
            </Popover>
            return available(day)
              ? <Button key={date} data-pick={date} tabIndex={day === first ? 0 : -1} aria-label={label} title={label}
                  aria-pressed={paid.has(date) || !!off[date]} className={style} onClick={() => pick(date)}>{+date.slice(-2)}</Button>
              : <span key={date} title={label} className={style}>{+date.slice(-2)}{tone && <span className="sr"> · {label}</span>}</span>
          })}
        </div>
      </div>
    })}
  </div>
}
