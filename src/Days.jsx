import { Button } from '@/components/ui/button'
import { useTouchDates } from './Mobile.jsx'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { duration, isSaturdayOff, shift } from './month.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { yearPlans } from './planner.js'
import { Dialog, Icon } from './ui.jsx'
import { dateTone } from './plannerLabels.js'
import { CalendarKey } from './CalendarKey.jsx'
import { useHolidays } from './Holidays.jsx'
import { DayCard } from './DayCard.jsx'
import { dailyPace, finishTime } from './trends.js'
import { analyze, matches, spaces, submissionChanged, weeks as weekTotals, weekStatus } from './insights.js'

const statusClass = {
  extra: 'Extra', off: 'Off', upcoming: 'Upcoming', complete: 'Complete',
  short: 'Short', missing: 'Missing', today: 'Today', onLeave: 'On', unavailable: 'Unavailable'
}

function Review({ result, selected, select, period, known, sync, data, available }) {
  const { t, compact, shortDate } = useLanguage()
  const { required, due, deficit, issues, missing, short, conflicts } = result
  const context = period && <b className="period">{period}</b>
  const record = data.closing?.[data.month]
  if (record?.closed && (!known || (!issues.length && !deficit))) {
    const saved = data.history?.[data.month]
    const verified = known && available && record.sent && record.baseline && record.billing && saved?.hashes && !saved.stale
    const changed = verified && submissionChanged(data, data.month)
    return <div className={`reviewLine ${!verified ? 'unknown' : changed ? 'Short' : ''}`}>
      {verified && <Icon name={changed ? 'alert' : 'check'} />}
      <div>{context}{t(!verified ? 'calendar.unverified' : changed ? 'calendar.changed' : 'calendar.matchesReport')}</div>
    </div>
  }
  if (!known || (!issues.length && !deficit)) {
    const neutral = !known || !due
    let message
    if (!known) message = t(sync === 'loading' ? 'calendar.checking' : 'calendar.refresh')
    else if (!due) message = t(required ? 'calendar.notDue' : 'calendar.notRequired')
    else message = period ? t('calendar.met') : t('calendar.onTrack', { time: compact(due) })
    return <div className={`reviewLine ${neutral ? 'unknown' : ''}`}>
      {!neutral && <Icon name="check" />}
      <div>{context}{message}</div>
    </div>
  }
  const next = issues[(issues.indexOf(selected) + 1) % issues.length]
  const counts = [missing.length && t('calendar.missingDays', { count: missing.length }),
    short.length && t('calendar.shortDays', { count: short.length }),
    conflicts.length && t('calendar.conflicts', { count: conflicts.length })].filter(Boolean)
  return <div className={`reviewLine ${missing.length ? 'Missing' : 'Short'}`}>
    <Icon name="alert" />
    <div>{context}<b>{deficit ? t('calendar.toLog', { time: compact(deficit) }) : t('calendar.workOnLeave')}</b>
      <span>{deficit && !period ? t('calendar.due', { time: compact(due) }) + ' · ' : ''}{counts.join(' · ') || t('calendar.shortfall')}</span>
    </div>
    {next && next !== selected && <Button className="plain" onClick={() => select(next)} aria-label={t('calendar.review', { date: shortDate(next.date) })}>
      {shortDate(next.date)} <Icon name="right" />
    </Button>}
  </div>
}

function Day({ day, known, monthMet, today, selected, select, edit, match, school, planned, tone, weekend, full }) {
  const { t, dayLabel, statusLabel, shortDate, compact, elapsed } = useLanguage()
  const { date, seconds, target, gap, kind, holiday } = day
  const label = dayLabel(day)
  const status = known ? day.status : 'unavailable'
  const note = gap && monthMet ? t('calendar.dayBalance', { time: compact(gap) })
    : status === 'short' ? t('calendar.shortBy', { time: compact(gap) }) : status === 'onLeave' ? t('calendar.workOnLeave')
    : target && known && status !== 'today' && statusLabel(status)
  const warning = known && (gap || status === 'onLeave')
  const title = [shortDate(date), label, known ? elapsed(seconds) : t('calendar.noData'), note, school, weekend, planned?.label].filter(Boolean).join(', ')
  function caption() {
    if (gap && monthMet) return t('calendar.dayGap', { time: duration(gap) })
    if (status === 'short') return t('calendar.shortBy', { time: duration(gap) })
    if (status === 'missing') return statusLabel(status)
    if (status === 'onLeave') return t('calendar.workOnLeave')
    if (isSaturdayOff(kind)) return t('calendar.forSaturday', { date: kind.slice(4, 11) === date.slice(0, 7) ? Number(kind.slice(-2)) : shortDate(kind.slice(4)) })
    if (kind === 'holiday') return t('calendar.holidayHint')
    if (kind === 'lieu') return t('calendar.timeOff')
    if (!target && (kind || holiday)) return holiday === 'boxingDay' ? t('calendar.boxingDay') : label
    if (planned) return t('calendar.plannedDay')
    if (weekend && day.regular && !kind) return t('calendar.bridge')
  }
  return <Button className={`day ${statusClass[status]} ${target ? '' : 'off'}`}
    tabIndex={selected ? 0 : -1} data-match={match}
    data-date={date} data-planned={planned?.kind} data-saturday-off={isSaturdayOff(day.kind) || undefined}
    aria-pressed={selected} aria-current={date === today ? 'date' : undefined}
    title={t('calendar.editHint', { title })} aria-description={title}
    aria-controls={full ? undefined : 'details'} aria-haspopup={full ? 'dialog' : undefined}
    onClick={event => {
      // WebKit does not focus buttons on pointer clicks.
      event.currentTarget.focus({ preventScroll: true })
      select(day, event.shiftKey)
    }} onDoubleClick={() => edit(date)}>
    <span className="dayTop"><span className={tone ? tone + (school && tone !== 'schoolDay' ? ' schoolOverlap' : '') : undefined}>{Number(date.slice(-2))}{date === today && <em>{statusLabel('today')}</em>}</span>
      {warning ? <Icon name="alert" /> : (status === 'complete' || status === 'extra') && <Icon name="check" />}
      {!target && !warning && status !== 'extra' && (kind || holiday) && <Icon name="calendar" />}
    </span>
    <span className="dayNote">{caption()}</span>
    <strong>{!known ? '—' : seconds > 0 && seconds < 60 ? `${seconds} s` : duration(seconds - seconds % 60)}</strong>
  </Button>
}

function Issue({ log, write }) {
  const { t, clock } = useLanguage()
  const time = clock(log.time)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 2000)
    return () => clearTimeout(timer)
  }, [message])
  async function copy() {
    try { await navigator.clipboard.writeText(log.key); setMessage('calendar.copied') }
    catch { setMessage('calendar.copyFailed') }
  }
  return <div className="issue">
    <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(log.key)}`}>{log.key}</a>
    <Button className="plain" aria-label={t('calendar.copyIssue', { key: log.key })} title={t('calendar.copyKey')} onClick={copy}>
      <Icon name={message === 'calendar.copied' ? 'check' : 'duplicate'} />
    </Button>
    <small>{time}</small>
    {write && <Button className="plain" aria-label={t('calendar.editEntry', { key: log.key, time })} title={t('calendar.editWorklog')}
      onClick={() => write(log.date, log)}><Icon name="edit" /></Button>}
    {message && <small role="status" className={message === 'calendar.copied' ? 'sr' : 'danger'}>{t(message)}</small>}
  </div>
}

function Space({ group, expanded, write }) {
  const { t, compact } = useLanguage()
  const { name, total, logs } = group
  const [limit, setLimit] = useState(20)
  return <details open={expanded}>
    <summary><Icon name="right" /><span>{name}</span><b>{compact(total)}</b></summary>
    {logs.slice(0, limit).map((log, i) => <div className="entry" key={log.id ?? i}>
      <Issue log={log} write={write} />
      <b>{compact(log.seconds)}</b><span>{log.summary}</span>
      {log.comment && <span className="comment" dir="auto">{log.comment}</span>}
    </div>)}
    {logs.length > limit && <Button onClick={() => setLimit(limit + 20)}>{t('calendar.more')}</Button>}
  </details>
}

function Entries({ logs, expandAll, write, logTime }) {
  const { t } = useLanguage()
  const groups = spaces(logs)
  const [all, setAll] = useState(!!expandAll)
  const list = useRef(null)
  function toggle() {
    for (const element of list.current.querySelectorAll('details')) element.open = !all
    setAll(!all)
  }
  return <div ref={list} className="entries" aria-label={t('calendar.spaces')} role="group" onToggle={() => {
    if (list.current) setAll(!list.current.querySelector('details:not([open])'))
  }}>
    {(logTime || groups.length > 1) && <div className="row entryActions">
      {logTime}
      {groups.length > 1 && <Button className="plain toggleSpaces" onClick={toggle}>{t(all ? 'calendar.collapse' : 'calendar.expand')}</Button>}
    </div>}
    {groups.map(group => <Space key={group.name} group={group} expanded={expandAll || groups.length === 1} write={write} />)}
  </div>
}

function WeeklyBalance({ week, monthMet }) {
  const { t, balance, compact, shortDate } = useLanguage()
  if (!week) return <td className="weekly">—</td>
  const status = weekStatus(week, monthMet)
  const ok = status === 'met'
  const title = t('calendar.weekThrough', { date: shortDate(week.to), logged: compact(week.total), required: compact(week.required) })
  if (status === 'off') return <td className="weekly" title={title}>{t('calendar.noTarget')}</td>
  return <td className="weekly" title={title}>
    {status === 'covered' ? <span>{t('calendar.week')}</span> :
      <span className={ok ? 'met' : 'Missing'}><Icon name={ok ? 'check' : 'alert'} />{t(ok ? 'calendar.weekMet' : 'calendar.weekShort')}</span>}
    {balance(week.balance)}
  </td>
}

function Details({ day, known, monthMet, edit, sync, move, last, note, expanded, setExpanded, full, write, school, planned, confirmLeave }) {
  const { t, weekday, shortDate, longDate, compact, dayLabel } = useLanguage()
  const { date, seconds, logs, status, target, gap } = day
  const panel = useRef(null)
  const pending = useDeferredValue(date) !== date || (!known && sync === 'loading')
  const title = `${weekday(date)}, ${shortDate(date)}`
  const info = <div role="status" className="dayInfo">
    <span><span className="sr">{shortDate(date)}: </span>
      {dayLabel(day)} · {known ? duration(seconds) : '—'}{target && ` / ${duration(28800)}`}
      {known && logs.length > 0 && <> · {t('calendar.entryCount', { count: logs.length })}</>}
    </span>
    {known && gap > 0 && (monthMet ? <b>{t('calendar.dayBalance', { time: compact(gap) })}</b>
      : <b className={statusClass[status]}>{t(status === 'missing' ? 'calendar.missingBy' : 'calendar.shortBy', { time: compact(gap) })}</b>)}
    {known && status === 'onLeave' && <b className="On">{t('calendar.loggedOnLeave')}</b>}
    {school && <span className="schoolDay">{school}</span>}
  </div>
  const logTime = write && <Button className="logTime" onClick={() => write(date)}>{t('calendar.logTime')}</Button>
  const content = expandAll => <div className="dayScroll" key={date}>
    {planned && <div className="row plannedInfo">{planned.label}
      {planned.kind === 'leave' && <Button className="plain" onClick={() => confirmLeave(date, date)}>{t('calendar.confirmLeave')} <Icon name="right" /></Button>}
    </div>}
    {!logs.length && logTime}
    {note && <p className="privateNote"><b>{t('calendar.note')}</b> {note}</p>}
    {pending ? <p className="pending" role="status"><span className="spinner" />{t('calendar.loading')}</p>
      : !known ? <p>{t('calendar.unavailable')}</p>
      : logs.length ? <Entries logs={logs} expandAll={expandAll} write={write} logTime={logTime} />
      : !gap && <p>{t('calendar.empty')}</p>}
  </div>
  return <>
    {!full && <section id="details" ref={panel} className="paper" aria-labelledby="selectedDay">
      <div className="row heading">
        <h2 id="selectedDay">{title}</h2>
        <Button className="plain" data-edit={date} onClick={() => edit(date)}><Icon name="edit" />{t('calendar.editDay')}</Button>
        <Button className="plain" id="expandDay" aria-label={t('calendar.expandDay')} title={t('calendar.expandDay')} aria-haspopup="dialog"
          onClick={() => setExpanded(true)}><Icon name="expand" /></Button>
      </div>
      {info}
      {content(false)}
    </section>}
    {expanded && <Dialog view="day" title={t('calendar.fullDate', { date: longDate(date), year: date.slice(0, 4) })} origin={full ? undefined : panel} close={() => setExpanded(false)}>
      <div className="row dayTools">
        <Button aria-label={t('calendar.previousDay')} disabled={date.endsWith('-01')} onClick={() => move(-1)}><Icon name="left" /></Button>
        <Button aria-label={t('calendar.nextDay')} disabled={last} onClick={() => move(1)}><Icon name="right" /></Button>
        <Button className="plain" onClick={() => edit(date)}><Icon name="edit" />{t('calendar.editDay')}</Button>
      </div>
      {info}{content(true)}
    </Dialog>}
  </>
}

function Today({ result, today, known, available, data, edit, write, card, planned, confirmLeave, school }) {
  const { t, statusLabel, longDate, compact, dayLabel } = useLanguage()
  const day = result.days.find(d => d.date === today)
  const pace = available && dailyPace(result, data.history, today)
  return <section className="todayPage">
    <div className="todayHero">
      <div className="row"><h1>{statusLabel('today')}</h1><span>{longDate(today)}</span></div>
      <p>{dayLabel(day)}{school && ` · ${school}`}</p>
      <div><strong>{known ? compact(day.seconds) : '—'}</strong> {day.target ? t('calendar.ofTarget', { target: compact(28800) }) : t('calendar.logged')}</div>
      {day.target && known && <progress aria-label={t('calendar.dailyHours')} value={day.seconds} max="28800" />}
      {pace && day.target && !data.display?.hideForecast && <p>{!pace.needed ? t('calendar.todayMet') :
        finishTime(pace.needed, today, Date.now()) ? t('calendar.todayLeft', { time: compact(pace.needed) }) :
          t('calendar.behind')}</p>}
      {day.status === 'onLeave' && <p>{t('calendar.loggedOnLeave')}</p>}
    </div>
    <div className="row">
      <Button onClick={() => edit(today)}><Icon name="edit" />{t('calendar.editDay')}</Button>
      {write && <Button onClick={() => write(today)} className="primary">{t('calendar.logTime')}</Button>}
      {planned?.kind === 'leave' && <Button onClick={() => confirmLeave(today, today)}>{t('calendar.confirmLeave')}</Button>}
    </div>
    {planned && <p>{planned.label}</p>}
    {data.notes?.[today] && <p className="privateNote"><b>{t('calendar.note')}</b> {data.notes[today]}</p>}
    {card}
    <section className="paper">
      <h2>{t('calendar.worklogs')}</h2>
      {day.logs.length ? <Entries logs={day.logs} expandAll write={write} /> : <p>{t(known ? 'calendar.empty' : 'calendar.unavailable')}</p>}
    </section>
  </section>
}

export function Days({ result, known, today, todayView, available, period, syncStatus, edit, sync, children, data, selected, choose, search, searchYear, closeSearch, expanded, setExpanded, full, moveMonth, write, confirmLeave, direction }) {
  const { t, weekday, shortDate, spanLabel, markLabel, weekendHints, compact } = useLanguage()
  const { days } = result
  const year = data.month.slice(0, 4)
  const plan = yearPlans(data)[year]
  const { school, periods } = useHolidays(data, year)
  const weekends = useMemo(() => weekendHints(data.marks, +year, today), [weekendHints, data.marks, year, today])
  function planned(date) {
    if (!plan) return
    if (plan.dates.includes(date) && !data.marks[date]) return { kind: 'leave', label: t('calendar.plannedLeave') }
    if (isSaturdayOff(plan.off?.[date])) return { kind: 'saturday', label: t('calendar.plannedOff', { mark: markLabel(plan.off[date]) }) }
    if (plan.off?.[date] === 'free') return { kind: 'free', label: t('calendar.plannedBreak') }
  }
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const touchDates = useTouchDates(edit, select, setExpanded, write, planned, confirmLeave, todayView)
  const start = useRef(null)
  function swipe(event) {
    const origin = start.current
    start.current = null
    if (!origin || event.touches.length || touchDates.suppress.current || touchDates.anchor) return
    const grid = event.currentTarget.parentElement
    if (grid.scrollWidth > grid.clientWidth) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - origin.clientX, dy = touch.clientY - origin.clientY
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 2) moveMonth(dx < 0 ? 1 : -1)
  }
  function focusDay(date) {
    const button = touchDates.table.current?.querySelector(`[data-date="${date}"]`)
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function dismissSearch() {
    closeSearch()
    focusDay(selected.date)
  }
  function select(day, range = false, focus = false) {
    if (!day) return
    if (range) {
      const [from, to] = [selected.date, day.date].sort()
      return edit(from, to)
    }
    choose(day.date)
    if (focus) return focusDay(day.date)
    if (full) setExpanded(true)
    if (!full && !expanded && window.matchMedia('(max-width: 960px) and (pointer: coarse)').matches) {
      document.getElementById('details').scrollIntoView({ block: 'nearest' })
    }
  }
  function move(n) {
    select(days[days.indexOf(selected) + n])
  }
  const navigate = useEffectEvent(e => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 7, ArrowUp: -7 }[e.key]
    if (!n) return
    if (expanded) {
      if (Math.abs(n) !== 1 || e.target.closest('dialog')?.id !== 'day-modal') return
      if (e.target.isContentEditable || e.target.matches('input, textarea, select')) return
      e.preventDefault()
      return move(n)
    }
    if (!e.target.matches('body, #days button.day, #prev, #next, #expandDay')) return
    if (document.querySelector('dialog[open], [role=alertdialog]')) return
    e.preventDefault()
    const current = e.target.dataset.date || selected.date
    const index = days.findIndex(day => day.date === current)
    select(days[index + n], false, true)
  })
  useEffect(() => {
    if (todayView) return
    document.addEventListener('keydown', navigate)
    return () => document.removeEventListener('keydown', navigate)
  }, [todayView])
  const duplicates = filter && search ? analyze(days.flatMap(day => day.logs)).duplicates : []
  const found = search ? days.map(day => matches(day, query, filter, duplicates)) : []
  const filtering = search && known && (query.trim() || filter)
  const count = found.filter(value => value != null).length
  const total = found.reduce((sum, n) => sum + n, 0)
  const offset = (days[0].weekday + 6) % 7
  const weekdays = Array.from({ length: 7 }, (_, i) => weekday(shift(days[0].date, i - offset)))
  const weeks = Math.ceil((offset + days.length) / 7)
  const weekly = !data.display?.hideWeekly
  const totals = weekly && known ? weekTotals(days, today) : []
  const monthMet = known && result.total >= result.plan
  const sections = {
    c: !full && !data.display?.hideDayCard && <DayCard key="card" date={todayView ? today : selected.date} today={today} city={data.city}
      display={data.display} dates={data.personalDates} />,
    d: <Details key="details" day={selected} known={known} monthMet={monthMet} edit={edit} sync={sync} move={move} last={selected === days.at(-1)} note={data.notes?.[selected.date]}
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
    <section className="monthSheet" aria-label={t('calendar.dailyWorklogs')}>
      {search ? <div className="row finder" onKeyDown={e => {
        if (e.key === 'Escape') {
          e.preventDefault()
          dismissSearch()
        }
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') select(days[found.findIndex(v => v != null)])
      }}>
        <Input autoFocus aria-label={t('calendar.find')} placeholder={t('calendar.query')} value={query} onChange={e => setQuery(e.target.value)} />
        <label><span className="sr">{t('calendar.filter')}</span><NativeSelect value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">{t('calendar.allDays')}</option>
          {['missing', 'overtime', 'leave', 'weekend', 'duplicates'].map(id => <option key={id} value={id}>{t(`calendar.${id}`)}</option>)}
        </NativeSelect></label>
        <small role="status">{!known ? t('calendar.noData') : count ? t('calendar.matches', { count, time: compact(total) }) : t('calendar.noMatches')}</small>
        <Button className="yearSearch" onClick={() => searchYear(query)}>{t('calendar.searchYear')}</Button>
        <Button className="plain" aria-label={t('calendar.closeSearch')} onClick={dismissSearch}><Icon name="cross" /></Button>
      </div> : <Review result={result} selected={selected} select={select} period={period} known={known} sync={sync} data={data} available={available} />}
      {touchDates.actions}
      {touchDates.anchor && <Button className="rangePrompt" onClick={touchDates.cancel}>{t('calendar.rangePrompt', { date: shortDate(touchDates.anchor) })}</Button>}
      <div className="monthGrid">
      <table ref={touchDates.table} id="days" className={`weeks${weeks}`} aria-label={t('calendar.month')} aria-busy={sync === 'loading'}
        data-range={touchDates.anchor || undefined}
        onContextMenu={e => { if (touchDates.suppress.current) e.preventDefault() }}
        onClickCapture={e => { if (touchDates.suppress.current && e.detail) { touchDates.suppress.current = false; e.stopPropagation() } }}
        onTouchStart={e => { start.current = e.touches.length === 1 ? e.touches[0] : null }}
        onTouchCancel={() => { start.current = null }} onTouchEnd={swipe}>
        <thead><tr>{weekdays.map((name, i) => <th key={i} scope="col">{name}</th>)}{weekly && <th className="weekly" scope="col" title={t('calendar.weeklyBalance')}>{t('calendar.balance')}</th>}</tr></thead>
        <tbody>{Array.from({ length: weeks }, (_, week) => <tr key={week}>
          {weekdays.map((_, i) => {
            const day = days[week * 7 + i - offset]
            return <td key={i} data-inrange={day && (day.date === touchDates.anchor || (day.date >= touchDates.from && day.date <= touchDates.to)) || undefined}>{day && <Day day={day} known={known} monthMet={monthMet} today={today} selected={selected === day} select={touchDates.choose} edit={edit}
              planned={planned(day.date)} school={school(day.date)} tone={tones[week * 7 + i - offset]} weekend={weekends.get(day.date)}
              full={full} match={filtering ? found[week * 7 + i - offset] != null : undefined} />}</td>
          })}
          {weekly && <WeeklyBalance week={totals[week]} monthMet={monthMet} />}
        </tr>)}</tbody>
      </table>
      </div>
      {!full && <Button className="openDay" onClick={() => setExpanded(true)}
        onTouchStart={e => { start.current = e.touches.length === 1 ? e.touches[0] : null }}
        onTouchCancel={() => { start.current = null }}
        onTouchEnd={e => {
          if (start.current && !e.touches.length && start.current.clientY - e.changedTouches[0].clientY > 36) setExpanded(true)
          start.current = null
        }}>
        <Icon name="down" />{t('calendar.details', { date: shortDate(selected.date) })}
      </Button>}
    </section>
    <div className={order ? 'sidePanel customOrder' : 'sidePanel'}>
      {[...(order || 'tdc')].map(key => sections[key])}
    </div>
  </div></>
}
