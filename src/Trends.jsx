import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Amount, Icon } from './ui.jsx'
import { compact, balance } from './insights.js'
import { monthName, shortDate } from './month.js'
import { workPatterns } from './trends.js'

const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hours = n => n == null ? '—' : compact(n)
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`

function Heatmap({ dates, go, disabled }) {
  const [picked, setPicked] = useState(dates.findLast(d => d.seconds > 0)?.date ?? dates[0].date)
  const active = dates.find(d => d.date === picked)
  const offset = (new Date(dates[0].date).getUTCDay() + 6) % 7
  function navigate(e) {
    const step = { ArrowRight: 7, ArrowLeft: -7, ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    e.currentTarget.children[dates.indexOf(active) + offset + step]?.focus()
  }
  return <>
    <div className="heatBox">
      <div className="heatWeek">{names.map(n => <span key={n}>{n}</span>)}</div>
      <div className="heatScroller">
        <div className="heatMonths">{dates.filter(d => d.date.endsWith('-01')).map(d =>
          <span key={d.date}>{monthName(d.date.slice(0,7)).slice(0,3)}</span>)}</div>
        <div className="heat" role="group" aria-label="Daily hours. Use arrow keys to explore." onKeyDown={navigate}>
          {Array.from({ length: offset }, (_, i) => <span key={i} />)}
          {dates.map(({date, seconds}) => {
            const label = `${date} · ${hours(seconds)}`
            return <button key={date} type="button" aria-label={label} title={label} tabIndex={picked === date ? 0 : -1}
              aria-pressed={picked === date} data-level={seconds == null ? '-' : !seconds ? 0 : seconds < 14400 ? 1 : seconds < 28800 ? 2 : seconds === 28800 ? 3 : 4}
              onClick={() => setPicked(date)} onFocus={() => setPicked(date)} />
          })}
        </div>
      </div>
    </div>
    <div className="row heatScale">
      <Button className="plain" disabled={disabled} onClick={() => go(picked)}>{shortDate(picked)} · {hours(active.seconds)} <Icon name="right" /></Button>
      <small>0 h <i data-level="0"/><i data-level="1"/><i data-level="2"/><i data-level="3"/><i data-level="4"/> Over 8 h</small>
    </div>
  </>
}

export function Patterns({ data, year, today, go, load, disabled }) {
  const stats = workPatterns(data, year, today)
  const { ranked, months } = stats
  const missing = months.filter(m => m.prior == null && year > 2000 && `${year-1}${m.month.slice(4)}` <= today.slice(0,7))
  const prior = months.filter(m => m.logged != null && m.prior != null)
  const delta = prior.reduce((s, m) => s + m.logged - m.prior, 0)
  const peak = Math.max(1, ...months.map(m => Math.abs(m.change)))
  return <div className="patterns">
    <div className="row yearHeading"><b>{days(stats.worked)} worked</b><small>Longest streak: {days(stats.longest)}</small></div>
    <Heatmap dates={stats.dates} go={go} disabled={disabled} />
    <p>{stats.repeatedWeekend ? 'Recurring weekend work' : 'Weekend work'}: <b>{days(stats.weekend)}</b>
      {' · '}{stats.repeatedLeave ? 'Recurring work on leave' : 'Work on leave'}: <b>{days(stats.leave)}</b></p>
    {!!ranked.length && <details>
      <summary>Highest daily average: {names[ranked[0].day]} · {hours(ranked[0].average)} <Icon name="right" /></summary>
      {ranked.map(({day,count,average}) => <div className="row weekdayTrend" key={day}>
        {names[day]}<progress max={ranked[0].average} value={average} aria-label={names[day]} />
        {hours(average)} <small>({count} worked)</small>
      </div>)}
    </details>}
    <h3>Hours and overtime</h3>
    <small>Above or below required hours through yesterday, before carryover. A dash means no data.</small>
    {prior.length > 0 && <p>{balance(delta)} vs {year - 1} across {prior.length} matched months.</p>}
    {!!missing.length && <Button className="plain" disabled={disabled} onClick={() => load(missing.map(m =>
      ({ month: `${year-1}${m.month.slice(4)}` })))}>Load {year - 1} for comparison</Button>}
    <table className="projectDiff"><thead><tr><th>Month</th><th>{year-1}</th><th>{year}</th><th>Balance</th></tr></thead>
      <tbody>{months.map(m => <tr key={m.month}>
        <th>{monthName(m.month).slice(0,3)}</th><td>{hours(m.prior)}</td><td>{hours(m.logged)}</td>
        <td>{m.change != null && <svg viewBox="-50 0 100 8" aria-hidden="true">
          <rect y="0" x={Math.min(0, m.change / peak * 50)} width={Math.abs(m.change) / peak * 50} height="8" fill={m.change < 0 ? 'var(--warning)' : 'var(--success)'} />
          <path d="M0 0v8" stroke="var(--muted)" /></svg>}
          {m.change == null ? '—' : balance(m.change)}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

export function Finance({ values, year }) {
  return <div className="finance">
    <dl className="checklist">
      <div><dt>{year} net forecast</dt><dd><Amount cents={values.estimate} /></dd></div>
      <div><dt>Already invoiced</dt><dd><Amount cents={values.issued} /></dd></div>
      <div><dt>Effective hourly rate</dt><dd>{values.hourly == null ? '—' : <Amount cents={values.hourly} />}</dd></div>
    </dl>
    <small>Issued amounts plus estimates at scheduled rates after unpaid leave. Hourly rates use completed, synced B2B months with logged hours.</small>
    <details>
      <summary>Rate history <Icon name="right" /></summary>
      <dl className="checklist">{values.changes.map(c => <div key={c.label}><dt>{c.label}</dt>
        <dd>{c.type === 'B2B' ? <Amount cents={c.base}/> : 'UoP'}</dd></div>)}</dl>
    </details>
    <table className="projectDiff"><thead><tr><th>Month</th><th>Net</th><th>Per hour</th></tr></thead>
      <tbody>{values.months.map(m => <tr key={m.month}><th>{monthName(m.month).slice(0,3)}
        <small>{m.issued ? 'Issued' : 'Estimate'}</small></th>
        <td>{m.net == null ? '—' : <Amount cents={m.net} />}</td>
        <td>{m.rate == null ? '—' : <Amount cents={m.rate} />}</td></tr>)}</tbody>
    </table>
  </div>
}
