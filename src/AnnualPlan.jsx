import { Button } from '@/components/ui/button'
import { TripWeather } from './TripWeather.jsx'
import { CalendarKey } from './CalendarKey.jsx'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isSaturdayOff, leaveBalance, localDay, rangeDays } from './month.js'
import { annualPlan, applyYear, availableDaysOff, calendarEvent, carriedLeave, coversSeason, extendBreaks, resumeDraft, saturdaySchedule, seasonTargets, selectedBreaks, yearPlans } from './planner.js'
import { regions } from './holidays.js'
import { useHolidays } from './Holidays.jsx'
import { Confirm, Form, Icon, downloadFile } from './ui.jsx'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { YearGrid } from './YearGrid.jsx'

export function SaturdayHint({ dates, marks, plans, today, show }) {
  const { t, shortDate } = useLanguage()
  const months = new Map(dates.map(date => [date.slice(0, 7), date]))
  for (const year of new Set(dates.map(d => d.slice(0, 4)))) {
    for (const h of saturdaySchedule(marks, plans, year, today)) {
      const date = months.get(h.date.slice(0, 7))
      if (date && !h.taken && !h.planned) return <Button type="button" className="plain saturdayHint"
        onClick={() => show({ date, holiday: h.date })}>
        {t('planner.saveDay', { date: shortDate(h.date) })} <Icon name="right" />
      </Button>
    }
  }
}

function usePlanStorage({ year, saved, plan, pool, reserve, selection, extras, commit, done, setError }) {
  const { minimum, region, summer } = plan
  const unchanged = saved && Object.keys(plan).every(k => JSON.stringify(saved[k] ?? (k === 'off' ? {} : undefined)) === JSON.stringify(plan[k]))
  const draft = JSON.stringify({ dates: selection, off: extras, pool, reserve, minimum, region, summer })
  const previous = useRef(draft)
  useEffect(() => {
    if (previous.current === draft) return
    previous.current = draft
    const removedOff = Object.fromEntries(Object.entries(saved?.off ?? {}).filter(([d]) => !extras[d]))
    const next = unchanged ? null :
      { dates: selection, base: saved?.dates ?? [], removedOff, pool, reserve, minimum, region, summer }
    commit(current => ({ planDrafts: { ...current.planDrafts, [year]: next } }), true)
      .catch(() => setError({ key: 'planner.draftFailed' }))
  }, [draft])
  async function save() {
    setError('')
    try {
      await commit(current => {
        const latest = yearPlans(current)
        if (JSON.stringify(latest[year]) !== JSON.stringify(saved)) throw Object.assign(new Error(), { key: 'planner.planChanged', params: {} })
        if (plan.dates.length || Object.keys(plan.off).length) latest[year] = plan
        else delete latest[year]
        return { plans: [], yearPlans: latest, planDrafts: { ...current.planDrafts, [year]: null } }
      })
    } catch (e) { setError(e) }
  }
  async function apply({ approved }) {
    await commit(current => ({ ...applyYear(current, localDay(), year, plan, !!approved),
      planDrafts: { ...current.planDrafts, [year]: null } }))
    done()
  }
  return { unchanged, save, apply }
}

export function Annual({ year, data, today, commit, done, showSaturday, plans, confirmLeave, openYear }) {
  const { t, shortDate, monthName, spanLabel, dateList, markLabel, errorText } = useLanguage()
  const [saved] = useState(plans[year])
  const [initial] = useState(() => resumeDraft(saved, data.planDrafts?.[year]))
  const left = leaveBalance(data.marks, data.allowances, String(year)).left
  const [pool, setPool] = useState(String(Math.max(0, Math.min(initial?.pool ?? 366, left ?? initial?.pool ?? 20))))
  const [reserve, setReserve] = useState(String(initial?.reserve ?? 0))
  const [minimum, setMinimum] = useState(initial?.minimum ?? 4)
  const [region, setRegion] = useState(initial?.region ?? data.region ?? '')
  const [summer, setSummer] = useState(initial?.summer ?? '')
  const [selection, select] = useState(initial?.dates ?? [])
  const [suggesting, setSuggesting] = useState(false)
  const [largeDates, setLargeDates] = useState(() => matchMedia('(pointer: coarse)').matches)
  const [highlight, setHighlight] = useState('')
  const [hovered, setHovered] = useState('')
  const [extras, setExtras] = useState(initial?.off ?? {})
  const [moving, setMoving] = useState('')
  function relocate(proposal) {
    if (!proposal) return setError({ key: 'planner.overlap' })
    setError('')
    select(proposal.selection)
    showSuggestions(false)
  }
  const off = useMemo(() => availableDaysOff(data.marks, today, extras), [data.marks, today, extras])
  const offDates = Object.keys(off)
  const swaps = offDates.filter(date => isSaturdayOff(off[date]))
  const [error, setError] = useState('')
  const { periods, feed } = useHolidays(data, year, year, region)
  const winter = periods.find(p => p.kind === 'winter' && p.first)
  const valid = [pool, reserve].every(v => v !== '' && Number.isInteger(+v) && +v >= 0) &&
    +pool <= Math.max(0, left ?? 366) && +reserve <= +pool
  const options = useMemo(() => selectedBreaks(data.marks, today, year, selection, off), [data.marks, today, year, selection, off])
  const dates = useMemo(() => options.flatMap(o => o.dates), [options])
  const suggestions = useMemo(() => suggesting && valid
    ? annualPlan({ ...data, marks: { ...data.marks, ...off } }, today, year, +pool, +reserve, minimum, region, summer, feed, dates)
    : [], [data.marks, data.allowances, data.schoolOverrides, today, year, pool, reserve, minimum, region, summer, feed, valid, suggesting, dates, off])
  const active = hovered || highlight
  const preview = suggestions.find(o => o.first === active)
  const confirming = !suggesting && active
    ? new Set(active === 'all' ? dates : options.find(o => o.first === active)?.dates) : null
  const suggestedDays = suggestions.flatMap(o => o.dates)
  const targets = suggesting && valid ? seasonTargets(year, periods, summer, minimum, today, { ...data.marks, ...off }, dates) : []
  const missing = targets.filter(t => !suggestions.some(o => coversSeason(o, t, minimum)))
  const season = target => target.label ?? t(target.kind === 'summerMonth' ? 'planner.summerHoliday' : 'planner.summerBreak')
  const days = new Set(options.flatMap(o => rangeDays(o.first, o.last).map(d => d.date)))
  const paid = new Set(dates)
  const carry = carriedLeave(data, today)
  const plan = { dates, pool: +pool, reserve: +reserve, minimum, region, summer, off }
  const { unchanged, save, apply } = usePlanStorage({
    year, saved, plan, pool, reserve, selection, extras, commit, done, setError
  })
  const excess = dates.length + +reserve - +pool
  const logged = useMemo(() => Object.assign({}, ...Object.entries(data.history ?? {})
    .filter(([month, row]) => month.startsWith(String(year)) && !row.stale).map(([,row]) => row.daily)), [data.history, year])
  const conflicts = [...dates, ...swaps].filter(date => logged[date])
  const extra = useMemo(() => valid && excess < 0 && !suggesting &&
    extendBreaks(options, data.marks, today, year, off, logged)[0], [options, data.marks, today, year, off, logged, valid, excess, suggesting])
  const ready = valid && (dates.length > 0 || swaps.length > 0) && excess <= 0
  const excluded = selection.length - dates.length + Object.keys(extras).length - offDates.length
  function previewEvents(key) {
    return {
      onPointerEnter: e => { if (e.pointerType === 'mouse') setHovered(key) },
      onPointerLeave: () => setHovered(''),
      onFocus: () => { setHovered(''); setHighlight(key) },
      onBlur: e => { if (!e.currentTarget.contains(e.relatedTarget)) setHighlight('') }
    }
  }
  function showSuggestions(show) {
    setHighlight('')
    setHovered('')
    setSuggesting(show)
  }
  function accept(newDates) {
    select([...dates, ...newDates])
    showSuggestions(false)
  }
  function toggle(date, end) {
    setError('')
    if (date !== end) {
      const [first, last] = [date, end].sort()
      const next = new Set(dates)
      for (const day of rangeDays(first, last)) {
        if (!day.regular || data.marks[day.date] || off[day.date]) continue
        if (paid.has(date)) next.delete(day.date)
        else next.add(day.date)
      }
      select([...next].sort())
      return
    }
    if (off[date]) {
      const next = { ...off }
      delete next[date]
      setExtras(next)
      select(dates)
      return
    }
    select(paid.has(date) ? dates.filter(d => d !== date) : [...dates, date])
  }
  return <>
    <div className="yearToolbar">
      <div className="row periodNav">
        <NativeSelect aria-label={t('planner.planYear')} value={year} onChange={e => openYear(+e.target.value)}>
          {Array.from({ length: 2100 - +today.slice(0, 4) }, (_, i) => +today.slice(0, 4) + i).map(y =>
            <option key={y} value={y}>{y !== year && plans[y] ? t('planner.savedYear', { year: y }) : y}</option>)}
        </NativeSelect>
        <Button aria-label={t('planner.previousYear')} disabled={year <= +today.slice(0, 4)} onClick={() => openYear(year - 1)}><Icon name="left" /></Button>
        <Button aria-label={t('planner.nextYear')} disabled={year >= 2099} onClick={() => openYear(year + 1)}><Icon name="right" /></Button>
      </div>
    <div className="annualFields">
      <label>{t('planner.availableDays')}<Input aria-label={t('planner.availableDays')} type="number" min="0" max={Math.max(0, left ?? 366)} value={pool} onChange={e => setPool(e.target.value)} /></label>
      <label>{t('planner.reserve')}<Input type="number" min="0" max={pool} value={reserve} onChange={e => setReserve(e.target.value)} /></label>
      {suggesting && <><label>{t('planner.shortest')}<NativeSelect value={minimum} onChange={e => setMinimum(+e.target.value)}>
        {[3, 4, 5, 7, 9, 14].map(n => <option value={n} key={n}>{t('planner.days', { count: n })}</option>)}</NativeSelect></label>
      <label>{t('planner.winter')}<NativeSelect value={region} onChange={e => setRegion(e.target.value)}>
        <option value="">{t('planner.any')}</option>{regions.map(r => <option key={r}>{r}</option>)}</NativeSelect></label>
      <label>{t('planner.summerHoliday')}<NativeSelect value={summer} onChange={e => setSummer(e.target.value)}>
        <option value="">{t('planner.schoolHolidays')}</option>
        <option value="any">{t('planner.any')}</option>
        {['06','07','08','09'].map(m => <option key={m} value={m}>{monthName(`${year}-${m}`).split(' ')[0]}</option>)}
      </NativeSelect></label></>}
    </div>
      <Button className="toggleSuggest" aria-expanded={suggesting} aria-controls={suggesting ? 'suggestions' : undefined}
        onClick={() => showSuggestions(!suggesting)}>{suggesting ? t('planner.back') : t('planner.suggest')}</Button>
    </div>
    <div className="yearLegend">
      <CalendarKey className="yearKey" />
      <Button className="plain largeDates" aria-pressed={largeDates} onClick={() => setLargeDates(!largeDates)}>
        <Icon name={largeDates ? 'shrink' : 'expand'} />{t('common.largeDates')}
      </Button>
    </div>
    {carry && year === +today.slice(0, 4) && <small className="Short">{t('planner.carry', { count: carry.left, deadline: shortDate(carry.deadline) })}</small>}
    <div className="annualResult" data-large={largeDates}>
        <YearGrid {...{year, today, marks: data.marks, paid, days, off, toggle, excess, periods, preview, confirming, logged, options, relocate, moving, setMoving, showSaturday}} />
        <div className="annualList">
          <h3 aria-live="polite" id="planTotals" tabIndex={-1}>{days.size ? t('planner.total', { count: days.size, toBook: dates.length + swaps.length }) : t('planner.noDates')}</h3>
          {moving && <Button className="plain" onClick={() => setMoving('')}>{t('planner.newStart')} · {t('common.cancel')}</Button>}
          <small>{[valid && excess <= 0 && t('planner.available', { count: -excess }), valid && excess <= 0 && +reserve > 0 && t('planner.reserved', { count: +reserve }), data.planDrafts?.[year] && !unchanged && t('planner.draft')].filter(Boolean).join(' · ')}</small>
          {conflicts.length > 0 && <small className="danger">{t('planner.conflicts', { dates: dateList(conflicts.sort()) })}</small>}
          {excluded > 0 && <small className="Short">{t('planner.excluded', { count: excluded })}</small>}
          {!valid ? <small role="alert">{t('planner.invalidPool', { max: Math.max(0, left ?? 366) })}</small>
            : excess > 0 ? <small role="alert">{t('planner.overBudget', { count: excess })}</small>
            : null}
          {suggesting ? <div id="suggestions">
            <h4>{t('planner.suggestions')}</h4>
            <small role="status">{region && !winter && t('planner.noWinter')}{' '}
              {suggestions.length ? missing.length
                ? t('planner.missing', { count: minimum, periods: missing.map(season).join(', ') })
                : t('planner.preview') : valid && (excess >= 0
                ? t('planner.noBudget') : t('planner.noFit'))}</small>
            <div className="proposalList">
              {suggestions.map(o => <div key={o.first} className="proposal" {...previewEvents(o.first)}>
                <Button className="plain previewDates" aria-pressed={preview === o} onClick={e => {
                  setHighlight(o.first)
                  const row = e.currentTarget.parentElement
                  if (matchMedia('(max-width: 840px)').matches) requestAnimationFrame(() => row.scrollIntoView({ block: 'nearest' }))
                }}>
                  <b>{spanLabel(o.first, o.last, false)}</b>
                  <small>{t('planner.total', { count: o.length, toBook: o.cost })}</small>
                  {targets.map(target => coversSeason(o, target, minimum) && <small key={target.kind}>{season(target)}</small>)}
                </Button>
                <Button aria-label={t('planner.applyDates', { dates: spanLabel(o.first, o.last) })} onClick={() => accept(o.dates)}>{t('planner.apply')}</Button>
                {preview === o && <small className="previewInfo">{t('planner.add', { dates: dateList(o.dates) })}</small>}
              </div>)}
            </div>
            {suggestions.length > 1 && <Button className="primary" onClick={() => accept(suggestedDays)}>{t('planner.applyAll', { count: suggestedDays.length })}</Button>}
          </div> : <>
          <div className="yearActions">
            <Button type="button" className="plain" disabled={!days.size} onClick={() => { setMoving(''); select([]); setExtras({}) }}>{t('planner.clear')}</Button>
            {!!options.length && <Button className="plain" onClick={() => downloadFile(`time-off-${year}.ics`,
              new Blob([calendarEvent(options, t('planner.eventTitle'))], { type: 'text/calendar;charset=utf-8' }))}>{t('planner.export')}</Button>}
            {unchanged && options.filter(o => o.cost).length > 1 &&
              <Button className="plain" {...previewEvents('all')} onClick={() => confirmLeave(dates[0], dates.at(-1))}>{t('planner.confirmAll')}</Button>}
          </div>
          {extra && <Button className="extendPlan" onClick={() => accept(extra.dates)}>
            {t('planner.extend', { date: shortDate(extra.date), before: extra.before, count: extra.length })}
          </Button>}
          <details open={matchMedia('(min-width: 841px)').matches}>
            <summary>{t('planner.toBook')} <Icon name="right" /></summary>
            <div className="bookDates" tabIndex={0} role="region" aria-label={t('planner.toBook')}>
              {!options.length && <small>{t('planner.pickDates')}</small>}
              {options.map(o => <div className="bookPeriod" key={o.first}><b>{spanLabel(o.first, o.last)}</b>
                <small>{t('planner.daysOff', { count: o.length })} · {o.cost ? t('planner.bookDates', { dates: dateList(o.dates) }) : t('planner.noPaid')}</small>
                {swaps.filter(d => d >= o.first && d <= o.last).map(d => <small key={d}>{shortDate(d)}: {markLabel(off[d])}</small>)}
                {o.cost > 0 && <Button className="plain movePeriod" onClick={() => setMoving(o.dates[0])}>{t('planner.move')}</Button>}
                <TripWeather option={o} city={data.city} />
                {o.cost > 0 && o.dates.every(d => saved?.dates.includes(d)) &&
                  <Button className="plain confirmDates" {...previewEvents(o.first)} onClick={() => confirmLeave(o.dates[0], o.dates.at(-1))}>{t('planner.confirm')} <Icon name="right" /></Button>}
              </div>)}
            </div>
          </details>
          {saved && !days.size ? <Confirm action={t('planner.remove')} message={t('planner.removePrompt', { year })} onConfirm={save}>
            <Button className="saveYear">{t('planner.remove')}</Button>
          </Confirm> : <Button type="button" className="saveYear" disabled={!valid || !days.size || unchanged} onClick={save}>
            {unchanged ? t('planner.saved') : saved ? t('planner.update') : t('planner.save')}
          </Button>}
          {error && <small role="alert">{errorText(error)}</small>}
          {ready && <Form key={swaps.join()} action={swaps.length ? t('planner.bookYear') : t('planner.bookPaid', { count: dates.length })} submit={apply}>
            {swaps.length > 0 && <label className="issued"><Checkbox name="approved" required />
              {t('planner.approveSwaps', { dates: dateList(swaps) })}</label>}
            <SaturdayHint dates={dates} marks={{ ...data.marks, ...off }} plans={plans} today={today} show={showSaturday} />
            {[...dates, ...swaps].some(d => data.closing?.[d.slice(0, 7)]?.sent) && <small className="Short">{t('planner.includesSubmitted')}</small>}
          </Form>}
          </>}
        </div>
      </div>
  </>
}
