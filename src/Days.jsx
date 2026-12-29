import { useDeferredValue, useRef, useState } from 'react'
import { duration, elapsed, labels, markDays, shortDate } from './month.js'
import { Dialog, Form, Icon } from './ui.jsx'
import { balance, compact, spaces, weeks as weekTotals } from './insights.js'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function Review({ result, selected, select, period, known, sync }) {
  const { required, dueHours, deficit, issues, missing, short, conflicts } = result
  const context = period && <b className="period">{period}</b>
  if (!known || !issues.length) {
    const neutral = !known || !dueHours
    let message
    if (!known) message = sync === 'loading' ? 'Checking daily hours…' : 'Refresh Jira to check daily hours.'
    else if (!dueHours) message = required ? 'No hours due yet' : 'No hours required'
    else message = period ? 'Monthly target met' : `On track · ${dueHours} h required through yesterday`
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
      <span>{deficit && !period ? `${dueHours} h through yesterday · ` : ''}{counts.join(' · ')}</span>
    </div>
    {next !== selected && <button className="plain" onClick={() => select(next)} aria-label={`Review ${shortDate(next.date)}`}>
      {shortDate(next.date)} <Icon name="right" />
    </button>}
  </div>
}

function Day({ day, known, today, selected, select, edit }) {
  const { date, label, seconds, target, gap } = day
  const status = known ? day.status : 'Unavailable'
  const note = status === 'Short' ? `${compact(gap)} short` : status === 'On leave' ? 'Work on leave' : !target || !known || status === 'Today' ? label : status
  const warning = known && (gap || status === 'On leave')
  const title = `${shortDate(date)}, ${label}, ${known ? elapsed(seconds) : 'No data'}${label === note ? '' : `, ${note}`}`
  return <button className={`day ${status.split(' ')[0]} ${target ? '' : 'off'}`}
    data-date={date} aria-pressed={selected} aria-current={date === today ? 'date' : undefined}
    title={`${title}. Double-click to edit.`} aria-label={title} aria-controls="details"
    onClick={() => select(day)} onDoubleClick={() => edit(date)}>
    <span className="dayTop"><span>{Number(date.slice(-2))}{date === today && <em>Today</em>}</span>
      {warning ? <Icon name="alert" /> : (status === 'Complete' || status === 'Extra') && <Icon name="check" />}
      {!target && !warning && status !== 'Extra' && label !== 'Weekend' && <Icon name="calendar" />}
    </span>
    <strong>{known ? duration(seconds) : '—'}</strong>
    <span className="dayNote">{note === labels.lieu ? 'Time off' : note}</span>
  </button>
}

function Space({ group, expanded }) {
  const { name, total, logs } = group
  const [limit, setLimit] = useState(20)
  return <details open={expanded}>
    <summary><Icon name="right" /><span>{name}</span><b>{compact(total)}</b></summary>
    {logs.slice(0, limit).map((log, i) => <div className="entry" key={log.id ?? i}>
      <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(log.key)}`}>{log.key}</a>
      <b>{compact(log.seconds)}</b><span>{log.summary}</span>
      {log.comment && <span className="comment" dir="auto">{log.comment}</span>}
    </div>)}
    {logs.length > limit && <button onClick={() => setLimit(limit + 20)}>Show more entries</button>}
  </details>
}

function Entries({ logs, expandAll }) {
  const groups = spaces(logs)
  return <div className="entries" aria-label="Jira spaces" role="group">
    {groups.map(group => <Space key={group.name} group={group} expanded={expandAll || groups.length === 1} />)}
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

function Details({ day, known, edit, sync }) {
  const { date, seconds, logs, label, status, target, gap } = day
  const [expanded, setExpanded] = useState(false)
  const panel = useRef(null)
  const pending = useDeferredValue(date) !== date || (!known && sync === 'loading')
  const title = `${weekdays[(day.weekday + 6) % 7]}, ${shortDate(date)}`
  const info = <div role="status" className="dayInfo">
    <span className="sr">{shortDate(date)}: </span>
    {label} · {known ? duration(seconds) : '—'}{target && ' / 08:00'}
    {known && gap > 0 && <b className={status}>{compact(gap)} {status === 'Missing' ? 'missing' : 'short'}</b>}
    {known && status === 'On leave' && <b className="On">Work logged on leave</b>}
  </div>
  const empty = pending ? <p className="pending" role="status"><span className="spinner" />Loading entries…</p>
    : !known ? <p>Worklogs unavailable.</p> : !logs.length ? <p>No time logged.</p> : null
  return <>
    <section id="details" ref={panel} className="paper" aria-labelledby="selectedDay">
      <div className="row heading">
        <h2 id="selectedDay">{title}</h2>
        <button className="plain" data-edit={date} onClick={() => edit(date)}><Icon name="edit" />Edit day</button>
        <button className="plain" id="expandDay" aria-label="Expand day" title="Expand day" aria-haspopup="dialog"
          onClick={() => setExpanded(true)}><Icon name="expand" /></button>
      </div>
      {info}
      {empty || <Entries key={date} logs={logs} />}
    </section>
    {expanded && <Dialog view="day" title={`${title}, ${date.slice(0, 4)}`} origin={panel} close={() => setExpanded(false)}>
      {info}
      {empty || <Entries key={date} logs={logs} expandAll />}
    </Dialog>}
  </>
}

export function Days({ result, known, today, period, edit, sync, children }) {
  const { days } = result
  const [date, setDate] = useState('')
  const selected = days.find(d => d.date === date) || (known && result.issues[0])
    || days.find(d => d.date === today) || days.find(d => d.logs.length) || days[0]
  function select(day) {
    setDate(day.date)
    if (window.matchMedia('(max-width: 960px) and (pointer: coarse)').matches) {
      document.getElementById('details').scrollIntoView({ block: 'nearest' })
    }
  }
  const offset = (days[0].weekday + 6) % 7
  const weeks = Math.ceil((offset + days.length) / 7)
  const totals = known ? weekTotals(days, today) : []
  return <div className="layout">
    <section className="monthSheet" aria-label="Daily worklogs">
      <Review result={result} selected={selected} select={select} period={period} known={known} sync={sync} />
      <table id="days" className={`weeks${weeks}`} aria-label="Monthly calendar" aria-busy={sync === 'loading'}>
        <thead><tr>{weekdays.map(name => <th key={name} scope="col">{name}</th>)}<th className="weekly" scope="col" title="Weekly balance through yesterday">Balance</th></tr></thead>
        <tbody>{Array.from({ length: weeks }, (_, week) => <tr key={week}>
          {weekdays.map((name, i) => {
            const day = days[week * 7 + i - offset]
            return <td key={name}>{day && <Day day={day} known={known} today={today} selected={selected === day} select={select} edit={edit} />}</td>
          })}
          <WeeklyBalance week={totals[week]} />
        </tr>)}</tbody>
      </table>
    </section>
    <Details day={selected} known={known} edit={edit} sync={sync} />
    {children}
  </div>
}

export function MarkDays({ days, marks, date, commit, close }) {
  const [from, setFrom] = useState(date)
  const [to, setTo] = useState(date)
  const [schedule, setSchedule] = useState(marks[date] || 'paid')
  function changeStart(event) {
    const start = event.target.value
    if (to < start || to === from) setTo(start)
    setFrom(start)
  }
  async function apply({ kind }) {
    const updated = markDays(marks, days, from, to, kind)
    if (['paid', 'unpaid', 'lieu'].includes(kind) && !days.some(d => d.date >= from && d.date <= to && updated[d.date] === kind)) {
      throw new Error('Select at least one working day.')
    }
    await commit({ marks: updated })
    close()
  }
  return <Dialog view="mark" title="Mark days" close={close}>
    <Form submit={apply} action="Save days">
      <div className="pair">
        <label>From<input type="date" required min={days[0].date} max={days.at(-1).date} value={from} onChange={changeStart} /></label>
        <label>Through<input type="date" required min={from} max={days.at(-1).date} value={to} onChange={event => setTo(event.target.value)} /></label>
      </div>
      <label>Schedule
        <select name="kind" value={schedule} onChange={event => setSchedule(event.target.value)}>
          {Object.entries(labels).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
      </label>
      {schedule === 'lieu' && <small>For example, take Monday off after working Saturday. This reduces required hours without using paid leave or reducing B2B pay.</small>}
      <small>Replaces existing marks in this month. Leave and time off skip non-working days. Choose “Use calendar” to reset.</small>
    </Form>
  </Dialog>
}
