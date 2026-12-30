import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { useEffect, useState } from 'react'
import { holidayFeed, publicDifferences, regions, schoolBreaks, validFeed } from './holidays.js'
import { shortDate } from './month.js'
import { Form, Icon } from './ui.jsx'

const pending = new Map()
const cacheKey = year => `worklog:holidays:PL:${year}`
function cached(year) {
  try {
    const feed = JSON.parse(localStorage.getItem(cacheKey(year)))
    if (validFeed(year, feed)) return feed
  } catch { /* Offline storage may be disabled. */ }
}

function refresh(year) {
  if (!pending.has(year)) {
    pending.set(year, holidayFeed(year).then(feed => {
      try { localStorage.setItem(cacheKey(year), JSON.stringify(feed)) } catch { /* Use in memory. */ }
      return feed
    }).finally(() => pending.delete(year)))
  }
  return pending.get(year)
}

export function useHolidays(data, start, end = start, region = data.region) {
  const [results, setResults] = useState({})
  const enabled = !!data.showSchool
  useEffect(() => {
    if (!enabled) return
    let active = true
    function load() {
      for (let year = +start; year <= +end; year++) {
        const feed = cached(year)
        const update = result => {
          if (active) setResults(old => ({ ...old, [year]: result }))
        }
        if (feed && Date.now() - feed.time < 7 * 86400000) update({ feed })
        else {
          update({ feed, loading: true })
          refresh(year).then(fresh => update({ feed: fresh }), () => update({ feed, failed: true }))
        }
      }
    }
    load()
    window.addEventListener('online', load)
    return () => { active = false; window.removeEventListener('online', load) }
  }, [enabled, start, end])
  const periods = []
  for (let year = +start; year <= +end; year++) {
    periods.push(...schoolBreaks(year, region, data.schoolOverrides, enabled ? results[year]?.feed : undefined))
  }
  const school = date => enabled && periods.find(p => date >= p.first && date <= p.last)?.label
  return { periods, school, ...results[start] }
}

function BreakDates({ period, year, commit, onError }) {
  const [editing, edit] = useState(false)
  const { key, label, first, last, source } = period
  async function save(dates) {
    if (dates && (!dates.first || !dates.last)) throw new Error('Choose both dates.')
    if (dates && dates.last < dates.first) throw new Error('The end date must be on or after the start date.')
    await commit(data => {
      const schoolOverrides = { ...data.schoolOverrides }
      if (dates) schoolOverrides[key] = dates
      else delete schoolOverrides[key]
      return { schoolOverrides }
    })
    edit(false)
  }
  const bounds = { min: `${year}-01-01`, max: `${year}-12-31` }
  return <div className="schoolPeriod">
    <Button className="plain" aria-expanded={editing} onClick={() => edit(!editing)}>
      <span>{label}<small>{first ? `${shortDate(first)} – ${shortDate(last)} · ${source}` : 'No dates available'}</small></span>
      {editing ? 'Cancel' : first ? 'Edit' : 'Add'}
    </Button>
    {editing && <Form submit={save} action="Save dates">
      <div className="schoolDates">
        <label>From<DatePicker {...bounds} name="first" defaultValue={first} /></label>
        <label>To<DatePicker {...bounds} name="last" defaultValue={last} /></label>
      </div>
      {source === 'Custom' && <Button type="button" onClick={() => save(null).catch(onError)}>Restore automatic dates</Button>}
    </Form>}
  </div>
}

export function Holidays({ data, commit, onError }) {
  const change = patch => commit(patch).catch(onError)
  const [year, setYear] = useState(+data.month.slice(0, 4))
  const { periods, feed, loading, failed } = useHolidays(data, year)
  const diff = data.showSchool && publicDifferences(year, feed)
  return <details id="holidays" name="app-options">
    <summary>School breaks & holidays <Icon name="right" /></summary>
    <label className="issued"><Checkbox checked={!!data.showSchool}
      onCheckedChange={checked => change({ showSchool: checked })} />Show school breaks in calendar and planner</label>
    <small>Underlined dates are school breaks. They don’t change work hours, leave or invoices.</small>
    <label>Winter break province
      <NativeSelect id="region" value={data.region ?? ''} onChange={e => change({ region: e.target.value })}>
        <option value="">National breaks only</option>{regions.map(r => <option key={r}>{r}</option>)}
      </NativeSelect>
    </label>
    <small>Year plan favors Christmas, winter and summer breaks on ties. Settings and date corrections apply on this device.</small>
    {data.showSchool && <>
      <div className="row periodNav">
        <b>{year}</b>
        <Button aria-label="Previous school calendar year" disabled={year <= 1900} onClick={() => setYear(year - 1)}><Icon name="left" /></Button>
        <Button aria-label="Next school calendar year" disabled={year >= 2099} onClick={() => setYear(year + 1)}><Icon name="right" /></Button>
      </div>
      {periods.filter(p => p.kind !== 'winter' || data.region).map(period =>
        <BreakDates key={period.key} {...{ period, year, commit, onError }} />)}
      <div role="status">
        {loading && <small>Checking OpenHolidays…</small>}
        {failed && <small>OpenHolidays unavailable.{feed && ' Using saved dates.'}</small>}
        {diff ? diff.extra.length || diff.missing.length ? <small className="Short">
          Public holidays differ. Worklog keeps its own calendar.
          {!!diff.extra.length && ` OpenHolidays only: ${diff.extra.map(shortDate).join(', ')}.`}
          {!!diff.missing.length && ` Worklog only: ${diff.missing.map(shortDate).join(', ')}.`}
        </small> : <small>Public holidays match Worklog’s Polish calendar.</small>
          : !loading && <small>Public holiday comparison unavailable.</small>}
      </div>
      <small>Custom dates take priority over official dates and online estimates.</small>
    </>}
  </details>
}
