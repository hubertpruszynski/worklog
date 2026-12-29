import { useDeferredValue, useState } from 'react'
import { duration, elapsed, labels, markDays, shortDate } from './month.js'
import { Dialog, Form, Icon } from './ui.jsx'
import { balance, weeks as weekTotals } from './insights.js'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const gapTime = s => s % 3600 ? elapsed(s).replace(/^0 h /, '') : `${s / 3600} h`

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
    <div>{context}<b>{deficit ? `${gapTime(deficit)} to log` : 'Work on leave'}</b>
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
  const note = status === 'Short' ? `${gapTime(gap)} short` : status === 'On leave' ? 'Work on leave' : !target || !known || status === 'Today' ? label : status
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
    <span className="dayNote">{note}</span>
  </button>
}

function Entries({ logs }) {
  const [limit, setLimit] = useState(20)
  return <div className="entries">
    {logs.slice(0, limit).map((log, i) => <div className="entry" key={i}>
      <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(log.key)}`}>{log.key}</a>
      <b>{elapsed(log.seconds)}</b><span>{log.summary}</span>
    </div>)}
    {logs.length > limit && <button onClick={() => setLimit(limit + 20)}>Show more entries</button>}
  </div>
}

function Details({ day, known, edit, sync }) {
  const { date, seconds, logs, label, status, target, gap } = day
  const pending = useDeferredValue(date) !== date || (!known && sync === 'loading')
  return <section id="details" className="paper" aria-labelledby="selectedDay">
    <div className="row heading">
      <h2 id="selectedDay">{weekdays[(day.weekday + 6) % 7]}, {shortDate(date)}</h2>
      <button className="plain" data-edit={date} onClick={() => edit(date)}><Icon name="edit" />Edit day</button>
    </div>
    <div role="status">
      <span className="sr">{shortDate(date)}: </span>
      {label} · {known ? duration(seconds) : '—'}{target && ' / 08:00'}
      {known && gap > 0 && <b className={status}>{gapTime(gap)} {status === 'Missing' ? 'missing' : 'short'}</b>}
      {known && status === 'On leave' && <b className="On">Work logged on leave</b>}
    </div>
    {pending ? <p className="pending" role="status"><span className="spinner" />Loading entries…</p>
      : !known ? <p>Worklogs unavailable.</p>
      : logs.length ? <Entries key={date} logs={logs} /> : <p>No time logged.</p>}
  </section>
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
  const totals = weekTotals(days)
  return <div className="layout">
    <section className="monthSheet" aria-label="Daily worklogs">
      <Review result={result} selected={selected} select={select} period={period} known={known} sync={sync} />
      <table id="days" className={`weeks${weeks}`} aria-label="Monthly calendar" aria-busy={sync === 'loading'}>
        <thead><tr>{weekdays.map(name => <th key={name} scope="col">{name}</th>)}<th className="weekly" scope="col">Balance</th></tr></thead>
        <tbody>{Array.from({ length: weeks }, (_, week) => <tr key={week}>
          {weekdays.map((name, i) => {
            const day = days[week * 7 + i - offset]
            return <td key={name}>{day && <Day day={day} known={known} today={today} selected={selected === day} select={select} edit={edit} />}</td>
          })}
          <td className="weekly" title={`${elapsed(totals[week].total)} logged · ${elapsed(totals[week].required)} required`}>
            {known ? balance(totals[week].balance) : '—'}
          </td>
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
        <select name="kind" defaultValue={marks[date] || 'paid'}>
          {Object.entries(labels).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
      </label>
      <small>Replaces existing marks in this month. Leave and days off in lieu skip non-working days. Choose “Use calendar” to reset.</small>
    </Form>
  </Dialog>
}
