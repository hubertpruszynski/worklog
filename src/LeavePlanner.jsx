import { useMemo, useState } from 'react'
import { calendarEdit, localDay, rangeDays, shortDate, shift } from './month.js'
import { calendarEvent, longWeekends, planLeave, savedBreak } from './planner.js'
import { Dialog, Form, Icon, Panel, Tabs, downloadFile } from './ui.jsx'

function spanLabel(first, last) {
  const start = first.slice(0, 4), end = last.slice(0, 4)
  if (first === last) return `${shortDate(first)}, ${start}`
  if (first.slice(0, 7) === last.slice(0, 7)) return `${shortDate(first)}–${Number(last.slice(-2))}, ${end}`
  return `${shortDate(first)}${start === end ? '' : `, ${start}`} – ${shortDate(last)}, ${end}`
}

function dateList(dates) {
  const groups = []
  for (const date of dates) {
    const last = groups.at(-1)
    if (last && shift(last[1], 1) === date) last[1] = date
    else groups.push([date, date])
  }
  return groups.map(([a, b]) => a === b ? shortDate(a) : `${shortDate(a)}–${shortDate(b)}`).join(', ')
}

function BreakCalendar({ option }) {
  const days = rangeDays(option.first, option.last)
  const book = new Set(option.dates)
  return <>
    <div className="breakGrid" aria-hidden="true">
      {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => <span key={day}>{day}</span>)}
      {Array.from({ length: (days[0].weekday + 6) % 7 }, (_, i) => <span key={i} />)}
      {days.map(({ date, holiday }) => <b key={date} title={holiday || shortDate(date)}
        className={book.has(date) ? 'book' : ''}>
        {date === option.first || date.endsWith('-01') ? shortDate(date) : Number(date.slice(-2))}
      </b>)}
    </div>
    <div className="breakKey"><span>Paid leave to add</span><span>Already off</span></div>
  </>
}

function Option({ option, remaining = option.remaining, data, commit, done }) {
  const { first: start, last, length, cost, dates, reason } = option
  const [error, setError] = useState('')
  const matches = plan => plan.first === start && plan.last === last
  const saved = data.plans?.some(matches)
  async function toggle() {
    try {
      await commit(({ plans = [] }) => ({ plans: saved ? plans.filter(p => !matches(p)) :
        [...plans.filter(p => !matches(p)), { first: start, last }] }))
    } catch (e) { setError(e.message) }
  }
  async function apply() {
    await commit(current => {
      const fresh = savedBreak(current, start, last, localDay())
      if (fresh.reason || fresh.dates.join() !== dates.join()) throw new Error('Your calendar changed. Review these dates again.')
      const marks = { ...current.marks }
      for (const date of dates) marks[date] = 'paid'
      return calendarEdit(current, marks)
    })
    done()
  }
  return <section className="breakDetail">
    <h3>{spanLabel(start, last)}</h3>
    <p>{length} day{length === 1 ? '' : 's'} off · {cost ? `${cost} paid leave day${cost === 1 ? '' : 's'}` : 'No extra leave'}</p>
    <BreakCalendar option={option} />
    {reason && <p className="Short">{reason}</p>}
    {cost > 0 && !reason && <Form submit={apply} action="Add paid leave">
      {Object.entries(remaining).map(([year, left]) => {
        const book = dates.filter(d => d.startsWith(year))
        if (!book.length) return null
        return <p key={year}><b>Book in {year}:</b> {dateList(book)}
          <small>{book.length * 8} h less required{left != null && ` · ${left - book.length} paid days left`}</small>
        </p>
      })}
      {dates.some(date => data.closing?.[date.slice(0, 7)]?.sent) &&
        <small className="Short">This affects a submitted month. Check your report after saving.</small>}
    </Form>}
    <div className="row planActions">
      <button onClick={toggle}>{saved ? 'Remove from saved' : 'Save plan'}</button>
      <button className="plain" onClick={() => downloadFile(`time-off-${start}.ics`,
        new Blob([calendarEvent(option)], { type: 'text/calendar;charset=utf-8' }))}>Calendar (.ics)</button>
    </div>
    <p role="alert">{error}</p>
  </section>
}

function Options({ options, children, ...props }) {
  const [picked, pick] = useState('')
  const selected = options.find(o => o.first + o.last === picked) ?? options[0]
  if (!selected) return null
  return <div className="planOptions">
    <div className="alternatives">
    <div className="breakList">
      <div className="breakRow"><span>Dates</span><span>Days off</span><span>Leave</span></div>
      {options.map(o => <button key={o.first + o.last} className="breakRow" aria-pressed={o === selected}
        onClick={() => pick(o.first + o.last)}>
        <span>{spanLabel(o.first, o.last)}
          <small>{o.reason || o.holidays.join(' · ') || (o.cost ? 'Paid leave' : 'Already off')}</small>
        </span>
        <b>{o.length}<span className="sr"> days off</span></b>
        <span>{o.cost}<span className="sr"> leave days</span></span>
      </button>)}
    </div>
    {children}
    </div>
    <Option key={selected.first + selected.last} option={selected} {...props} />
  </div>
}

export function LeavePlanner({ data, today, year, commit, close, done = close }) {
  const [tab, setTab] = useState('Find dates')
  const weekends = useMemo(() => longWeekends(data, today), [data.marks, data.allowances, today])
  const plans = useMemo(() => (data.plans ?? []).map(({ first, last }) => savedBreak(data, first, last, today)),
    [data.plans, data.marks, data.allowances, today])
  const start = year ? `${year}-01-01` : `${data.month}-01`
  const [from, setFrom] = useState(start > today ? start : today)
  const [to, setTo] = useState(() => year ? `${year}-12-31` :
    from > '2098-12-31' ? '2099-12-31' : shift(from, -1, 12))
  const [goal, setGoal] = useState('budget')
  const [values, setValues] = useState({ budget: '5', length: '14' })
  const amount = Number(values[goal])
  const budget = goal === 'budget'
  const error = !from || !to || from < today || to < from || to > '2099-12-31'
    ? 'Choose a date range starting today or later.'
    : to >= shift(from, 0, 24) ? 'Search up to two years at a time.'
    : !Number.isInteger(amount) || amount < 1 ? 'Enter a whole number of days, at least 1.' : ''
  const result = useMemo(() => !error && planLeave(data, from, to, goal, amount),
    [error, data.marks, data.allowances, from, to, goal, amount])
  const [free, setFree] = useState(false)
  const props = { data, commit, done }
  return <Dialog view="planner" title="Plan leave" close={close}>
    <Tabs label="Leave planner" names={['Find dates', 'Long weekends', 'Saved']} active={tab} select={setTab} />
    <Panel name="Find dates" active={tab}>
    <div className="planFields">
      <label>Goal<select value={goal} onChange={event => setGoal(event.target.value)}>
        <option value="budget">Longest break</option>
        <option value="length">Fewest leave days</option>
      </select></label>
      <label>{budget ? 'Max leave days' : 'Min days off'}
        <input type="number" min="1" inputMode="numeric" value={values[goal]}
          onChange={event => setValues({ ...values, [goal]: event.target.value })} /></label>
      <details className="planDates" open={matchMedia('(min-width: 821px)').matches}>
        <summary>Search period <Icon name="down" /><small>{from && to ? spanLabel(from, to) : 'Choose dates'}</small></summary>
        <div><label>From<input type="date" min={today} max="2099-12-31" value={from} onChange={event => setFrom(event.target.value)} /></label>
        <label>Through<input type="date" min={from || today} max="2099-12-31" value={to} onChange={event => setTo(event.target.value)} /></label></div>
      </details>
    </div>
    <div role="status">
      {error ? <p className="danger">{error}</p> : <>
        <small>{Object.entries(result.remaining).filter(([, left]) => left != null).map(([y, left]) =>
          `${y}: ${Math.max(0, left)} days left`).join(' · ')}</small>
        {!result.options.length && <p>No break fits your dates and allowances. Widen the search or reduce the number of days.</p>}
      </>}
    </div>
    {result && <Options key={`${from}-${to}-${goal}-${amount}`} {...result} {...props}>
      {weekends.length > 0 && <button className="plain nextWeekend" onClick={() => setTab('Long weekends')}>
        Next long weekend: {spanLabel(weekends[0].first, weekends[0].last)} <Icon name="right" />
      </button>}
    </Options>}
    </Panel>
    <Panel name="Long weekends" active={tab}>
      <div className="row weekendFilter">
        <p>Next 12 months · up to one leave day</p>
        <label><input type="checkbox" checked={free} onChange={e => setFree(e.target.checked)} />No extra leave only</label>
      </div>
      {weekends.some(o => !free || !o.cost) ? <Options options={weekends.filter(o => !free || !o.cost)} {...props} /> :
        <p>No matching long weekends in the next 12 months.</p>}
    </Panel>
    <Panel name="Saved" active={tab}>
      {!plans.length ? <p>Choose “Save plan” on a break to compare it here without marking leave.</p> : <>
        <small>Compare alternatives against your current calendar. Only “Add paid leave” changes it.</small>
        <Options options={plans} {...props} />
      </>}
    </Panel>
  </Dialog>
}
