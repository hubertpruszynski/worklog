import { Button } from '@/components/ui/button'
import { TripWeather } from './TripWeather.jsx'
import { usePageTab } from './Mobile.jsx'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { isSaturdayOff, localDay, rangeDays, shift } from './month.js'
import { addToPlan, bookDates, bookSaturday, calendarEvent, longWeekends, planLeave, saturdayOptions, saturdaySchedule, savedBreak, yearPlans } from './planner.js'
import { useHolidays } from './Holidays.jsx'
import { Dialog, Form, Icon, Panel, Tabs, downloadFile } from './ui.jsx'
import { Annual, SaturdayHint } from './AnnualPlan.jsx'
import { CalendarKey } from './CalendarKey.jsx'
import { confirmedLeave, dateTone } from './plannerLabels.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'

function showDetails(event) {
  if (!matchMedia('(max-width: 840px)').matches) return
  const section = event.currentTarget.closest('.planOptions')
  requestAnimationFrame(() => {
    const detail = section.querySelector('.breakDetail')
    detail?.querySelector('.backToChoices')?.focus({ preventScroll: true })
    detail?.scrollIntoView({ block: 'start' })
  })
}

function BackToChoices() {
  const { t } = useLanguage()
  return <Button className="plain backToChoices" onClick={e => {
    const row = e.currentTarget.closest('.planOptions').querySelector('.breakRow[aria-pressed=true]')
    row.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'center' })
  }}>
    <Icon name="left" />{t('planner.allOptions')}</Button>
}

function BreakCalendar({ data, option, plans, today }) {
  const { weekday, shortDate, spanLabel, weekendHints, holidayName } = useLanguage()
  const { school } = useHolidays(data, option.first.slice(0, 4), option.last.slice(0, 4))
  const days = rangeDays(option.first, option.last)
  const book = new Set(option.dates)
  const firstYear = +option.first.slice(0, 4), lastYear = +option.last.slice(0, 4)
  const weekends = useMemo(() => {
    const hints = new Map()
    for (let year = firstYear; year <= lastYear; year++)
      for (const [d, label] of weekendHints(data.marks, year, today)) hints.set(d, label)
    return hints
  }, [firstYear, lastYear, data.marks, today, weekendHints])
  const tones = days.map(day => {
    const plan = plans[day.date.slice(0, 4)]
    const planned = plan?.dates.includes(day.date) || plan?.off?.[day.date]
    return dateTone(day, data.marks[day.date], weekends.get(day.date), school(day.date), planned, book.has(day.date))
  })
  return <>
    <div className="breakGrid" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => {
        const label = weekday(`2024-01-0${i + 1}`)
        return <span key={i}>{label[0]}<span>{label.slice(1)}</span></span>
      })}
      {Array.from({ length: (days[0].weekday + 6) % 7 }, (_, i) => <span key={i} />)}
      {days.map(({ date, holiday }, i) => {
        const day = Number(date.slice(-2))
        const withMonth = date === option.first || day === 1
        return <b key={date} data-day={withMonth ? day : undefined}
          title={[holidayName(holiday) || shortDate(date), school(date), weekends.get(date)].filter(Boolean).join(' · ')}
          className={`${tones[i]} ${school(date) && tones[i] !== 'schoolDay' ? 'schoolOverlap' : ''}`}>
          {withMonth ? <span className="withMonth">{spanLabel(date, date, false)}</span> : day}
        </b>
      })}
    </div>
    <CalendarKey tones={new Set(tones)} breaks={[...new Set(days.map(d => school(d.date)).filter(Boolean))]} />
  </>
}

function PlanButton({ option, saturday, plans, openYear, setAnnualYear, commit }) {
  const { t, errorText } = useLanguage()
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
    } catch (e) { setError(e) }
  }
  return <>
    {included ? years.map(year => <Button key={year} className="openYear" onClick={() => openYear(+year)}>
      <Icon name="check" />{t('planner.openYear', { year })}</Button>) :
      <Button className="addYear" onClick={add}>{t('planner.addYear')}</Button>}
    {error && <small role="alert">{errorText(error)}</small>}
  </>
}

function SaturdayBooking({ source, data, today, commit, done, picked, pick, plans, openYear, setAnnualYear }) {
  const { t, spanLabel, shortDate, labels } = useLanguage()
  const { date, taken } = source
  const options = useMemo(() => saturdayOptions(data.marks, date, today), [data.marks, date, today])
  const choice = options.find(o => o.date === (picked ?? source.planned)) ?? options[0]
  async function apply({ approved }) {
    if (choice.later && !approved) throw Object.assign(new Error(), { key: 'planner.confirmPeriod', params: {} })
    await commit(current => bookSaturday(current, date, choice, localDay()))
    done()
  }
  if (taken) return <section className="breakDetail">
    <BackToChoices />
    <h3>{t('planner.dayOff', { date: spanLabel(taken, taken) })}</h3>
    <p>{t('planner.bookedFor', { date: spanLabel(date, date) })}</p>
    <small>{t('planner.moveDay')}</small>
  </section>
  if (!choice) return <section className="breakDetail"><BackToChoices />{t('planner.noEligible')}</section>
  return <section className="breakDetail">
    <BackToChoices />
    <h3>{spanLabel(choice.first, choice.last)}</h3>
    <p>{t('planner.daysOff', { count: choice.length })} · {t('planner.noPaid')}</p>
    <BreakCalendar {...{ data, plans, today }} option={{ ...choice, dates: [choice.date] }} />
    <Form key={choice.date} submit={apply} action={choice.mark === 'lieu' ? t('planner.link') :
      choice.mark === 'paid' ? t('planner.replace') : t('planner.bookDay')}>
      <label>{t('planner.dayFor', { date: shortDate(date) })}
        <NativeSelect name="dayOff" value={choice.date} onChange={event => pick(event.target.value)}>
          {[false, true].map(later => {
            const group = options.filter(o => o.later === later)
            return group.length > 0 && <optgroup key={String(later)} label={later ? t('planner.nextMonth') : t('planner.sameMonth')}>
              {group.map(o => <option key={o.date} value={o.date}>
                {[spanLabel(o.date, o.date, false), t('planner.daysOff', { count: o.length }), o.mark && labels[o.mark]].filter(Boolean).join(' · ')}
              </option>)}
            </optgroup>
          })}
        </NativeSelect>
      </label>
      <small>{choice.mark === 'paid' ? t('planner.returnDay') :
        choice.mark === 'lieu' ? t('planner.linkEffect') : t('planner.hoursEffect')}</small>
      {choice.later && <label className="issued Short"><Checkbox name="approved" required />
        {t('planner.approvePeriod')}</label>}
      {data.closing?.[choice.date.slice(0, 7)]?.sent && <small className="Short">{t('planner.submitted')}</small>}
    </Form>
    {choice.date >= today && <div className="row planActions">
      <PlanButton key={choice.date} option={{ first: choice.date, last: choice.date }} saturday={date} {...{ plans, openYear, setAnnualYear, commit }} />
      <TripWeather option={choice} city={data.city} />
    </div>}
  </section>
}

function Saturdays({ year, setYear, data, today, suggested, suggest, plans, ...props }) {
  const { t, shortDate, spanLabel, holidayName } = useLanguage()
  const holidays = useMemo(() => saturdaySchedule(data.marks, plans, year, today), [data.marks, plans, year, today])
  const selected = holidays.find(h => h.date === suggested?.holiday) ??
    holidays.find(h => !h.taken && !h.expired) ??
    holidays.findLast(h => h.taken) ?? holidays[0]
  const booked = holidays.filter(h => h.taken).length
  const planned = holidays.filter(h => h.planned).length
  const past = holidays.filter(h => h.expired && !h.taken).length
  const pending = holidays.length - booked - planned - past
  return <>
    <div className="row weekendFilter">
      <div className="row periodNav">
      <h3>{year}</h3>
      <Button aria-label={t('planner.previousYear')} disabled={year <= 2000} onClick={() => setYear(year - 1)}><Icon name="left" /></Button>
      <Button aria-label={t('planner.nextYear')} disabled={year >= 2099} onClick={() => setYear(year + 1)}><Icon name="right" /></Button>
      </div>
      <b>{t('planner.saturdayTotal', { count: holidays.length, booked, pending })}
        {planned > 0 && <> · {t('planner.saturdayPlans', { count: planned })}</>}
        {past > 0 && <> · {t('planner.unassigned', { count: past })}</>}</b>
    </div>
    <small>{holidays.length ? t('planner.agreeFirst') : t('planner.noSaturdays')}</small>
    {selected && <div className="planOptions">
      <div className="breakList">
        {holidays.map(h => <Button key={h.date} className="breakRow" aria-pressed={h === selected} onClick={e => {
          if (h !== selected) suggest({ holiday: h.date })
          showDetails(e)
        }}>
          <span>{shortDate(h.date)} · {holidayName(h.holiday)}
            <small>{h.taken ? t('planner.booked', { date: spanLabel(h.taken, h.taken) }) :
              h.planned ? t('planner.saturdayPlan', { date: spanLabel(h.planned, h.planned) }) :
              h.expired ? t('planner.past') : t('planner.chooseDay')}</small>
          </span>
          <Icon name={h.taken ? 'check' : 'right'} />
        </Button>)}
      </div>
      <SaturdayBooking key={selected.date} source={selected} picked={selected.date === suggested?.holiday ? suggested.date : undefined}
        pick={date => suggest({ holiday: selected.date, date })} {...{ data, today, plans, ...props }} />
    </div>}
  </>
}

function Option({ option, remaining = option.remaining, data, today, commit, done, showSaturday, plans, openYear, setAnnualYear }) {
  const { t, spanLabel, dateList, compact } = useLanguage()
  const { first: start, last, length, cost, dates, reason } = option
  async function apply() {
    await commit(current => {
      const fresh = savedBreak(current, start, last, localDay())
      if (fresh.reason || fresh.dates.join() !== dates.join()) throw Object.assign(new Error(), { key: 'planner.datesChanged', params: {} })
      const marks = { ...current.marks }
      for (const date of dates) marks[date] = 'paid'
      return bookDates(current, marks)
    })
    done()
  }
  return <section className="breakDetail">
    <BackToChoices />
    <h3>{spanLabel(start, last)}</h3>
    <p>{t('planner.daysOff', { count: length })} · {cost ? t('planner.paidDays', { count: cost }) : t('planner.noExtra')}</p>
    <BreakCalendar {...{ data, plans, option, today }} />
    {reason && <p className="Short">{t(reason.key, reason.params)}</p>}
    {cost > 0 && !reason && <Form submit={apply} action={t('planner.bookLeave')}>
      <SaturdayHint dates={dates} marks={data.marks} plans={plans} today={today} show={showSaturday} />
      {Object.entries(remaining).map(([year, left]) => {
        const book = dates.filter(d => d.startsWith(year))
        if (!book.length) return null
        return <p key={year}><b>{t('planner.bookIn', { year })}</b> {dateList(book)}
          <small>{t('planner.less', { hours: compact(book.length * 8 * 3600) })}{left != null && <> · {t('planner.paidLeft', { count: left - book.length })}</>}</small>
        </p>
      })}
      {dates.some(date => data.closing?.[date.slice(0, 7)]?.sent) &&
        <small className="Short">{t('planner.submitted')}</small>}
    </Form>}
    <div className="row planActions">
      {!reason && <PlanButton {...{ option, plans, openYear, setAnnualYear, commit }} />}
      <TripWeather option={option} city={data.city} />
      <Button className="plain" onClick={() => downloadFile(`time-off-${start}.ics`,
        new Blob([calendarEvent(option, t('planner.eventTitle'))], { type: 'text/calendar;charset=utf-8' }))}>{t('planner.download')}</Button>
    </div>
  </section>
}

function Options({ options, children, timeline, selection, ...props }) {
  const { t, monthName, spanLabel, holidayName, labels } = useLanguage()
  const localSelection = useState('')
  const [picked, pick] = selection ?? localSelection
  const selected = options.find(o => o.first + o.last === picked) ?? options.find(o => !o.reason) ?? options[0]
  const list = useRef(null)
  useLayoutEffect(() => {
    if (!timeline || !list.current) return
    const el = list.current
    const row = el.querySelector('[aria-pressed=true]')
    const top = row.offsetTop - el.firstChild.offsetHeight
    if (top < el.scrollTop || row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = top
  }, [timeline, selected])
  if (!selected) return null
  return <div className="planOptions">
    <div className="alternatives">
    {timeline && <nav className="weekendAxis" aria-label={t('planner.byMonth')}>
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
      <div className="breakRow"><span>{t('planner.dates')}</span><span>{t('planner.offColumn')}</span><span>{t('planner.leaveColumn')}</span></div>
      {options.map(o => <Button key={o.first + o.last} data-start={o.first} className="breakRow" aria-pressed={o === selected}
        onClick={e => { pick(o.first + o.last); showDetails(e) }}>
        <span>{spanLabel(o.first, o.last)}
          <small>{o.reason ? t(o.reason.key, o.reason.params) : o.holidays.map(holidayName).join(' · ') || (o.cost ? labels.paid : t('planner.alreadyOff'))}</small>
        </span>
        <b><span aria-hidden="true">{o.length}</span><span className="sr">{t('planner.daysOff', { count: o.length })}</span></b>
        <span><span aria-hidden="true">{o.cost}</span><span className="sr">{t('planner.paidDays', { count: o.cost })}</span></span>
      </Button>)}
    </div>
    {children}
    </div>
    <Option key={selected.first + selected.last} option={selected} {...props} />
  </div>
}

const plannerTabs = ['Year plan', 'Find dates', 'Long weekends', 'Saturdays']

export function LeavePlanner({ data, today, year, holiday, commit, close, done = close, initialTab, confirmLeave, page }) {
  const { t, spanLabel } = useLanguage()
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
    ? 'planner.invalidRange'
    : to >= shift(from, 0, 24) ? 'planner.tooLong'
    : !Number.isInteger(amount) || amount < 1 ? 'planner.invalidAmount' : ''
  const result = useMemo(() => !error && planLeave(data, from, to, goal, amount),
    [error, data.marks, data.allowances, from, to, goal, amount])
  const [free, setFree] = useState(false)
  const [pickedWeekend, pickWeekend] = useState('')
  const [weekendYear, setWeekendYear] = useState(() => weekends.length ? Number(weekends[0].first.slice(0, 4)) : annualYear)
  const timeline = useMemo(() => tab !== 'Long weekends' ? [] :
    longWeekends(data, today, weekendYear).filter(o => !free || !o.cost), [tab, data.marks, data.allowances, today, weekendYear, free])
  const props = { data, today, commit, done, showSaturday, plans, openYear, setAnnualYear, confirmLeave }
  return <Dialog view="planner" page={page} title={t('planner.title')} close={close} tabs={[tab, setTab]}>
    <Tabs label={t('planner.tabs')} names={plannerTabs} />
    <Panel name="Saturdays" active={tab}>
      {tab === 'Saturdays' && <Saturdays year={holidayYear} setYear={setHolidayYear} {...props} suggested={suggested} suggest={suggest} />}
    </Panel>
    <Panel name="Year plan" active={tab}>
      {tab === 'Year plan' && <Annual key={`${annualYear}:${JSON.stringify(plans[annualYear])}`} year={annualYear} {...props} />}
    </Panel>
    <Panel name="Find dates" active={tab}>
    <div className="planFields">
      <label>{t('planner.goal')}<NativeSelect value={goal} onChange={event => setGoal(event.target.value)}>
        <option value="budget">{t('planner.longest')}</option>
        <option value="length">{t('planner.fewest')}</option>
      </NativeSelect></label>
      <label>{budget ? t('planner.maxLeave') : t('planner.minOff')}
        <Input type="number" min="1" inputMode="numeric" value={values[goal]}
          onChange={event => setValues({ ...values, [goal]: event.target.value })} /></label>
      <details className="planDates" open={matchMedia('(min-width: 841px)').matches}>
        <summary>{t('planner.period')} <Icon name="down" /><small>{from && to ? spanLabel(from, to) : t('planner.chooseDates')}</small></summary>
        <div><label>{t('planner.from')}<DatePicker min={today} value={from} onValueChange={date => { setFrom(date); if (date > to) setTo(date) }} /></label>
        <label>{t('planner.through')}<DatePicker min={from} value={to} onValueChange={setTo} /></label></div>
      </details>
    </div>
    <div role="status">
      {error ? <p className="danger">{t(error)}</p> : <>
        <small>{Object.entries(result.remaining).filter(([, left]) => left != null).map(([y, left]) =>
          t('planner.left', { year: y, count: Math.max(0, left) })).join(' · ')}</small>
        {!result.options.length && <p>{t('planner.noResults')}</p>}
      </>}
    </div>
    {result && <Options key={`${from}-${to}-${goal}-${amount}`} {...result} {...props}>
      {weekends.length > 0 && <Button className="plain nextWeekend" onClick={() => {
        setFree(false)
        const { first, last } = weekends[0]
        setWeekendYear(+first.slice(0,4))
        pickWeekend(first + last)
        setTab('Long weekends')
      }}>
        {t('planner.nextWeekend', { dates: spanLabel(weekends[0].first, weekends[0].last) })} <Icon name="right" />
      </Button>}
    </Options>}
    </Panel>
    <Panel name="Long weekends" active={tab}>
      <div className="row weekendFilter">
        <div className="row periodNav">
          <h3>{weekendYear}</h3>
          <Button aria-label={t('planner.previousYear')} disabled={weekendYear <= current} onClick={() => setWeekendYear(weekendYear - 1)}><Icon name="left" /></Button>
          <Button aria-label={t('planner.nextYear')} disabled={weekendYear >= 2099} onClick={() => setWeekendYear(weekendYear + 1)}><Icon name="right" /></Button>
        </div>
        <label><Checkbox checked={free} onCheckedChange={checked => setFree(checked)} />{t('planner.freeOnly')}</label>
      </div>
      <small>{t('planner.chooseMonth')}</small>
      {timeline.length ? <Options key={weekendYear} timeline={weekendYear} options={timeline} selection={[pickedWeekend, pickWeekend]} {...props} /> :
        <p>{t('planner.noWeekends')}</p>}
    </Panel>
  </Dialog>
}
