import { useMemo, useState } from 'react'
import { calendarEdit, leaveBalance, localDay, monthName, rangeDays, shortDate, shift } from './month.js'
import { annualPlan, bookSaturday, calendarEvent, carriedLeave, longWeekends, planLeave, regions, saturdayHolidays, saturdayOptions, savedBreak } from './planner.js'
import { useHolidays } from './Holidays.jsx'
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

function BreakCalendar({ data, option, legend = 'Paid leave to add' }) {
  const { school } = useHolidays(data, option.first.slice(0, 4), option.last.slice(0, 4))
  const days = rangeDays(option.first, option.last)
  const schoolDates = days.filter(d => school(d.date)).map(d => d.date)
  const book = new Set(option.dates)
  return <>
    <div className="breakGrid" aria-hidden="true">
      {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => <span key={day}>{day}</span>)}
      {Array.from({ length: (days[0].weekday + 6) % 7 }, (_, i) => <span key={i} />)}
      {days.map(({ date, holiday }) => <b key={date} title={[holiday || shortDate(date), school(date)].filter(Boolean).join(' · ')}
        className={`${book.has(date) ? 'book' : ''}${school(date) ? ' schoolDay' : ''}`}>
        {date === option.first || date.endsWith('-01') ? shortDate(date) : Number(date.slice(-2))}
      </b>)}
    </div>
    <div className="breakKey"><span>{legend}</span><span>Already off</span></div>
    {!!schoolDates.length && <small>School break (underlined): {dateList(schoolDates)}</small>}
  </>
}

function SaturdayBooking({ source, data, today, commit, done, suggested }) {
  const { date, taken } = source
  const options = useMemo(() => saturdayOptions(data.marks, date, today), [data.marks, date, today])
  const [picked, pick] = useState(suggested)
  const choice = options.find(o => o.date === picked) ?? options[0]
  async function apply({ approved }) {
    if (choice.later && !approved) throw new Error('Confirm the settlement period first.')
    await commit(current => bookSaturday(current, date, choice, localDay()))
    done()
  }
  if (taken) return <section className="breakDetail">
    <h3>Day off: {spanLabel(taken, taken)}</h3>
    <p>Booked for {spanLabel(date, date)}</p>
    <small>To move this day, select it in the calendar and choose Edit day → Use calendar first.</small>
  </section>
  if (!choice) return <section className="breakDetail">No eligible days left in this month or the next.</section>
  return <section className="breakDetail">
    <h3>{spanLabel(choice.first, choice.last)}</h3>
    <p>{choice.length} {choice.length === 1 ? 'day' : 'days'} off · No paid leave needed</p>
    <BreakCalendar data={data} option={{ ...choice, dates: [choice.date] }} legend="Day off for holiday" />
    <Form key={choice.date} submit={apply} action={choice.mark === 'lieu' ? 'Link existing day off' :
      choice.mark === 'paid' ? 'Replace paid leave' : 'Add day off'}>
      <label>Day off for {shortDate(date)}
        <select name="dayOff" value={choice.date} onChange={event => pick(event.target.value)}>
          {[false, true].map(later => {
            const group = options.filter(o => o.later === later)
            return group.length > 0 && <optgroup key={String(later)} label={later ? 'Next month · check first' : 'Same month · preferred'}>
              {group.map(o => <option key={o.date} value={o.date}>
                {shortDate(o.date)} · {o.length} {o.length === 1 ? 'day' : 'days'} off{o.mark === 'paid' ? ' · Paid leave' : o.mark ? ' · Time off' : ''}
              </option>)}
            </optgroup>
          })}
        </select>
      </label>
      <small>{choice.mark === 'paid' ? 'Returns one day to your paid leave balance.' :
        choice.mark === 'lieu' ? 'Counts existing time off for this holiday. Hours stay the same.' :
          'Reduces required hours by 8. Your paid leave balance and invoice stay the same.'}</small>
      {choice.later && <label className="issued Short"><input name="approved" type="checkbox" required />
        Next month: I confirmed both dates are in the same settlement period.</label>}
      {data.closing?.[choice.date.slice(0, 7)]?.sent && <small className="Short">This month was submitted. Check your report after saving.</small>}
    </Form>
  </section>
}

function Saturdays({ year, setYear, data, today, suggested, ...props }) {
  const holidays = useMemo(() => saturdayHolidays(data.marks, year), [data.marks, year])
  const [picked, pick] = useState(suggested?.holiday)
  const selected = holidays.find(h => h.date === picked) ??
    holidays.find(h => !h.taken && shift(`${h.date.slice(0, 7)}-01`, 0, 2) > today) ?? holidays[0]
  const booked = holidays.filter(h => h.taken).length
  const pending = holidays.filter(h => !h.taken && shift(`${h.date.slice(0, 7)}-01`, 0, 2) > today).length
  return <>
    <div className="row periodNav">
      <h3>{year}</h3>
      <button aria-label="Previous year" disabled={year <= 2000} onClick={() => setYear(year - 1)}><Icon name="left" /></button>
      <button aria-label="Next year" disabled={year >= 2099} onClick={() => setYear(year + 1)}><Icon name="right" /></button>
    </div>
    <b>{holidays.length} Saturday {holidays.length === 1 ? 'holiday' : 'holidays'} · {booked} booked · {pending} to plan</b>
    <small>Agree the date first. Same-month options come first, longest breaks first. Booking a day updates all leave suggestions.</small>
    {selected && <div className="planOptions">
      <div className="breakList">
        {holidays.map(h => <button key={h.date} className="breakRow" aria-pressed={h === selected} onClick={() => pick(h.date)}>
          <span>{shortDate(h.date)} · {h.holiday}
            <small>{h.taken ? `Booked: ${spanLabel(h.taken, h.taken)}` :
              shift(`${h.date.slice(0,7)}-01`, 0, 2) <= today ? 'Past · not linked' : 'Choose a day off'}</small>
          </span>
          <Icon name={h.taken ? 'check' : 'right'} />
        </button>)}
      </div>
      <SaturdayBooking key={selected.date} source={selected} suggested={suggested?.date} {...{ data, today, ...props }} />
    </div>}
  </>
}

function SaturdayHint({ dates, marks, show }) {
  const suggestion = useMemo(() => {
    const months = new Map(dates.map(date => [date.slice(0, 7), date]))
    const years = new Set(dates.map(d => d.slice(0, 4)))
    for (const year of years) {
      for (const h of saturdayHolidays(marks, year)) {
        const date = months.get(h.date.slice(0, 7))
        if (date && !h.taken) return { date, holiday: h.date }
      }
    }
  }, [dates, marks])
  if (suggestion) return <button type="button" className="plain saturdayHint" onClick={() => show(suggestion)}>
    Save a leave day with {shortDate(suggestion.holiday)} <Icon name="right" />
  </button>
}

function Option({ option, remaining = option.remaining, data, commit, done, showSaturday }) {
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
    <BreakCalendar data={data} option={option} />
    {reason && <p className="Short">{reason}</p>}
    {cost > 0 && !reason && <Form submit={apply} action="Add paid leave">
      <SaturdayHint dates={dates} marks={data.marks} show={showSaturday} />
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

function Annual({ year, data, today, commit, done, showSaturday }) {
  const left = leaveBalance(data.marks, data.allowances, String(year)).left
  const [pool, setPool] = useState(String(Math.max(0, left ?? 20)))
  const [reserve, setReserve] = useState('0')
  const [minimum, setMinimum] = useState(4)
  const [region, setRegion] = useState(data.region ?? '')
  const { periods, school } = useHolidays(data, year, year, region)
  const winter = periods.find(p => p.kind === 'winter' && p.first)
  const valid = [pool, reserve].every(v => v !== '' && Number.isInteger(+v) && +v >= 0) &&
    +pool <= (left ?? 366) && +reserve <= +pool
  const options = useMemo(() => valid ? annualPlan(data, today, year, +pool, +reserve, minimum, region, winter) : [],
    [data.marks, data.allowances, today, year, pool, reserve, minimum, region, winter?.first, winter?.last, valid])
  const dates = options.flatMap(o => o.dates)
  const days = new Set(options.flatMap(o => rangeDays(o.first, o.last).map(d => d.date)))
  const paid = new Set(dates)
  const carry = carriedLeave(data, today)
  async function apply() {
    await commit(current => {
      const newDates = annualPlan(current, localDay(), year, +pool, +reserve, minimum, region, winter).flatMap(o => o.dates)
      if (newDates.join() !== dates.join()) throw new Error('Your calendar changed. Review the plan before adding leave.')
      const marks = { ...current.marks }
      for (const date of dates) marks[date] = 'paid'
      return calendarEdit(current, marks)
    })
    done()
  }
  return <>
    <div className="annualFields">
      <label>Available days<input aria-label="Available days" type="number" min="0" max={left ?? 366} value={pool} onChange={e => setPool(e.target.value)} /></label>
      <label>Keep in reserve<input type="number" min="0" max={pool} value={reserve} onChange={e => setReserve(e.target.value)} /></label>
      <label>Shortest break<select value={minimum} onChange={e => setMinimum(+e.target.value)}>
        {[3, 4, 5, 7, 9, 14].map(n => <option value={n} key={n}>{n} days</option>)}</select></label>
      <label>School winter break<select value={region} onChange={e => setRegion(e.target.value)}>
        <option value="">No preference</option>{regions.map(r => <option key={r}>{r}</option>)}</select></label>
    </div>
    <small>{left == null ? 'Set your budget above or save an allowance in Settings → Profile.' : `${left} days left after booked leave.`}
      {region && (winter ? ` ${spanLabel(winter.first, winter.last)} takes priority on ties.` : ' No winter dates available for this year.')}</small>
    {carry && year === +today.slice(0, 4) && <small className="Short">{carry.left} carried days still unplanned by {shortDate(carry.deadline)}.</small>}
    {!valid ? <p role="alert">Use whole days within your available balance. Reserve cannot exceed available days.</p>
      : !dates.length ? <p>No breaks fit. Try a shorter break, fewer days in reserve or next year.</p>
      : <div className="annualResult">
        <div className="annualGrid" aria-label="Suggested breaks by month">
          {Array.from({ length: 12 }, (_, i) => {
            const m = `${year}-${String(i + 1).padStart(2, '0')}`
            const month = rangeDays(`${m}-01`, shift(`${m}-01`, -1, 1))
            return <div key={m}>
              <b>{monthName(m).split(' ')[0]}</b>
              <div>{['M','T','W','T','F','S','S'].map((d,i) => <span key={i}>{d}</span>)}
                {Array.from({ length: (month[0].weekday + 6) % 7 }, (_, i) => <span key={i} />)}
                {month.map(({ date, holiday }) => <span key={date} title={[date, holiday, school(date)].filter(Boolean).join(' · ')}
                  className={`${paid.has(date) ? 'book' : days.has(date) ? 'breakDay' : ''}${school(date) || (winter && date >= winter.first && date <= winter.last) ? ' schoolDay' : ''}`}>
                  {+date.slice(-2)}</span>)}
              </div>
            </div>
          })}
        </div>
        <div className="annualList">
          <div className="breakKey"><span>New leave</span><span>Already off</span></div>
          <h3 role="status">{days.size} days off · {dates.length} to book</h3>
          <small>{options.length} breaks · {+pool - dates.length} days left{(winter || (data.showSchool && periods.some(p => p.first))) && ' · Underline: school break'}</small>
          <details open={matchMedia('(min-width: 841px)').matches}>
            <summary>Dates to book <Icon name="right" /></summary>
            <div className="bookDates" tabIndex={0} role="region" aria-label="Dates to book">
              {options.map(o => <p key={o.first}><b>{spanLabel(o.first, o.last)}</b><small>{o.length} days off · Book {dateList(o.dates)}</small></p>)}
            </div>
          </details>
          <Form action={`Add ${dates.length} paid ${dates.length === 1 ? 'day' : 'days'}`} submit={apply}>
            <SaturdayHint dates={dates} marks={data.marks} show={showSaturday} />
            {dates.some(d => data.closing?.[d.slice(0, 7)]?.sent) && <small className="Short">Includes a submitted month.</small>}
          </Form>
        </div>
      </div>}
  </>
}

export function LeavePlanner({ data, today, year, commit, close, done = close, initialTab }) {
  const [tab, setTab] = useState(initialTab ?? 'Find dates')
  const current = +today.slice(0, 4)
  const [holidayYear, setHolidayYear] = useState(year ?? Math.max(current, +data.month.slice(0, 4)))
  const [suggested, suggest] = useState()
  function showSaturday(option) {
    suggest(option)
    setHolidayYear(+option.holiday.slice(0, 4))
    setTab('Saturdays')
  }
  const [annualYear, setAnnualYear] = useState(year ?? Math.min(2099, Math.max(+data.month.slice(0,4), current + (today.slice(5,7) === '12' ? 1 : 0))))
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
  const props = { data, commit, done, showSaturday }
  return <Dialog view="planner" title="Plan leave" close={close}>
    <Tabs label="Leave planner" names={['Find dates', 'Year plan', 'Long weekends', 'Saturdays', 'Saved']} active={tab} select={setTab} />
    <Panel name="Saturdays" active={tab}>
      {tab === 'Saturdays' && <Saturdays year={holidayYear} setYear={setHolidayYear} {...{ data, today, commit, done, suggested }} />}
    </Panel>
    <Panel name="Year plan" active={tab}>
      <div className="row periodNav">
        <h3>{annualYear}</h3>
        <button aria-label="Previous year" disabled={annualYear <= current} onClick={() => setAnnualYear(annualYear - 1)}><Icon name="left" /></button>
        <button aria-label="Next year" disabled={annualYear >= 2099} onClick={() => setAnnualYear(annualYear + 1)}><Icon name="right" /></button>
      </div>
      {tab === 'Year plan' && <Annual key={annualYear} year={annualYear} today={today} {...props} />}
    </Panel>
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
