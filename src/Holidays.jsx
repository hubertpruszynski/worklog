import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { useEffect, useState } from 'react'
import { holidayFeed, publicDifferences, regions, schoolBreaks, validFeed } from './holidays.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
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
  const { t } = useLanguage()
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
    const breaks = schoolBreaks(year, region, data.schoolOverrides, enabled ? results[year]?.feed : undefined)
    periods.push(...breaks.map(period => ({ ...period, label: t(`school.${period.kind}`) })))
  }
  const school = date => enabled && periods.find(p => date >= p.first && date <= p.last)?.label
  return { periods, school, ...results[start] }
}

function BreakDates({ period, year, commit, onError }) {
  const { t, spanLabel } = useLanguage()
  const [editing, edit] = useState(false)
  const { key, label, first, last, source } = period
  async function save(dates) {
    if (dates && (!dates.first || !dates.last)) throw Object.assign(new Error(), { key: 'school.bothDates', params: {} })
    if (dates && dates.last < dates.first) throw Object.assign(new Error(), { key: 'school.dateOrder', params: {} })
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
      <span>{label}<small>{first ? t(`school.${source}`, { dates: spanLabel(first, last, false) }) : t('school.noDates')}</small></span>
      {editing ? t('common.cancel') : first ? t('school.edit') : t('school.add')}
    </Button>
    {editing && <Form submit={save} action={t('school.save')}>
      <div className="schoolDates">
        <label>{t('school.from')}<DatePicker {...bounds} name="first" defaultValue={first} /></label>
        <label>{t('school.to')}<DatePicker {...bounds} name="last" defaultValue={last} /></label>
      </div>
      {source === 'custom' && <Button type="button" onClick={() => save(null).catch(onError)}>{t('school.restore')}</Button>}
    </Form>}
  </div>
}

export function Holidays({ data, commit, onError }) {
  const { t, dateList } = useLanguage()
  const change = patch => commit(patch).catch(onError)
  const [year, setYear] = useState(+data.month.slice(0, 4))
  const { periods, feed, loading, failed } = useHolidays(data, year)
  const diff = data.showSchool && publicDifferences(year, feed)
  return <details id="holidays" name="app-options">
    <summary>{t('school.title')} <Icon name="right" /></summary>
    <label className="issued"><Checkbox checked={!!data.showSchool}
      onCheckedChange={checked => change({ showSchool: checked })} />{t('school.show')}</label>
    <small>{t('school.overlay')}</small>
    <label>{t('school.province')}
      <NativeSelect id="region" value={data.region ?? ''} displayValue={data.region || t('school.national')} onChange={e => change({ region: e.target.value })}>
        <option value="">{t('school.national')}</option>{regions.map(r => <option key={r}>{r}</option>)}
      </NativeSelect>
    </label>
    <small>{t('school.preferences')}</small>
    {data.showSchool && <>
      <div className="row periodNav">
        <b>{year}</b>
        <Button aria-label={t('school.previousYear')} disabled={year <= 1900} onClick={() => setYear(year - 1)}><Icon name="left" /></Button>
        <Button aria-label={t('school.nextYear')} disabled={year >= 2099} onClick={() => setYear(year + 1)}><Icon name="right" /></Button>
      </div>
      {periods.filter(p => p.kind !== 'winter' || data.region).map(period =>
        <BreakDates key={period.key} {...{ period, year, commit, onError }} />)}
      <div role="status">
        {loading && <small>{t('school.checking')}</small>}
        {failed && <small>{feed ? t('school.cached') : t('school.unavailable')}</small>}
        {diff ? diff.extra.length || diff.missing.length ? <small className="Short">
          {t('school.different')}
          {!!diff.extra.length && <> {t('school.extra', { dates: dateList(diff.extra) })}</>}
          {!!diff.missing.length && <> {t('school.missing', { dates: dateList(diff.missing) })}</>}
        </small> : <small>{t('school.match')}</small>
          : !loading && <small>{t('school.noComparison')}</small>}
      </div>
      <small>{t('school.priority')}</small>
    </>}
  </details>
}
