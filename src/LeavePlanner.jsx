import { Button } from '@/components/ui/button'
import { TripWeather } from './TripWeather.jsx'
import { usePageTab } from './Mobile.jsx'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { isSaturdayOff, localDay, monthName, rangeDays, shortDate, shift } from './month.js'
import { addToPlan, bookDates, bookSaturday, calendarEvent, longWeekends, planLeave, saturdayHolidays, saturdayOptions, savedBreak, yearPlans } from './planner.js'
import { useHolidays } from './Holidays.jsx'
import { Dialog, Form, Icon, Panel, Tabs, downloadFile } from './ui.jsx'
import { Annual, SaturdayHint } from './AnnualPlan.jsx'
import { CalendarKey } from './CalendarKey.jsx'
import { confirmedLeave, dateTone, spanLabel, dateList, weekendHints } from './plannerLabels.js'

function showDetails(event) {
  if (!matchMedia('(max-width: 820px)').matches) return
  const section = event.currentTarget.closest('.planOptions')
  requestAnimationFrame(() => section.querySelector('.breakDetail')?.scrollIntoView({ block: 'start' }))
}

function BackToChoices() {
  return <Button className="plain backToChoices" onClick={e => {
    const row = e.currentTarget.closest('.planOptions').querySelector('.breakRow[aria-pressed=true]')
    row.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'center' })
  }}>
    <Icon name="left" />All options</Button>
}

function BreakCalendar({ data, option, plans, today }) {
  const { school } = useHolidays(data, option.first.slice(0, 4), option.last.slice(0, 4))
  const days = rangeDays(option.first, option.last)
  const book = new Set(option.dates)
  const firstYear = +option.first.slice(0, 4), lastYear = +option.last.slice(0, 4)
  const weekends = useMemo(() => {
    const hints = new Map()
    for (let year = firstYear; year <= lastYear; year++)
      for (const [d, label] of weekendHints(data.marks, year, today)) hints.set(d, label)
    return hints
  }, [firstYear, lastYear, data.marks, today])
  const tones = days.map(day => {
    const plan = plans[day.date.slice(0, 4)]
    const planned = plan?.dates.includes(day.date) || plan?.off?.[day.date]
    return dateTone(day, data.marks[day.date], weekends.get(day.date), school(day.date), planned, book.has(day.date))
  })
  return <>
    <div className="breakGrid" aria-hidden="true">
      {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => <span key={day}>{day}</span>)}
      {Array.from({ length: (days[0].weekday + 6) % 7 }, (_, i) => <span key={i} />)}
      {days.map(({ date, holiday }, i) => <b key={date} title={[holiday || shortDate(date), school(date), weekends.get(date)].filter(Boolean).join(' · ')}
        className={`${tones[i]} ${school(date) && tones[i] !== 'schoolDay' ? 'schoolOverlap' : ''}`}>
        {date === option.first || date.endsWith('-01') ? shortDate(date) : Number(date.slice(-2))}
      </b>)}
    </div>
    <CalendarKey tones={new Set(tones)} breaks={[...new Set(days.map(d => school(d.date)).filter(Boolean))]} />
  </>
}

function PlanButton({ option, saturday, plans, openYear, setAnnualYear, commit }) {
  const { first, last, dates } = option
  const [error, setError] = useState('')
  const years = Array.from({ length: +last.slice(0, 4) - +first.slice(0, 4) + 1 }, (_, i) => String(+first.slice(0, 4) + i))
  const included = years.every(year => {
    const plan = plans[year]
    if (!plan) return false
    if (saturday) return plan.off?.[first] === `sat:${saturday}`
    const paid = dates.filter(d => d.startsWith(year))
    return paid.length ? paid.every(d => plan.dates.includes(d) || isSaturdayOff(plan.off?.[d])) :
      rangeDays(first, last).every(d => !d.date.startsWith(year) || plan.off?.[d.date])
  })
  async function add() {
    try {
      setError('')
      await commit(current => addToPlan(current, first, last, localDay(), saturday))
      setAnnualYear(+years[0])
    } catch (e) { setError(e.message) }
  }
  return <>
    {included ? years.map(year => <Button key={year} className="openYear" onClick={() => openYear(+year)}>
      <Icon name="check" />Open {year} plan</Button>) :
      <Button className="addYear" onClick={add}>Add to year plan</Button>}
    {error && <small role="alert">{error}</small>}
  </>
}

function SaturdayBooking({ source, data, today, commit, done, suggested, plans, openYear, setAnnualYear }) {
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
    <BackToChoices />
    <h3>Day off: {spanLabel(taken, taken)}</h3>
    <p>Booked for {spanLabel(date, date)}</p>
    <small>To move this day, select it in the calendar and choose Edit day → Use calendar first.</small>
  </section>
  if (!choice) return <section className="breakDetail"><BackToChoices />No eligible days left in this month or the next.</section>
  return <section className="breakDetail">
    <BackToChoices />
    <h3>{spanLabel(choice.first, choice.last)}</h3>
    <p>{choice.length} {choice.length === 1 ? 'day' : 'days'} off · No paid leave needed</p>
    <BreakCalendar {...{ data, plans, today }} option={{ ...choice, dates: [choice.date] }} />
    <Form key={choice.date} submit={apply} action={choice.mark === 'lieu' ? 'Link existing day off' :
      choice.mark === 'paid' ? 'Replace paid leave' : 'Book day off'}>
      <label>Day off for {shortDate(date)}
        <NativeSelect name="dayOff" value={choice.date} onChange={event => pick(event.target.value)}>
          {[false, true].map(later => {
            const group = options.filter(o => o.later === later)
            return group.length > 0 && <optgroup key={String(later)} label={later ? 'Next month · check first' : 'Same month · preferred'}>
              {group.map(o => <option key={o.date} value={o.date}>
                {shortDate(o.date)} · {o.length} {o.length === 1 ? 'day' : 'days'} off{o.mark === 'paid' ? ' · Paid leave' : o.mark ? ' · Time off' : ''}
              </option>)}
            </optgroup>
          })}
        </NativeSelect>
      </label>
      <small>{choice.mark === 'paid' ? 'Returns one day to your paid leave balance.' :
        choice.mark === 'lieu' ? 'Counts existing time off for this holiday. Hours stay the same.' :
          'Reduces required hours by 8. Your paid leave balance and invoice stay the same.'}</small>
      {choice.later && <label className="issued Short"><Checkbox name="approved" required />
        Next month: I confirmed both dates are in the same settlement period.</label>}
      {data.closing?.[choice.date.slice(0, 7)]?.sent && <small className="Short">This month was submitted. Check your report after saving.</small>}
    </Form>
    {choice.date >= today && <div className="row planActions">
      <PlanButton key={choice.date} option={{ first: choice.date, last: choice.date }} saturday={date} {...{ plans, openYear, setAnnualYear, commit }} />
      <TripWeather option={choice} city={data.city} />
    </div>}
  </section>
}

function Saturdays({ year, setYear, data, today, suggested, ...props }) {
  const holidays = useMemo(() => saturdayHolidays(data.marks, year), [data.marks, year])
  const [picked, pick] = useState(suggested?.holiday)
  const selected = holidays.find(h => h.date === picked) ??
    holidays.find(h => !h.taken && shift(`${h.date.slice(0, 7)}-01`, 0, 2) > today) ??
    holidays.findLast(h => h.taken) ?? holidays[0]
  const booked = holidays.filter(h => h.taken).length
  const pending = holidays.filter(h => !h.taken && shift(`${h.date.slice(0, 7)}-01`, 0, 2) > today).length
  return <>
    <div className="row weekendFilter">
      <div className="row periodNav">
      <h3>{year}</h3>
      <Button aria-label="Previous year" disabled={year <= 2000} onClick={() => setYear(year - 1)}><Icon name="left" /></Button>
      <Button aria-label="Next year" disabled={year >= 2099} onClick={() => setYear(year + 1)}><Icon name="right" /></Button>
      </div>
      <b>{holidays.length} Saturday {holidays.length === 1 ? 'holiday' : 'holidays'} · {booked} booked · {pending} to plan</b>
    </div>
    <small>{holidays.length ? 'Agree your day off first. The longest breaks in the same month appear first.' :
      'No holidays fall on a Saturday this year. Choose another year to check its dates.'}</small>
    {selected && <div className="planOptions">
      <div className="breakList">
        {holidays.map(h => <Button key={h.date} className="breakRow" aria-pressed={h === selected} onClick={e => { pick(h.date); showDetails(e) }}>
          <span>{shortDate(h.date)} · {h.holiday}
            <small>{h.taken ? `Booked: ${spanLabel(h.taken, h.taken)}` :
              shift(`${h.date.slice(0,7)}-01`, 0, 2) <= today ? 'Past · not linked' : 'Choose a day off'}</small>
          </span>
          <Icon name={h.taken ? 'check' : 'right'} />
        </Button>)}
      </div>
      <SaturdayBooking key={selected.date} source={selected} suggested={suggested?.date} {...{ data, today, ...props }} />
    </div>}
  </>
}

function Option({ option, remaining = option.remaining, data, today, commit, done, showSaturday, plans, openYear, setAnnualYear }) {
  const { first: start, last, length, cost, dates, reason } = option
  async function apply() {
    await commit(current => {
      const fresh = savedBreak(current, start, last, localDay())
      if (fresh.reason || fresh.dates.join() !== dates.join()) throw new Error('Your calendar changed. Review these dates again.')
      const marks = { ...current.marks }
      for (const date of dates) marks[date] = 'paid'
      return bookDates(current, marks)
    })
    done()
  }
  return <section className="breakDetail">
    <BackToChoices />
    <h3>{spanLabel(start, last)}</h3>
    <p>{length} day{length === 1 ? '' : 's'} off · {cost ? `${cost} paid leave day${cost === 1 ? '' : 's'}` : 'No extra leave'}</p>
    <BreakCalendar {...{ data, plans, option, today }} />
    {reason && <p className="Short">{reason}</p>}
    {cost > 0 && !reason && <Form submit={apply} action="Book paid leave">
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
      {!reason && <PlanButton {...{ option, plans, openYear, setAnnualYear, commit }} />}
      <TripWeather option={option} city={data.city} />
      <Button className="plain" onClick={() => downloadFile(`time-off-${start}.ics`,
        new Blob([calendarEvent(option)], { type: 'text/calendar;charset=utf-8' }))}>Download .ics</Button>
    </div>
  </section>
}

function Options({ options, children, timeline, ...props }) {
  const [picked, pick] = useState('')
  const selected = options.find(o => o.first + o.last === picked) ?? options.find(o => !o.reason) ?? options[0]
  const list = useRef(null)
  useLayoutEffect(() => {
    if (!timeline || picked || !list.current) return
    const el = list.current
    const row = el.querySelector('[aria-pressed=true]')
    el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - el.firstChild.offsetHeight
  }, [timeline, picked, selected?.first])
  if (!selected) return null
  return <div className="planOptions">
    <div className="alternatives">
    {timeline && <nav className="weekendAxis" aria-label="Long weekends by month">
      {Array.from({ length: 12 }, (_, i) => {
        const month = `${timeline}-${String(i + 1).padStart(2, '0')}`
        const list = options.filter(o => o.first.startsWith(month))
        return <Button key={month} disabled={!list.length} aria-pressed={selected.first.startsWith(month)}
          onClick={e => {
            const option = list[0]
            pick(option.first + option.last)
            e.currentTarget.closest('.alternatives').querySelector(`[data-start="${option.first}"]`).scrollIntoView({ block: 'nearest' })
          }}>{monthName(month).slice(0,3)}<b>{list.length || '–'}</b></Button>
      })}
    </nav>}
    <div className="breakList" ref={list}>
      <div className="breakRow"><span>Dates</span><span>Days off</span><span>Leave</span></div>
      {options.map(o => <Button key={o.first + o.last} data-start={o.first} className="breakRow" aria-pressed={o === selected}
        onClick={e => { pick(o.first + o.last); showDetails(e) }}>
        <span>{spanLabel(o.first, o.last)}
          <small>{o.reason || o.holidays.join(' · ') || (o.cost ? 'Paid leave' : 'Already off')}</small>
        </span>
        <b>{o.length}<span className="sr"> days off</span></b>
        <span>{o.cost}<span className="sr"> leave days</span></span>
      </Button>)}
    </div>
    {children}
    </div>
    <Option key={selected.first + selected.last} option={selected} {...props} />
  </div>
}

const plannerTabs = ['Year plan', 'Find dates', 'Long weekends', 'Saturdays']

export function LeavePlanner({ data, today, year, holiday, commit, close, done = close, initialTab, confirmLeave, page }) {
  const [tab, setTab] = usePageTab('planner', plannerTabs[0], initialTab)
  const current = +today.slice(0, 4)
  const [holidayYear, setHolidayYear] = useState(year ?? Math.max(current, +data.month.slice(0, 4)))
  const [suggested, suggest] = useState(holiday ? { holiday } : undefined)
  function showSaturday(option) {
    suggest(option)
    setHolidayYear(+option.holiday.slice(0, 4))
    setTab('Saturdays')
  }
  const [annualYear, setAnnualYear] = useState(() => {
    const confirmed = Object.entries(data.marks).some(([d, kind]) => d.startsWith(data.month) && confirmedLeave(kind))
    const next = today.slice(5,7) === '12' && !confirmed ? current + 1 : current
    return year ?? Math.min(2099, Math.max(+data.month.slice(0,4), next))
  })
  const weekends = useMemo(() => longWeekends(data, today), [data.marks, data.allowances, today])
  const plans = useMemo(() => yearPlans(data), [data.plans, data.yearPlans, data.marks, data.allowances, data.region])
  function openYear(y) {
    setAnnualYear(y)
    setTab('Year plan')
  }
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
  const [weekendYear, setWeekendYear] = useState(annualYear)
  const timeline = useMemo(() => tab !== 'Long weekends' ? [] :
    longWeekends(data, today, weekendYear).filter(o => !free || !o.cost), [tab, data.marks, data.allowances, today, weekendYear, free])
  const props = { data, today, commit, done, showSaturday, plans, openYear, setAnnualYear, confirmLeave }
  return <Dialog view="planner" page={page} title="Plan leave" close={close} tabs={[tab, setTab]}>
    <Tabs label="Leave planner" names={plannerTabs} />
    <Panel name="Saturdays" active={tab}>
      {tab === 'Saturdays' && <Saturdays year={holidayYear} setYear={setHolidayYear} {...props} suggested={suggested} />}
    </Panel>
    <Panel name="Year plan" active={tab}>
      {tab === 'Year plan' && <Annual key={`${annualYear}:${JSON.stringify(plans[annualYear])}`} year={annualYear} {...props} />}
    </Panel>
    <Panel name="Find dates" active={tab}>
    <div className="planFields">
      <label>Goal<NativeSelect value={goal} onChange={event => setGoal(event.target.value)}>
        <option value="budget">Longest break</option>
        <option value="length">Fewest leave days</option>
      </NativeSelect></label>
      <label>{budget ? 'Max leave days' : 'Min days off'}
        <Input type="number" min="1" inputMode="numeric" value={values[goal]}
          onChange={event => setValues({ ...values, [goal]: event.target.value })} /></label>
      <details className="planDates" open={matchMedia('(min-width: 821px)').matches}>
        <summary>Search period <Icon name="down" /><small>{from && to ? spanLabel(from, to) : 'Choose dates'}</small></summary>
        <div><label>From<DatePicker min={today} value={from} onValueChange={date => { setFrom(date); if (date > to) setTo(date) }} /></label>
        <label>Through<DatePicker min={from} value={to} onValueChange={setTo} /></label></div>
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
      {weekends.length > 0 && <Button className="plain nextWeekend" onClick={() => { setFree(false); setWeekendYear(+weekends[0].first.slice(0,4)); setTab('Long weekends') }}>
        Next long weekend: {spanLabel(weekends[0].first, weekends[0].last)} <Icon name="right" />
      </Button>}
    </Options>}
    </Panel>
    <Panel name="Long weekends" active={tab}>
      <div className="row weekendFilter">
        <div className="row periodNav">
          <h3>{weekendYear}</h3>
          <Button aria-label="Previous year" disabled={weekendYear <= current} onClick={() => setWeekendYear(weekendYear - 1)}><Icon name="left" /></Button>
          <Button aria-label="Next year" disabled={weekendYear >= 2099} onClick={() => setWeekendYear(weekendYear + 1)}><Icon name="right" /></Button>
        </div>
        <label><Checkbox checked={free} onCheckedChange={checked => setFree(checked)} />No extra leave only</label>
      </div>
      <small>Choose a month to see breaks that need at most one leave day.</small>
      {timeline.length ? <Options key={weekendYear} timeline={weekendYear} options={timeline} {...props} /> :
        <p>No matching long weekends this year.</p>}
    </Panel>
  </Dialog>
}
