import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Amount, Icon } from './ui.jsx'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { shift } from './month.js'
import { workPatterns } from './trends.js'

function Heatmap({ dates, go, disabled, names, selected }) {
  const { t, monthName, shortDate, longDate, compact } = useLanguage()
  const [picked, setPicked] = useState(() => dates.find(d => d.date === selected)?.date ?? dates.findLast(d => d.seconds > 0)?.date ?? dates[0].date)
  const [largeDates, setLargeDates] = useState(() => matchMedia('(pointer: coarse)').matches)
  const scroller = useRef(null)
  useLayoutEffect(() => {
    const box = scroller.current
    const day = box.querySelector('[aria-pressed=true]').getBoundingClientRect()
    box.scrollLeft += day.left - box.getBoundingClientRect().left + (day.width - box.clientWidth) / 2
  }, [largeDates])
  const active = dates.find(d => d.date === picked)
  const offset = (new Date(dates[0].date).getUTCDay() + 6) % 7
  function navigate(e) {
    const step = { ArrowRight: 7, ArrowLeft: -7, ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    e.currentTarget.children[dates.indexOf(active) + offset + step]?.focus()
  }
  return <>
    <div className="heatBox" data-large={largeDates} style={{ '--weeks': Math.ceil((dates.length + offset) / 7) }}>
      <div className="heatWeek">{names.map(n => <span key={n}>{n}</span>)}</div>
      <div className="heatScroller" ref={scroller}>
        <div className="heatMonths">{dates.filter(d => d.date.endsWith('-01')).map(d =>
          <span key={d.date}>{monthName(d.date.slice(0,7)).slice(0,3)}</span>)}</div>
        <div className="heat" role="group" aria-label={t('year.heatmap')} onKeyDown={navigate}>
          {Array.from({ length: offset }, (_, i) => <span key={i} />)}
          {dates.map(({date, seconds, stale}) => {
            const label = `${longDate(date)} · ${seconds == null ? t(stale ? 'year.outdated' : 'year.unknownHours') : compact(seconds)}`
            return <button key={date} type="button" aria-label={label} title={label} tabIndex={picked === date ? 0 : -1}
              aria-pressed={picked === date} data-level={seconds == null ? '-' : !seconds ? 0 : seconds < 14400 ? 1 : seconds < 28800 ? 2 : seconds === 28800 ? 3 : 4}
              onClick={() => setPicked(date)} onFocus={() => setPicked(date)} />
          })}
        </div>
      </div>
    </div>
    <div className="row heatScale">
      <Button className="plain" disabled={disabled} onClick={() => go(picked)}>{shortDate(picked)} · {active.seconds == null ? t(active.stale ? 'year.outdated' : 'year.unknownHours') : compact(active.seconds)} <Icon name="right" /></Button>
      <Button className="plain largeDates" aria-pressed={largeDates} onClick={() => setLargeDates(!largeDates)}>
        <Icon name={largeDates ? 'shrink' : 'expand'} />{t('common.largeDates')}
      </Button>
      <small><i data-level="-" />{t('year.unknownHours')}</small>
      <small>{compact(0)} <i data-level="0"/><i data-level="1"/><i data-level="2"/><i data-level="3"/><i data-level="4"/> {t('year.overEight')}</small>
    </div>
  </>
}

export function Patterns({ data, year, today, go, load, disabled }) {
  const { t, monthName, weekday, compact, balance } = useLanguage()
  const names = Array.from({ length: 7 }, (_, i) => weekday(shift('2024-01-01', i)))
  const hours = n => n == null ? '—' : compact(n)
  const stats = workPatterns(data, year, today)
  const { ranked, months } = stats
  const missing = months.filter(m => m.prior == null && year > 2000 && `${year-1}${m.month.slice(4)}` <= today.slice(0,7))
  const prior = months.filter(m => m.logged != null && m.prior != null)
  const delta = prior.reduce((s, m) => s + m.logged - m.prior, 0)
  const peak = Math.max(1, ...months.map(m => Math.abs(m.change)))
  return <div className="patterns">
    <div className="row yearHeading"><b>{t('year.worked', { count: stats.worked })}</b><small>{t('year.streak', { count: stats.longest })}</small></div>
    <Heatmap dates={stats.dates} go={go} disabled={disabled} names={names} selected={data.selected?.[data.month]} />
    <p>{t(stats.repeatedWeekend ? 'year.repeatedWeekend' : 'year.weekendWork')}: <b>{t('year.days', { count: stats.weekend })}</b>
      {' · '}{t(stats.repeatedLeave ? 'year.repeatedLeave' : 'year.leaveWork')}: <b>{t('year.days', { count: stats.leave })}</b></p>
    {!!ranked.length && <details>
      <summary>{t('year.highest', { day: names[ranked[0].day], time: hours(ranked[0].average) })} <Icon name="right" /></summary>
      {ranked.map(({day,count,average}) => <div className="row weekdayTrend" key={day}>
        {names[day]}<progress max={ranked[0].average} value={average} aria-label={names[day]} />
        {hours(average)} <small>({t('year.worked', { count })})</small>
      </div>)}
    </details>}
    <h3>{t('year.overtime')}</h3>
    <small>{t('year.overtimeHelp')}</small>
    {prior.length > 0 && <p>{t('year.comparison', { time: balance(delta), year: year - 1, count: prior.length })}</p>}
    {!!missing.length && <Button className="plain" disabled={disabled} onClick={() => load(missing.map(m =>
      ({ month: `${year-1}${m.month.slice(4)}` })))}>{t('year.loadPrior', { year: year - 1 })}</Button>}
    <table className="projectDiff"><thead><tr><th>{t('year.month')}</th><th>{year-1}</th><th>{year}</th><th>{t('year.balance')}</th></tr></thead>
      <tbody>{months.map(m => <tr key={m.month}>
        <th>{monthName(m.month).slice(0,3)}</th><td>{hours(m.prior)}</td><td>{m.stale ? t('year.outdated') : hours(m.logged)}</td>
        <td>{m.change != null && <svg viewBox="-50 0 100 8" aria-hidden="true">
          <rect y="0" x={Math.min(0, m.change / peak * 50)} width={Math.abs(m.change) / peak * 50} height="8" fill={m.change < 0 ? 'var(--warning)' : 'var(--success)'} />
          <path d="M0 0v8" stroke="var(--muted)" /></svg>}
          {m.change == null ? '—' : balance(m.change)}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

export function Finance({ values, year }) {
  const { t, monthName } = useLanguage()
  return <div className="finance">
    <dl className="checklist">
      <div><dt>{t('year.netForecast', { year })}</dt><dd><Amount cents={values.estimate} /></dd></div>
      <div><dt>{t('year.invoiced')}</dt><dd><Amount cents={values.issued} /></dd></div>
      <div><dt>{t('year.hourly')}</dt><dd>{values.hourly == null ? '—' : <Amount cents={values.hourly} />}</dd></div>
    </dl>
    <small>{t('year.financeHelp')}</small>
    <details>
      <summary>{t('year.rates')} <Icon name="right" /></summary>
      <dl className="checklist">{values.changes.map(c => <div key={c.date}><dt>{c.date === 'initial' ? t('year.initialRate') : monthName(c.date)}</dt>
        <dd>{c.type === 'B2B' ? <Amount cents={c.base}/> : t('year.employment')}</dd></div>)}</dl>
    </details>
    <table className="projectDiff"><thead><tr><th>{t('year.month')}</th><th>{t('year.net')}</th><th>{t('year.perHour')}</th></tr></thead>
      <tbody>{values.months.map(m => <tr key={m.month}><th>{monthName(m.month).slice(0,3)}
        <small>{t(m.issued ? 'year.issued' : 'year.estimate')}</small></th>
        <td>{m.net == null ? '—' : <Amount cents={m.net} />}</td>
        <td>{m.rate == null ? '—' : <Amount cents={m.rate} />}</td></tr>)}</tbody>
    </table>
  </div>
}
