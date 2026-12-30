import { Button } from '@/components/ui/button'
import { TripWeather } from './TripWeather.jsx'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { CalendarKey } from './CalendarKey.jsx'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { useEffect, useMemo, useRef, useState } from 'react'
import { calendar, isSaturdayOff, leaveBalance, localDay, markLabel, monthName, rangeDays, shortDate, shift } from './month.js'
import { annualPlan, applyYear, availableDaysOff, calendarEvent, carriedLeave, coversSeason, extendBreaks, movedBreak, resumeDraft, saturdayHolidays, seasonTargets, selectedBreaks, yearPlans } from './planner.js'
import { regions } from './holidays.js'
import { useHolidays } from './Holidays.jsx'
import { Confirm, Form, Icon, downloadFile } from './ui.jsx'
import { spanLabel, dateList, dateTone, weekendHints } from './plannerLabels.js'

function planTotals(days, paid) {
  return `${days} ${days === 1 ? 'day' : 'days'} off · ${paid} to book`
}

export function SaturdayHint({ dates, marks, show }) {
  const months = new Map(dates.map(date => [date.slice(0, 7), date]))
  for (const year of new Set(dates.map(d => d.slice(0, 4)))) {
    for (const h of saturdayHolidays(marks, year)) {
      const date = months.get(h.date.slice(0, 7))
      if (date && !h.taken) return <Button type="button" className="plain saturdayHint"
        onClick={() => show({ date, holiday: h.date })}>
        Save a leave day with {shortDate(h.date)} <Icon name="right" />
      </Button>
    }
  }
}

function YearGrid({ year, today, marks, periods, paid, days, off, toggle, excess, preview, confirming, logged, options, relocate, moving, setMoving, showSaturday }) {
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
  const weekends = useMemo(() => weekendHints(marks, year, today), [year, today, marks])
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
  return <div className="annualGrid" role="group" aria-label="Select paid leave dates" onKeyDown={navigate}
    onPointerDown={start} onPointerMove={move} onPointerUp={finish}
    onPointerCancel={() => { startDay.current = ''; setDrag(null) }}>
    <div className="mobilePlanTools">
      <Button className="reviewYear" onClick={() => document.getElementById('planTotals').focus()}>
        {moving ? 'Pick new start' : anchor ? `From ${shortDate(anchor)} · pick end` : range ? 'Pick start date' :
          excess > 0 ? `${excess} over budget` : days.size ? `${paid.size} leave · ${days.size} off` : 'No dates to book'} <span>Review ↑</span>
      </Button>
      <Button aria-pressed={range} onClick={() => { setMoving(''); setRange(!range && !moving); setAnchor('') }}>{range || moving ? 'Cancel' : 'Range'}</Button>
    </div>
    {Array.from({ length: 12 }, (_, i) => {
      const m = `${year}-${String(i + 1).padStart(2, '0')}`
      const month = calendar(m)
      const available = d => off[d.date] || (d.date >= today && d.regular && !marks[d.date])
      const first = month.find(available)
      return <div key={m}>
        <b>{monthName(m).split(' ')[0]}</b>
        <div>{['M','T','W','T','F','S','S'].map((d,i) => <span key={i}>{d}</span>)}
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
            const label = [date, confirmed && 'Confirmed', markLabel(off[date]) || markLabel(kind), holiday, school, weekend,
              conflict && 'Work already logged',
              confirming?.has(date) ? 'Leave to confirm' : planned ? 'Planned leave' : suggested && 'Suggested break'].filter(Boolean).join(' · ')
            const style = [tone, school && tone !== 'schoolDay' && 'schoolOverlap',
              paid.has(date) && 'book', confirming?.has(date) && 'confirmDay',
              conflict && 'planConflict', (dragging || anchor === date) && 'dragDay',
              suggested && tone !== 'previewLeave' && 'previewBreak'].filter(Boolean).join(' ')
            if (confirmed) return <Popover key={date}>
              <PopoverTrigger asChild>
                <Button className={style} aria-label={label} title={label}>{+date.slice(-2)}</Button>
              </PopoverTrigger>
              <PopoverContent className="confirmedDetail">
                <b>{shortDate(date)} · Confirmed</b>
                <p>{markLabel(kind)}</p>
                {school && <small>{school}</small>}
                {isSaturdayOff(kind) && <Button className="plain" onClick={() => showSaturday({ holiday: kind.slice(4) })}>
                  Saturday details <Icon name="right" />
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

export function Annual({ year, data, today, commit, done, showSaturday, plans, confirmLeave, openYear }) {
  const [saved] = useState(plans[year])
  const [initial] = useState(() => resumeDraft(saved, data.planDrafts?.[year]))
  const left = leaveBalance(data.marks, data.allowances, String(year)).left
  const [pool, setPool] = useState(String(Math.max(0, Math.min(initial?.pool ?? 366, left ?? initial?.pool ?? 20))))
  const [reserve, setReserve] = useState(String(initial?.reserve ?? 0))
  const [minimum, setMinimum] = useState(initial?.minimum ?? 4)
  const [region, setRegion] = useState(initial?.region ?? data.region ?? '')
  const [summer, setSummer] = useState(initial?.summer ?? '')
  const [selection, select] = useState(initial?.dates ?? [])
  const [suggesting, setSuggesting] = useState(false)
  const [highlight, setHighlight] = useState('')
  const [hovered, setHovered] = useState('')
  const [extras, setExtras] = useState(initial?.off ?? {})
  const [moving, setMoving] = useState('')
  function relocate(proposal) {
    if (!proposal) return setError('Choose an open period in this year without overlapping booked or planned days.')
    setError('')
    select(proposal.selection)
    showSuggestions(false)
  }
  const off = useMemo(() => availableDaysOff(data.marks, today, extras), [data.marks, today, extras])
  const offDates = Object.keys(off)
  const swaps = offDates.filter(date => isSaturdayOff(off[date]))
  const [error, setError] = useState('')
  const { periods, feed } = useHolidays(data, year, year, region)
  const winter = periods.find(p => p.kind === 'winter' && p.first)
  const valid = [pool, reserve].every(v => v !== '' && Number.isInteger(+v) && +v >= 0) &&
    +pool <= Math.max(0, left ?? 366) && +reserve <= +pool
  const options = useMemo(() => selectedBreaks(data.marks, today, year, selection, off), [data.marks, today, year, selection, off])
  const dates = useMemo(() => options.flatMap(o => o.dates), [options])
  const suggestions = useMemo(() => suggesting && valid
    ? annualPlan({ ...data, marks: { ...data.marks, ...off } }, today, year, +pool, +reserve, minimum, region, summer, feed, dates)
    : [], [data.marks, data.allowances, data.schoolOverrides, today, year, pool, reserve, minimum, region, summer, feed, valid, suggesting, dates, off])
  const active = hovered || highlight
  const preview = suggestions.find(o => o.first === active)
  const confirming = !suggesting && active
    ? new Set(active === 'all' ? dates : options.find(o => o.first === active)?.dates) : null
  const suggestedDays = suggestions.flatMap(o => o.dates)
  const targets = suggesting && valid ? seasonTargets(year, periods, summer, minimum, today, { ...data.marks, ...off }, dates) : []
  const missing = targets.filter(t => !suggestions.some(o => coversSeason(o, t, minimum)))
  const days = new Set(options.flatMap(o => rangeDays(o.first, o.last).map(d => d.date)))
  const paid = new Set(dates)
  const carry = carriedLeave(data, today)
  const plan = { dates, pool: +pool, reserve: +reserve, minimum, region, summer, off }
  const unchanged = saved && Object.keys(plan).every(k => JSON.stringify(saved[k] ?? (k === 'off' ? {} : undefined)) === JSON.stringify(plan[k]))
  const excess = dates.length + +reserve - +pool
  const logged = useMemo(() => Object.assign({}, ...Object.entries(data.history ?? {})
    .filter(([month, row]) => month.startsWith(String(year)) && !row.stale).map(([,row]) => row.daily)), [data.history, year])
  const conflicts = [...dates, ...swaps].filter(date => logged[date])
  const extra = useMemo(() => valid && excess < 0 && !suggesting &&
    extendBreaks(options, data.marks, today, year, off, logged)[0], [options, data.marks, today, year, off, logged, valid, excess, suggesting])
  const draft = JSON.stringify({ dates: selection, off: extras, pool, reserve, minimum, region, summer })
  const previous = useRef(draft)
  useEffect(() => {
    if (previous.current === draft) return
    previous.current = draft
    const removedOff = Object.fromEntries(Object.entries(saved?.off ?? {}).filter(([d]) => !extras[d]))
    const next = unchanged ? null :
      { dates: selection, base: saved?.dates ?? [], removedOff, pool, reserve, minimum, region, summer }
    commit(current => ({ planDrafts: { ...current.planDrafts, [year]: next } }), true)
      .catch(() => setError('Could not keep this draft. Save the plan before leaving.'))
  }, [draft])
  const ready = valid && (dates.length > 0 || swaps.length > 0) && excess <= 0
  const excluded = selection.length - dates.length + Object.keys(extras).length - offDates.length
  function previewEvents(key) {
    return {
      onPointerEnter: e => { if (e.pointerType === 'mouse') setHovered(key) },
      onPointerLeave: () => setHovered(''),
      onFocus: () => { setHovered(''); setHighlight(key) },
      onBlur: e => { if (!e.currentTarget.contains(e.relatedTarget)) setHighlight('') }
    }
  }
  function showSuggestions(show) {
    setHighlight('')
    setHovered('')
    setSuggesting(show)
  }
  function accept(newDates) {
    select([...dates, ...newDates])
    showSuggestions(false)
  }
  function toggle(date, end) {
    setError('')
    if (date !== end) {
      const [first, last] = [date, end].sort()
      const next = new Set(dates)
      for (const day of rangeDays(first, last)) {
        if (!day.regular || data.marks[day.date] || off[day.date]) continue
        if (paid.has(date)) next.delete(day.date)
        else next.add(day.date)
      }
      select([...next].sort())
      return
    }
    if (off[date]) {
      const next = { ...off }
      delete next[date]
      setExtras(next)
      select(dates)
      return
    }
    select(paid.has(date) ? dates.filter(d => d !== date) : [...dates, date])
  }
  async function save() {
    setError('')
    try {
      await commit(current => {
        const latest = yearPlans(current)
        if (JSON.stringify(latest[year]) !== JSON.stringify(saved)) throw new Error('This saved plan changed. Open it again.')
        if (days.size) latest[year] = plan
        else delete latest[year]
        return { plans: [], yearPlans: latest, planDrafts: { ...current.planDrafts, [year]: null } }
      })
    } catch (e) { setError(e.message) }
  }
  async function apply({ approved }) {
    await commit(current => ({ ...applyYear(current, localDay(), year, plan, !!approved),
      planDrafts: { ...current.planDrafts, [year]: null } }))
    done()
  }
  return <>
    <div className="yearToolbar">
      <div className="row periodNav">
        <NativeSelect aria-label="Plan year" value={year} onChange={e => openYear(+e.target.value)}>
          {Array.from({ length: 2100 - +today.slice(0, 4) }, (_, i) => +today.slice(0, 4) + i).map(y =>
            <option key={y} value={y}>{y}{y !== year && plans[y] ? ' · Saved' : ''}</option>)}
        </NativeSelect>
        <Button aria-label="Previous year" disabled={year <= +today.slice(0, 4)} onClick={() => openYear(year - 1)}><Icon name="left" /></Button>
        <Button aria-label="Next year" disabled={year >= 2099} onClick={() => openYear(year + 1)}><Icon name="right" /></Button>
      </div>
    <div className="annualFields">
      <label>Available days<Input aria-label="Available days" type="number" min="0" max={Math.max(0, left ?? 366)} value={pool} onChange={e => setPool(e.target.value)} /></label>
      <label>Keep in reserve<Input type="number" min="0" max={pool} value={reserve} onChange={e => setReserve(e.target.value)} /></label>
      {suggesting && <><label>Shortest break<NativeSelect value={minimum} onChange={e => setMinimum(+e.target.value)}>
        {[3, 4, 5, 7, 9, 14].map(n => <option value={n} key={n}>{n} days</option>)}</NativeSelect></label>
      <label>Winter break<NativeSelect value={region} onChange={e => setRegion(e.target.value)}>
        <option value="">No preference</option>{regions.map(r => <option key={r}>{r}</option>)}</NativeSelect></label>
      <label>Summer holiday<NativeSelect value={summer} onChange={e => setSummer(e.target.value)}>
        <option value="">School holidays</option>
        <option value="any">No preference</option>
        {['06','07','08','09'].map(m => <option key={m} value={m}>{monthName(`${year}-${m}`).split(' ')[0]}</option>)}
      </NativeSelect></label></>}
    </div>
      <Button className="toggleSuggest" aria-expanded={suggesting} aria-controls={suggesting ? 'suggestions' : undefined}
        onClick={() => showSuggestions(!suggesting)}>{suggesting ? 'Back to plan' : 'Suggest'}</Button>
    </div>
    <CalendarKey className="yearKey" />
    {carry && year === +today.slice(0, 4) && <small className="Short">{carry.left} carried days still unplanned by {shortDate(carry.deadline)}.</small>}
    <div className="annualResult">
        <YearGrid {...{year, today, marks: data.marks, paid, days, off, toggle, excess, periods, preview, confirming, logged, options, relocate, moving, setMoving, showSaturday}} />
        <div className="annualList">
          <h3 role="status" id="planTotals" tabIndex={-1}>{days.size ? planTotals(days.size, dates.length) : 'No dates to book'}</h3>
          {moving && <Button className="plain" onClick={() => setMoving('')}>Pick a new start date · Cancel</Button>}
          <small>{valid && excess <= 0 && `${-excess} available${+reserve ? ` · ${reserve} in reserve` : ''}`}{data.planDrafts?.[year] && !unchanged && ' · Local draft'}</small>
          {conflicts.length > 0 && <small className="danger">Work logged: {dateList(conflicts.sort())}</small>}
          {excluded > 0 && <small className="Short">{excluded} past or unavailable dates excluded.</small>}
          {!valid ? <small role="alert">Use whole days up to {Math.max(0, left ?? 366)}. Reserve cannot exceed available days.</small>
            : excess > 0 ? <small role="alert">Over budget by {excess} {excess === 1 ? 'day' : 'days'} including reserve.</small>
            : null}
          {suggesting ? <div id="suggestions">
            <h4>Suggested breaks</h4>
            <small role="status">{region && !winter && 'Winter dates unavailable. '}
              {suggestions.length ? missing.length
                ? `Could not fit ${minimum} days in ${missing.map(t => t.label.toLowerCase()).join(' or ')}.`
                : 'Preview a break, then add it to your plan.' : valid && (excess >= 0
                ? 'No days left to suggest. Adjust your budget or reserve.' : 'No breaks fit. Try a shorter break.')}</small>
            <div className="proposalList">
              {suggestions.map(o => <div key={o.first} className="proposal" {...previewEvents(o.first)}>
                <Button className="plain previewDates" aria-pressed={preview === o} onClick={e => {
                  setHighlight(o.first)
                  const row = e.currentTarget.parentElement
                  if (matchMedia('(max-width: 840px)').matches) requestAnimationFrame(() => row.scrollIntoView({ block: 'nearest' }))
                }}>
                  <b>{shortDate(o.first)} – {shortDate(o.last)}</b>
                  <small>{o.length} days off · {o.cost} to book</small>
                  {targets.map(t => coversSeason(o, t, minimum) && <small key={t.label}>{t.label}</small>)}
                </Button>
                <Button aria-label={`Apply ${spanLabel(o.first, o.last)}`} onClick={() => accept(o.dates)}>Apply</Button>
                {preview === o && <small className="previewInfo">Add {dateList(o.dates)}</small>}
              </div>)}
            </div>
            {suggestions.length > 1 && <Button className="primary" onClick={() => accept(suggestedDays)}>Apply all · {suggestedDays.length} days</Button>}
          </div> : <>
          <div className="yearActions">
            <Button type="button" className="plain" disabled={!days.size} onClick={() => { setMoving(''); select([]); setExtras({}) }}>Clear</Button>
            {!!options.length && <Button className="plain" onClick={() => downloadFile(`time-off-${year}.ics`,
              new Blob([calendarEvent(options)], { type: 'text/calendar;charset=utf-8' }))}>Export .ics</Button>}
            {unchanged && options.filter(o => o.cost).length > 1 &&
              <Button className="plain" {...previewEvents('all')} onClick={() => confirmLeave(dates[0], dates.at(-1))}>Confirm all leave</Button>}
          </div>
          {extra && <Button className="extendPlan" onClick={() => accept(extra.dates)}>
            Add {shortDate(extra.date)} · {extra.before} → {extra.length} days off
          </Button>}
          <details open={matchMedia('(min-width: 841px)').matches}>
            <summary>Dates to book <Icon name="right" /></summary>
            <div className="bookDates" tabIndex={0} role="region" aria-label="Dates to book">
              {!options.length && <small>Pick dates on the calendar or choose Suggest to explore breaks.</small>}
              {options.map(o => <div className="bookPeriod" key={o.first}><b>{spanLabel(o.first, o.last)}</b>
                <small>{o.length} {o.length === 1 ? 'day' : 'days'} off · {o.cost ? `Book ${dateList(o.dates)}` : 'No paid leave'}</small>
                {swaps.filter(d => d >= o.first && d <= o.last).map(d => <small key={d}>{shortDate(d)}: {markLabel(off[d])}</small>)}
                {o.cost > 0 && <Button className="plain movePeriod" onClick={() => setMoving(o.dates[0])}>Move</Button>}
                <TripWeather option={o} city={data.city} />
                {o.cost > 0 && o.dates.every(d => saved?.dates.includes(d)) &&
                  <Button className="plain confirmDates" {...previewEvents(o.first)} onClick={() => confirmLeave(o.dates[0], o.dates.at(-1))}>Confirm leave <Icon name="right" /></Button>}
              </div>)}
            </div>
          </details>
          {saved && !days.size ? <Confirm action="Remove plan" message={`Remove the saved ${year} plan? Booked leave stays on your calendar.`} onConfirm={save}>
            <Button className="saveYear">Remove plan</Button>
          </Confirm> : <Button type="button" className="saveYear" disabled={!valid || !days.size || unchanged} onClick={save}>
            {unchanged ? 'Plan saved' : saved ? 'Update saved plan' : 'Save plan'}
          </Button>}
          {error && <small role="alert">{error}</small>}
          {ready && <Form key={swaps.join()} action={swaps.length ? 'Book year plan' : `Book ${dates.length} paid ${dates.length === 1 ? 'day' : 'days'}`} submit={apply}>
            {swaps.length > 0 && <label className="issued"><Checkbox name="approved" required />
              I confirmed the settlement period and any leave replacements: {dateList(swaps)}.</label>}
            <SaturdayHint dates={dates} marks={{ ...data.marks, ...off }} show={showSaturday} />
            {[...dates, ...swaps].some(d => data.closing?.[d.slice(0, 7)]?.sent) && <small className="Short">Includes a submitted month.</small>}
          </Form>}
          </>}
        </div>
      </div>
  </>
}
