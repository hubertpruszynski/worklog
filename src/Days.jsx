import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { calendarEdit, duration, elapsed, isSaturdayOff, labels, markLabel, monthName, rangePreview, shortDate } from './month.js'
import { Amount, Dialog, Form, Icon, timestamp } from './ui.jsx'
import { LeavePlanner } from './LeavePlanner.jsx'
import { useHolidays } from './Holidays.jsx'
import { DayCard } from './DayCard.jsx'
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
    {next && next !== selected && <button className="plain" onClick={() => select(next)} aria-label={`Review ${shortDate(next.date)}`}>
      {shortDate(next.date)} <Icon name="right" />
    </button>}
  </div>
}

function dayCaption({ target, label, gap, holiday }, status) {
  if (status === 'Short') return `${duration(gap).replace(/^0/, '')} short`
  if (status === 'Missing') return 'Missing'
  if (status === 'On leave') return 'Work on leave'
  if (target || label === 'Weekend') return ''
  if (holiday || label === labels.holiday) return 'Holiday'
  return label === labels.lieu || label.startsWith('Day off for ') ? 'Time off' : label
}

function Day({ day, known, today, selected, select, edit, dim, school }) {
  const { date, label, seconds, target, gap } = day
  const status = known ? day.status : 'Unavailable'
  const note = status === 'Short' ? `${compact(gap)} short` : status === 'On leave' ? 'Work on leave' : !target || !known || status === 'Today' ? label : status
  const warning = known && (gap || status === 'On leave')
  const title = `${shortDate(date)}, ${label}, ${known ? elapsed(seconds) : 'No data'}${label === note ? '' : `, ${note}`}${school ? `, ${school}` : ''}`
  return <button className={`day ${status.split(' ')[0]} ${target ? '' : 'off'} ${dim ? 'dim' : ''}`}
    data-date={date} aria-pressed={selected} aria-current={date === today ? 'date' : undefined}
    title={`${title}. Double-click to edit.`} aria-label={title} aria-controls="details"
    onClick={event => select(day, event.shiftKey)} onDoubleClick={() => edit(date)}>
    <span className="dayTop"><span className={school ? 'schoolDay' : ''}>{Number(date.slice(-2))}{date === today && <em>Today</em>}</span>
      {warning ? <Icon name="alert" /> : (status === 'Complete' || status === 'Extra') && <Icon name="check" />}
      {!target && !warning && status !== 'Extra' && label !== 'Weekend' && <Icon name="calendar" />}
    </span>
    <span className="dayNote">{dayCaption(day, status)}</span>
    <strong>{known ? duration(seconds) : '—'}</strong>
  </button>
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
    <button className="plain" aria-label={`Copy ${log.key}`} title="Copy issue key" onClick={copy}><Icon name="duplicate" /></button>
    <small>{clock.format(log.time)}</small>
    {write && <button className="plain" aria-label={`Edit ${log.key} worklog at ${clock.format(log.time)}`} title="Edit worklog"
      onClick={() => write(log.date, log)}><Icon name="edit" /></button>}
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
    {logs.length > limit && <button onClick={() => setLimit(limit + 20)}>Show more entries</button>}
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
    {groups.length > 1 && <button className="plain toggleSpaces" onClick={toggle}>{all ? 'Collapse all' : 'Expand all'}</button>}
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

function Details({ day, known, edit, sync, move, last, note, expanded, setExpanded, full, write, school }) {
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
    {school && <span> · {school}</span>}
  </div>
  const empty = pending ? <p className="pending" role="status"><span className="spinner" />Loading entries…</p>
    : !known ? <p>Worklogs unavailable.</p> : !logs.length ? <p>No time logged.</p> : null
  const content = expandAll => <div className="dayScroll">
    {write && <button className="logTime" onClick={() => write(date)}>Log time</button>}
    {note && <p className="privateNote"><b>Private note</b> {note}</p>}
    {empty || <Entries key={date} logs={logs} expandAll={expandAll} write={write} />}
  </div>
  return <>
    {!full && <section id="details" ref={panel} className="paper" aria-labelledby="selectedDay">
      <div className="row heading">
        <h2 id="selectedDay">{title}</h2>
        <button className="plain" data-edit={date} onClick={() => edit(date)}><Icon name="edit" />Edit day</button>
        <button className="plain" id="expandDay" aria-label="Expand day" title="Expand day" aria-haspopup="dialog"
          onClick={() => setExpanded(true)}><Icon name="expand" /></button>
      </div>
      {info}
      {content(false)}
    </section>}
    {expanded && <Dialog view="day" title={`${title}, ${date.slice(0, 4)}`} origin={full ? undefined : panel} close={() => setExpanded(false)}>
      <div className="row dayTools">
        <button aria-label="Previous day" disabled={date.endsWith('-01')} onClick={() => move(-1)}><Icon name="left" /></button>
        <button aria-label="Next day" disabled={last} onClick={() => move(1)}><Icon name="right" /></button>
        <button className="plain" onClick={() => edit(date)}><Icon name="edit" />Edit day</button>
      </div>
      {info}{content(true)}
    </Dialog>}
  </>
}

export function Days({ result, known, today, period, edit, sync, children, data, choose, search, searchYear, closeSearch, jump, full, moveMonth, write, save }) {
  const { days } = result
  const { school } = useHolidays(data, data.month.slice(0, 4))
  const [date, setDate] = useState(data.selected?.[data.month] || '')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState(false)
  const start = useRef(null)
  function swipe(event) {
    const origin = start.current
    start.current = null
    if (!origin || event.touches.length) return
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
      if (document.querySelector('dialog[open]') || e.target.matches('input, select, textarea') || e.altKey || e.metaKey || e.ctrlKey) return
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
  return <div className="layout">
    <section className="monthSheet" aria-label="Daily worklogs">
      {search ? <div className="row finder" onKeyDown={e => {
        if (e.key === 'Escape') closeSearch()
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') select(days[found.findIndex(v => v != null)])
      }}>
        <input autoFocus aria-label="Find worklogs" placeholder="Issue, space or comment" value={query} onChange={e => setQuery(e.target.value)} />
        <label><span className="sr">Filter days</span><select value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All days</option>
          {['Missing hours', 'Overtime', 'Leave', 'Weekend work', 'Potential duplicates'].map(name => <option key={name}>{name}</option>)}
        </select></label>
        <small role="status">{!known ? 'No data' : count ? `${count} day${count === 1 ? '' : 's'} · ${compact(total)}` : 'No matches'}</small>
        <button className="yearSearch" onClick={() => searchYear(query)}>Search year</button>
        <button className="plain" aria-label="Close search" onClick={closeSearch}><Icon name="cross" /></button>
      </div> : <Review result={result} selected={selected} select={select} period={period} known={known} sync={sync} />}
      <table id="days" className={`weeks${weeks}`} aria-label="Monthly calendar" aria-busy={sync === 'loading'}
        onTouchStart={e => { start.current = e.touches.length === 1 ? e.touches[0] : null }}
        onTouchCancel={() => { start.current = null }} onTouchEnd={swipe}>
        <thead><tr>{weekdays.map(name => <th key={name} scope="col">{name}</th>)}{weekly && <th className="weekly" scope="col" title="Weekly balance through yesterday">Balance</th>}</tr></thead>
        <tbody>{Array.from({ length: weeks }, (_, week) => <tr key={week}>
          {weekdays.map((name, i) => {
            const day = days[week * 7 + i - offset]
            return <td key={name}>{day && <Day day={day} known={known} today={today} selected={selected === day} select={select} edit={edit}
              school={school(day.date)} dim={search && known && found[days.indexOf(day)] == null} />}</td>
          })}
          {weekly && <WeeklyBalance week={totals[week]} />}
        </tr>)}</tbody>
      </table>
    </section>
    {!full && !data.display?.hideDayCard && <DayCard date={selected.date} today={today} city={data.city} save={save}
      showFun={!data.display?.hideFunDays} />}
    <Details day={selected} known={known} edit={edit} sync={sync} move={move} last={selected === days.at(-1)} note={data.notes?.[selected.date]}
      school={school(selected.date)} {...{ full, expanded, setExpanded, write }} />
    {!full && children}
  </div>
}

export function CalendarHistory({ edits, undo, close }) {
  const [count, setCount] = useState(1)
  return <Dialog view="history" title="Calendar history" close={close}>
    {edits?.length ? <Form action={`Undo ${count} change${count > 1 ? 's' : ''}`} submit={async () => { await undo(count); close() }}>
      <small>Select the oldest change to undo. All newer changes will also be undone.</small>
      <div className="editList">
        {edits.map(({ time, changes }, index) => {
          const first = changes[0], last = changes.at(-1)
          const label = first.mark !== first.next ? markLabel(first.next || 'auto') : 'Private note'
          return <label key={time} className={index < count ? 'included' : ''}>
            <input type="radio" name="undo" checked={count === index + 1} onChange={() => setCount(index + 1)} />
            <span>{first.date}{changes.length > 1 && ` – ${last.date}`} · {label}
              <small>{timestamp(time)}{first.mark !== first.next && first.noteChanged ? ' · Note changed' : ''}</small>
            </span>
          </label>
        })}
      </div>
    </Form> : <p>No recent calendar changes.</p>}
  </Dialog>
}

export function MarkDays({ data, date, end, today, commit, close, history }) {
  const [planning, setPlanning] = useState(false)
  const [from, setFrom] = useState(date)
  const [to, setTo] = useState(end || date)
  const [schedule, setSchedule] = useState(end ? 'paid' : data.marks[date] || 'auto')
  const preview = rangePreview(data, from, to, schedule)
  function changeStart(event) {
    const start = event.target.value
    if (to < start || to === from) setTo(start)
    setFrom(start)
  }
  async function apply({ note }) {
    if (!preview) throw new Error('Select a valid date range.')
    if (!preview.count && note === undefined) throw new Error('Choose a range with a working day.')
    if (!preview.count && !note.trim() && !data.notes?.[from]) throw new Error('Leave skips weekends and holidays. Choose a working day.')
    const notes = { ...data.notes }
    if (note !== undefined) {
      if (note.trim()) notes[from] = note.trim()
      else delete notes[from]
    }
    await commit(calendarEdit(data, preview.marks, notes))
    close()
  }
  return <Dialog view="mark" title="Mark days" close={close}>
    <button className="planLink" onClick={() => setPlanning(true)}><Icon name="calendar" />Plan leave<Icon name="right" /></button>
    {data.edits?.length > 0 && <button className="plain historyLink" onClick={history}>Calendar history <Icon name="right" /></button>}
    {planning && <LeavePlanner data={data} today={today} commit={commit} close={() => setPlanning(false)} done={close} />}
    <Form submit={apply} action="Save days">
      <div className="pair">
        <label>From<input type="date" required min="2000-01-01" max="2099-12-31" disabled={isSaturdayOff(schedule)} value={from} onChange={changeStart} /></label>
        <label>Through<input type="date" required min={from} max="2099-12-31" disabled={isSaturdayOff(schedule)} value={to} onChange={event => setTo(event.target.value)} /></label>
      </div>
      <label>Schedule
        <select name="kind" value={schedule} onChange={event => setSchedule(event.target.value)}>
          {isSaturdayOff(schedule) && <option value={schedule}>{markLabel(schedule)}</option>}
          {Object.entries(labels).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
      </label>
      {schedule === 'lieu' && <small>For example, take Monday off after working Saturday. This reduces required hours without using paid leave or reducing B2B pay.</small>}
      {from === to && <label>Private note (optional)<input key={from} name="note" maxLength="1000" defaultValue={data.notes?.[from]} /></label>}
      {preview && <section className="impact" aria-live="polite">
        <b>{preview.count} day{preview.count === 1 ? '' : 's'} selected</b>
        {['paid','unpaid','lieu'].includes(schedule) && <small>Leave skips weekends and public holidays ({preview.skipped} skipped).</small>}
        {preview.impacts.map(({ month, hours, b2b, amount, delta }) => <p key={month}>{monthName(month)}: {hours ? `${Math.abs(hours)} h ${hours < 0 ? 'less' : 'more'} required` : 'No change to hours'}
          {b2b && <> · Net {amount == null ? '—' : <Amount cents={amount} />}{!!delta && <> ({delta < 0 ? 'down' : 'up'} <Amount cents={Math.abs(delta)} />)</>}</>}
          {data.closing?.[month]?.sent && <small className="Short">This month was submitted. Check the impact on your report.</small>}
        </p>)}
        {preview.allowances.map(({ year, used, left }) => <p key={year} className={left < 0 ? 'danger' : ''}>{year}: {used} paid days used or planned
          {left != null && (left < 0 ? ` · ${-left} over allowance` : ` · ${left} left`)}</p>)}
      </section>}
      <small>Replaces existing marks. Choose “Use calendar” to reset. For a note only, keep the current schedule or choose “Use calendar” on an unmarked day.</small>
    </Form>
  </Dialog>
}
