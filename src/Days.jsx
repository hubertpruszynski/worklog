import { Button } from '@/components/ui/button'
import { useTouchDates } from './Mobile.jsx'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { duration, elapsed, isSaturdayOff, labels, markLabel, shortDate } from './month.js'
import { yearPlans } from './planner.js'
import { Dialog, Icon } from './ui.jsx'
import { dateTone, spanLabel, weekendHints } from './plannerLabels.js'
import { CalendarKey } from './CalendarKey.jsx'
import { useHolidays } from './Holidays.jsx'
import { DayCard } from './DayCard.jsx'
import { dailyPace, finishTime } from './trends.js'
import { analyze, balance, compact, matches, spaces, weeks as weekTotals } from './insights.js'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function Review({ result, selected, select, period, known, sync }) {
  const { required, due, deficit, issues, missing, short, conflicts } = result
  const context = period && <b className="period">{period}</b>
  if (!known || (!issues.length && !deficit)) {
    const neutral = !known || !due
    let message
    if (!known) message = sync === 'loading' ? 'Checking daily hours…' : 'Refresh Jira to check daily hours.'
    else if (!due) message = required ? 'No hours due yet' : 'No hours required'
    else message = period ? 'Monthly target met' : `On track · ${compact(due)} planned through yesterday`
    return <div className={`reviewLine ${neutral ? 'unknown' : ''}`}>
      {!neutral && <Icon name="check" />}
      <div>{context}{message}</div>
    </div>
  }
  const next = issues[(issues.indexOf(selected) + 1) % issues.length]
  const count = (n, label) => n && `${n} ${label}${n === 1 ? '' : 's'}`
  const counts = [count(missing.length, 'missing day'), count(short.length, 'short day'),
    count(conflicts.length, 'leave conflict')].filter(Boolean)
  return <div className={`reviewLine ${missing.length ? 'Missing' : 'Short'}`}>
    <Icon name="alert" />
    <div>{context}<b>{deficit ? `${compact(deficit)} to log` : 'Work on leave'}</b>
      <span>{deficit && !period ? `${compact(due)} through yesterday · ` : ''}{counts.join(' · ') || 'Previous month shortfall'}</span>
    </div>
    {next && next !== selected && <Button className="plain" onClick={() => select(next)} aria-label={`Review ${shortDate(next.date)}`}>
      {shortDate(next.date)} <Icon name="right" />
    </Button>}
  </div>
}

function dayCaption({ date, target, label, gap, holiday, kind }, status) {
  if (status === 'Short') return `${duration(gap).replace(/^0/, '')} short`
  if (status === 'Missing') return 'Missing'
  if (status === 'On leave') return 'Work on leave'
  if (target || label === 'Weekend') return ''
  if (isSaturdayOff(kind)) return `For Sat ${kind.slice(4, 11) === date.slice(0, 7) ? Number(kind.slice(-2)) : shortDate(kind.slice(4))}`
  if (label === labels.holiday) return 'Holiday'
  if (holiday) return holiday === 'Second Day of Christmas' ? 'Boxing Day' : holiday
  return label === labels.lieu || label.startsWith('Day off for ') ? 'Time off' : label
}

function Day({ day, known, today, selected, select, edit, dim, school, planned, tone, weekend }) {
  const { date, label, seconds, target, gap } = day
  const status = known ? day.status : 'Unavailable'
  const note = status === 'Short' ? `${compact(gap)} short` : status === 'On leave' ? 'Work on leave' : !target || !known || status === 'Today' ? label : status
  const warning = known && (gap || status === 'On leave')
  const title = [shortDate(date), label, known ? elapsed(seconds) : 'No data', label !== note && note, school, weekend, planned].filter(Boolean).join(', ')
  return <Button className={`day ${status.split(' ')[0]} ${target ? '' : 'off'} ${dim ? 'dim' : ''}`}
    data-date={date} data-planned={planned || undefined} data-saturday-off={isSaturdayOff(day.kind) || undefined}
    aria-pressed={selected} aria-current={date === today ? 'date' : undefined}
    title={`${title}. Double-click to edit.`} aria-label={title} aria-controls="details"
    onClick={event => select(day, event.shiftKey)} onDoubleClick={() => edit(date)}>
    <span className="dayTop"><span className={tone ? tone + (school && tone !== 'schoolDay' ? ' schoolOverlap' : '') : undefined}>{Number(date.slice(-2))}{date === today && <em>Today</em>}</span>
      {warning ? <Icon name="alert" /> : (status === 'Complete' || status === 'Extra') && <Icon name="check" />}
      {!target && !warning && status !== 'Extra' && label !== 'Weekend' && <Icon name="calendar" />}
    </span>
    <span className="dayNote">{dayCaption(day, status) || (planned && 'Planned') || (weekend?.startsWith('Bridge') && 'Bridge day')}</span>
    <strong>{known ? duration(seconds) : '—'}</strong>
  </Button>
}

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' })

function Issue({ log, write }) {
  const [message, setMessage] = useState('')
  async function copy() {
    try { await navigator.clipboard.writeText(log.key); setMessage('Copied') }
    catch { setMessage('Copy unavailable. Select the key.') }
    setTimeout(() => setMessage(''), 2000)
  }
  return <div className="issue">
    <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(log.key)}`}>{log.key}</a>
    <Button className="plain" aria-label={`Copy ${log.key}`} title="Copy issue key" onClick={copy}><Icon name="duplicate" /></Button>
    <small>{clock.format(log.time)}</small>
    {write && <Button className="plain" aria-label={`Edit ${log.key} worklog at ${clock.format(log.time)}`} title="Edit worklog"
      onClick={() => write(log.date, log)}><Icon name="edit" /></Button>}
    {message && <small role="status">{message}</small>}
  </div>
}

function Space({ group, expanded, write }) {
  const { name, total, logs } = group
  const [limit, setLimit] = useState(20)
  return <details open={expanded}>
    <summary><Icon name="right" /><span>{name}</span><b>{compact(total)}</b></summary>
    {logs.slice(0, limit).map((log, i) => <div className="entry" key={log.id ?? i}>
      <Issue log={log} write={write} />
      <b>{compact(log.seconds)}</b><span>{log.summary}</span>
      {log.comment && <span className="comment" dir="auto">{log.comment}</span>}
    </div>)}
    {logs.length > limit && <Button onClick={() => setLimit(limit + 20)}>Show more entries</Button>}
  </details>
}

function Entries({ logs, expandAll, write }) {
  const groups = spaces(logs)
  const [all, setAll] = useState(!!expandAll)
  const list = useRef(null)
  function toggle() {
    for (const element of list.current.querySelectorAll('details')) element.open = !all
    setAll(!all)
  }
  return <div ref={list} className="entries" aria-label="Jira spaces" role="group" onToggle={() => {
    if (list.current) setAll(!list.current.querySelector('details:not([open])'))
  }}>
    {groups.length > 1 && <Button className="plain toggleSpaces" onClick={toggle}>{all ? 'Collapse all' : 'Expand all'}</Button>}
    {groups.map(group => <Space key={group.name} group={group} expanded={expandAll || groups.length === 1} write={write} />)}
  </div>
}

function WeeklyBalance({ week }) {
  if (!week) return <td className="weekly">—</td>
  const ok = week.balance >= 0
  const title = `Through ${shortDate(week.to)}: ${compact(week.total)} logged · ${compact(week.required)} required`
  return <td className="weekly" title={title}>
    <span className={ok ? 'met' : 'Missing'}><Icon name={ok ? 'check' : 'alert'} />{ok ? 'OK' : 'Short'}</span>
    {balance(week.balance)}
  </td>
}

function Details({ day, known, edit, sync, move, last, note, expanded, setExpanded, full, write, school, planned, confirmLeave }) {
  const { date, seconds, logs, label, status, target, gap } = day
  const panel = useRef(null)
  const pending = useDeferredValue(date) !== date || (!known && sync === 'loading')
  const title = `${weekdays[(day.weekday + 6) % 7]}, ${shortDate(date)}`
  useEffect(() => {
    if (!expanded) return
    function keys(e) {
      if (document.querySelector('[data-view=mark], [data-view=worklog]') || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        move(e.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  }, [expanded, move])
  const info = <div role="status" className="dayInfo">
    <span className="sr">{shortDate(date)}: </span>
    {label} · {known ? duration(seconds) : '—'}{target && ' / 08:00'}
    {known && gap > 0 && <b className={status}>{compact(gap)} {status === 'Missing' ? 'missing' : 'short'}</b>}
    {known && status === 'On leave' && <b className="On">Work logged on leave</b>}
    {school && <> · <span className="schoolDay">{school}</span></>}
  </div>
  const empty = pending ? <p className="pending" role="status"><span className="spinner" />Loading entries…</p>
    : !known ? <p>Worklogs unavailable.</p> : !logs.length ? <p>No time logged.</p> : null
  const content = expandAll => <div className="dayScroll">
    {planned && <div className="row plannedInfo">{planned}
      {planned === 'Planned leave' && <Button className="plain" onClick={() => confirmLeave(date, date)}>Confirm leave <Icon name="right" /></Button>}
    </div>}
    {write && <Button className="logTime" onClick={() => write(date)}>Log time</Button>}
    {note && <p className="privateNote"><b>Private note</b> {note}</p>}
    {empty || <Entries key={date} logs={logs} expandAll={expandAll} write={write} />}
  </div>
  return <>
    {!full && <section id="details" ref={panel} className="paper" aria-labelledby="selectedDay">
      <div className="row heading">
        <h2 id="selectedDay">{title}</h2>
        <Button className="plain" data-edit={date} onClick={() => edit(date)}><Icon name="edit" />Edit day</Button>
        <Button className="plain" id="expandDay" aria-label="Expand day" title="Expand day" aria-haspopup="dialog"
          onClick={() => setExpanded(true)}><Icon name="expand" /></Button>
      </div>
      {info}
      {content(false)}
    </section>}
    {expanded && <Dialog view="day" title={`${title}, ${date.slice(0, 4)}`} origin={full ? undefined : panel} close={() => setExpanded(false)}>
      <div className="row dayTools">
        <Button aria-label="Previous day" disabled={date.endsWith('-01')} onClick={() => move(-1)}><Icon name="left" /></Button>
        <Button aria-label="Next day" disabled={last} onClick={() => move(1)}><Icon name="right" /></Button>
        <Button className="plain" onClick={() => edit(date)}><Icon name="edit" />Edit day</Button>
      </div>
      {info}{content(true)}
    </Dialog>}
  </>
}

function Today({ result, today, known, available, data, edit, write, card, planned, confirmLeave, school }) {
  const day = result.days.find(d => d.date === today)
  const pace = available && dailyPace(result, data.history, today)
  return <section className="todayPage">
    <div className="todayHero">
      <div className="row"><h1>Today</h1><span>{weekdays[(day.weekday + 6) % 7]}, {shortDate(today)}</span></div>
      <p>{day.label}{school && ` · ${school}`}</p>
      <div><strong>{known ? compact(day.seconds) : '—'}</strong> {day.target ? 'of 8 h' : 'logged'}</div>
      {day.target && known && <progress aria-label="Daily hours" value={day.seconds} max="28800" />}
      {pace && day.target && !data.display?.hideForecast && <p>{!pace.needed ? 'On track for today' :
        finishTime(pace.needed, today, Date.now()) ? `${compact(pace.needed)} left today at your monthly pace` :
          'Behind pace · check missing hours in the calendar'}</p>}
      {day.status === 'On leave' && <p>Work logged on leave</p>}
    </div>
    <div className="row">
      <Button onClick={() => edit(today)}><Icon name="edit" />Edit day</Button>
      {write && <Button onClick={() => write(today)} className="primary">Log time</Button>}
      {planned === 'Planned leave' && <Button onClick={() => confirmLeave(today, today)}>Confirm leave</Button>}
    </div>
    {planned && <p>{planned}</p>}
    {data.notes?.[today] && <p className="privateNote"><b>Private note</b> {data.notes[today]}</p>}
    {card}
    <section className="paper">
      <h2>Worklogs</h2>
      {day.logs.length ? <Entries logs={day.logs} expandAll write={write} /> : <p>{known ? 'No time logged.' : 'Worklogs unavailable.'}</p>}
    </section>
  </section>
}

export function Days({ result, known, today, todayView, available, period, syncStatus, edit, sync, children, data, choose, search, searchYear, closeSearch, jump, full, moveMonth, write, confirmLeave, direction }) {
  const { days } = result
  const year = data.month.slice(0, 4)
  const plan = yearPlans(data)[year]
  const { school, periods } = useHolidays(data, year)
  const weekends = useMemo(() => weekendHints(data.marks, +year, today), [data.marks, year, today])
  function planned(date) {
    if (!plan) return
    if (plan.dates.includes(date) && !data.marks[date]) return 'Planned leave'
    if (isSaturdayOff(plan.off?.[date])) return `Planned: ${markLabel(plan.off[date])}`
    if (plan.off?.[date] === 'free') return 'Planned break'
  }
  const [date, setDate] = useState(data.selected?.[data.month] || '')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState(false)
  const touchDates = useTouchDates(edit, select, setExpanded, write, planned, confirmLeave, todayView)
  const start = useRef(null)
  function swipe(event) {
    const origin = start.current
    start.current = null
    if (!origin || event.touches.length || touchDates.suppress.current || touchDates.anchor) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - origin.clientX, dy = touch.clientY - origin.clientY
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 2) moveMonth(dx < 0 ? 1 : -1)
  }
  const selected = days.find(d => d.date === date) || (known && result.issues[0])
    || days.find(d => d.date === today) || days.find(d => d.logs.length) || days[0]
  function select(day, range = false, focus = false) {
    if (!day) return
    if (range) {
      const [from, to] = [selected.date, day.date].sort()
      return edit(from, to)
    }
    setDate(day.date)
    choose(day.date)
    if (focus) document.querySelector(`[data-date="${day.date}"]`)?.focus({ preventScroll: true })
    if (full && !focus) setExpanded(true)
    if (!full && window.matchMedia('(max-width: 960px) and (pointer: coarse)').matches) {
      document.getElementById('details').scrollIntoView({ block: 'nearest' })
    }
  }
  function move(n, focus = false) {
    select(days[days.indexOf(selected) + n], false, focus)
  }
  useEffect(() => {
    if (jump?.date && jump.date.startsWith(data.month)) setDate(jump.date)
  }, [jump, data.month])
  useEffect(() => {
    function keys(e) {
      if (todayView || document.querySelector('dialog[open]') || e.target.matches('input, select, textarea') || e.altKey || e.metaKey || e.ctrlKey) return
      const n = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 7, ArrowUp: -7 }[e.key]
      if (n) {
        e.preventDefault()
        move(n, true)
      }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  })
  const duplicates = filter && search ? analyze(days.flatMap(day => day.logs)).duplicates : []
  const found = search ? days.map(day => matches(day, query, filter, duplicates)) : []
  const count = found.filter(value => value != null).length
  const total = found.reduce((sum, n) => sum + n, 0)
  const offset = (days[0].weekday + 6) % 7
  const weeks = Math.ceil((offset + days.length) / 7)
  const weekly = !data.display?.hideWeekly
  const totals = weekly && known ? weekTotals(days, today) : []
  const sections = {
    c: !full && !data.display?.hideDayCard && <DayCard key="card" date={todayView ? today : selected.date} today={today} city={data.city}
      display={data.display} dates={data.personalDates} />,
    d: <Details key="details" day={selected} known={known} edit={edit} sync={sync} move={move} last={selected === days.at(-1)} note={data.notes?.[selected.date]}
      school={school(selected.date)} planned={planned(selected.date)} {...{ full, expanded, setExpanded, write, confirmLeave }} />,
    t: !full && children
  }
  const order = data.display?.order
  if (todayView) return <><div className="calendarContext">{syncStatus}</div>
    <Today {...{ today, result, known, available, data, edit, write, confirmLeave }}
      planned={planned(today)} school={school(today)} card={sections.c} /></>
  const breaks = data.showSchool ? periods.filter(p => p.first <= days.at(-1).date && p.last >= days[0].date)
    .map(p => `${p.label} · ${spanLabel(p.first, p.last, false)}`) : []
  const tones = days.map(day => dateTone(day, day.kind, weekends.get(day.date), school(day.date), planned(day.date)))
  return <>
    <div className="calendarContext">
      {syncStatus}
      <CalendarKey tones={new Set(tones)} breaks={breaks} />
    </div>
    <div className="layout" data-direction={direction}>
    <section className="monthSheet" aria-label="Daily worklogs">
      {search ? <div className="row finder" onKeyDown={e => {
        if (e.key === 'Escape') closeSearch()
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') select(days[found.findIndex(v => v != null)])
      }}>
        <Input autoFocus aria-label="Find worklogs" placeholder="Issue, space or comment" value={query} onChange={e => setQuery(e.target.value)} />
        <label><span className="sr">Filter days</span><NativeSelect value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All days</option>
          {['Missing hours', 'Overtime', 'Leave', 'Weekend work', 'Potential duplicates'].map(name => <option key={name}>{name}</option>)}
        </NativeSelect></label>
        <small role="status">{!known ? 'No data' : count ? `${count} day${count === 1 ? '' : 's'} · ${compact(total)}` : 'No matches'}</small>
        <Button className="yearSearch" onClick={() => searchYear(query)}>Search year</Button>
        <Button className="plain" aria-label="Close search" onClick={closeSearch}><Icon name="cross" /></Button>
      </div> : <Review result={result} selected={selected} select={select} period={period} known={known} sync={sync} />}
      {touchDates.actions}
      {touchDates.anchor && <Button className="rangePrompt" onClick={touchDates.cancel}>From {shortDate(touchDates.anchor)} · Pick end date or cancel</Button>}
      <table ref={touchDates.table} id="days" className={`weeks${weeks}`} aria-label="Monthly calendar" aria-busy={sync === 'loading'}
        data-range={touchDates.anchor || undefined}
        onContextMenu={e => { if (touchDates.suppress.current) e.preventDefault() }}
        onClickCapture={e => { if (touchDates.suppress.current && e.detail) { touchDates.suppress.current = false; e.stopPropagation() } }}
        onTouchStart={e => { start.current = e.touches.length === 1 ? e.touches[0] : null }}
        onTouchCancel={() => { start.current = null }} onTouchEnd={swipe}>
        <thead><tr>{weekdays.map(name => <th key={name} scope="col">{name}</th>)}{weekly && <th className="weekly" scope="col" title="Weekly balance through yesterday">Balance</th>}</tr></thead>
        <tbody>{Array.from({ length: weeks }, (_, week) => <tr key={week}>
          {weekdays.map((name, i) => {
            const day = days[week * 7 + i - offset]
            return <td key={name} data-inrange={day && (day.date === touchDates.anchor || (day.date >= touchDates.from && day.date <= touchDates.to)) || undefined}>{day && <Day day={day} known={known} today={today} selected={selected === day} select={touchDates.choose} edit={edit}
              planned={planned(day.date)} school={school(day.date)} tone={tones[week * 7 + i - offset]} weekend={weekends.get(day.date)}
              dim={search && known && found[days.indexOf(day)] == null} />}</td>
          })}
          {weekly && <WeeklyBalance week={totals[week]} />}
        </tr>)}</tbody>
      </table>
      {!full && <Button className="openDay" onClick={() => setExpanded(true)}
        onTouchStart={e => { start.current = e.touches.length === 1 ? e.touches[0] : null }}
        onTouchCancel={() => { start.current = null }}
        onTouchEnd={e => {
          if (start.current && !e.touches.length && start.current.clientY - e.changedTouches[0].clientY > 36) setExpanded(true)
          start.current = null
        }}>
        <Icon name="down" />{shortDate(selected.date)} · Day details
      </Button>}
    </section>
    <div className={order ? 'sidePanel customOrder' : 'sidePanel'}>
      {[...(order || 'tcd')].map(key => sections[key])}
    </div>
  </div></>
}
