import { useEffect, useState } from 'react'
import { Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Dialog } from './ui.jsx'
import { localDay } from './month.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { pastPeriods, pastWeather } from './weather.js'
import { useCitySearch } from './useCitySearch.js'

function Archive({ first, last, city }) {
  const { t, locale, spanLabel, hour } = useLanguage()
  const decimal = value => value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const [place, setPlace] = useState(city)
  const [years, setYears] = useState(5)
  const [rows, setRows] = useState(null)
  const { search, reset, results, busy, error } = useCitySearch(true)
  const message = busy ? 'almanac.finding' : results?.length === 0 ? 'almanac.noMatch' : error
  useEffect(() => {
    if (!place) return
    const controller = new AbortController()
    setRows(null)
    pastWeather(place, pastPeriods(first, last, localDay(), years), controller.signal)
      .then(result => { if (!controller.signal.aborted) setRows(result) })
      .catch(() => { if (!controller.signal.aborted) setRows([]) })
    return () => controller.abort()
  }, [first, last, place, years])
  const days = rows?.reduce((sum, row) => sum + row.days, 0)
  const avg = key => decimal(rows.reduce((sum, row) => sum + row[key] * row.days, 0) / days)
  return <section className="tripWeather">
    <h3>{spanLabel(first, last)}</h3>
    <form noValidate onSubmit={search}>
      <Input name="city" onChange={reset} aria-label={t('almanac.destination')} placeholder={t('almanac.world')} maxLength={100} required />
      <Button type="submit">{t('common.search')}</Button>
    </form>
    <div role="status">{message && t(message)}</div>
    {results?.map(p => <Button key={`${p.latitude}:${p.longitude}:${p.name}`} className="plain" onClick={() => {
      setPlace(p); reset()
    }}>{p.name} · {p.area}</Button>)}
    <label className="row">{t('almanac.compare')}
      <NativeSelect value={years} onChange={e => setYears(+e.target.value)}>
        {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{t('almanac.years', { count: i + 1 })}</option>)}
      </NativeSelect>
    </label>
    {place && <><h3>{place.name}</h3><small>{place.area}</small>
      {!rows ? <p role="status">{t('almanac.pastLoading')}</p> : !days ? <p role="status">{t('almanac.noPeriods')}</p> : <>
        <div className="weatherStats">
          <div><b>{avg('high')}°C</b>{t('almanac.avg')}</div>
          <div><b>{avg('sun')} {hour}</b>{t('almanac.sunDay')}</div>
          <div><b>{Math.round(rows.reduce((sum, r) => sum + r.wet, 0) / days * 100)}%</b>{t('almanac.wetDays')}</div>
        </div>
        <div className="weatherTable" role="region" aria-label={t('almanac.byYear')} tabIndex={0}>
          <table><thead><tr><th>{t('almanac.year')}</th><th>{t('almanac.high')}</th><th>{t('almanac.low')}</th><th>{t('almanac.wet')}</th><th>{t('almanac.sun')}</th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.year}><th scope="row">{r.year}</th><td>{decimal(r.high)}°</td><td>{decimal(r.low)}°</td>
              <td>{r.wet}/{r.days}</td><td>{decimal(r.sun)} {hour}</td></tr>)}</tbody></table>
        </div>
        {rows.length < years && <small>{t('almanac.missing', { count: years - rows.length })}</small>}
      </>}
    </>}
    <small>{t('almanac.hint')}</small>
  </section>
}

export function TripWeather({ option, city }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  return <>
    <Button type="button" className="plain tripButton" onClick={() => setOpen(true)}><Sun />{t('almanac.past')}</Button>
    {open && <Dialog view="weather" title={t('almanac.past')} close={() => setOpen(false)}>
      <Archive city={city} first={option.first} last={option.last} />
    </Dialog>}
  </>
}
