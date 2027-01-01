import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { DatePicker } from '@/components/ui/date-picker'
import { useEffect, useState } from 'react'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { Confirm, Dialog, Form, Icon, Panel, Tabs } from './ui.jsx'
import { almanac, polishOccasion, personalEvents } from './almanac.js'
import { airLabel, outlook } from './weather.js'
import { useCitySearch } from './useCitySearch.js'
import calendar from './namedays.txt?raw'
import { anniversaries, drawEvent } from './history.js'
const archives = import.meta.glob('./almanac-data/*.bin', { eager: true, query: '?url', import: 'default' })
const occasionsByLanguage = import.meta.glob('./almanac-data/*.json', { eager: true, import: 'default' })

const names = new Map(calendar.split('\n\n')[0].split('\n').map(line => [line.slice(0, 5), line.slice(6)]))
const degrees = value => Number.isFinite(value) ? `${Math.round(value)}°` : '—'

let cached
async function loadArchive(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('History unavailable')
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
}

function Explore({ date, today, display }) {
  const { t, code } = useLanguage()
  const url = archives[`./almanac-data/${code}-${date.slice(5, 7)}.bin`]
  const [selection, setSelection] = useState()
  const [limit, setLimit] = useState(5)
  useEffect(() => {
    let active = true
    if (cached?.url !== url) cached = { url, request: loadArchive(url) }
    cached.request.then(calendar => {
      if (!active) return
      const { source, people } = calendar[date.slice(5)]
      const events = display.hideHistory ? [] : anniversaries(calendar, date, today)
      setSelection({ url, date, events, source, people: people.filter(([year]) => year <= +date.slice(0, 4)),
        event: events.length ? drawEvent(code, date, events) : null })
    }).catch(() => {
      if (cached?.url === url) cached = null
      if (active) setSelection({ url, failed: true })
    })
    return () => { active = false }
  }, [date, today, code, url, display.hideHistory])
  const ready = selection?.url === url && selection.date === date && !selection.failed
  const { event, events, people, source } = ready ? selection : {}
  function draw() {
    setSelection({ ...selection, event: drawEvent(code, date, events, true) })
  }
  return <>
    {!ready && <p role="status">{t(selection?.url === url && selection.failed ? 'almanac.unavailable' : 'almanac.loading')}</p>}
    {ready && !display.hideHistory && (event ? <section className="onThisDay">
      <div className="row">
        <small>{t('almanac.history')}</small>
        {events.length > 1 && <Button className="plain" onClick={draw}><Icon name="sync" />{t('almanac.another')}</Button>}
      </div>
      <p aria-live="polite" aria-atomic="true"><strong>{event[0]}</strong> {event[1]}</p>
    </section> : <p>{t('almanac.none')}</p>)}
    {!display.hideBirthdays && <details className="birthdays">
      <summary>{t('almanac.birthdays')} <Icon name="right" /></summary>
      {people?.slice(0, limit).map(([year, text, page]) => <p key={page || text}><span>{year}</span> <a target="_blank" rel="noreferrer"
        href={`https://${code}.wikipedia.org/wiki/${encodeURIComponent(page || text.split(',')[0])}`}>{text}</a></p>)}
      {people?.length === 0 && <small>{t('almanac.empty')}</small>}
      {people?.length > limit && <Button onClick={() => setLimit(limit + 10)}>{t('almanac.more')}</Button>}
    </details>}
    {source && <small><a target="_blank" rel="noreferrer" href={source}>{t('almanac.source')}</a> · <a target="_blank"
      rel="noreferrer" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></small>}
  </>
}

function Sky({ label }) {
  const { t } = useLanguage()
  const cloud = <path d="M7 17a4 4 0 1 1 .3-8 6 6 0 0 1 11.6 1.5A3.3 3.3 0 0 1 18 17Z" />
  return <svg viewBox="0 0 24 24" role="img" aria-label={t(`almanac.${label}`)}>
    {label === 'sunny' ? <><circle cx="12" cy="12" r="5" /><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" /></>
      : label === 'clearNight' ? <path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z" />
      : <>{cloud}
        {label === 'partlyCloudy' && <path d="M3 9a4 4 0 0 1 7-4" />}
        {['rain', 'drizzle'].includes(label) && <path d="m8 20-1 2m6-2-1 2m6-2-1 2" />}
        {label === 'snow' && <path d="M7 21h.1m5 0h.1m5 0h.1" strokeWidth="2.7" />}
        {label === 'fog' && <path d="M5 21h14" />}
        {label === 'thunderstorms' && <path d="m14 13-4 6h4l-2 4" />}
      </>}
  </svg>
}

export function CitySearch({ city, save }) {
  const { t, errorText } = useLanguage()
  const [editing, setEditing] = useState(!city)
  const { search, reset, results, busy: searching, error: searchError } = useCitySearch()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = saving || searching
  async function choose(next) {
    setSaving(true)
    setError('')
    try {
      await save({ city: next })
      reset()
      setEditing(!next)
    } catch (e) { setError(e) }
    finally { setSaving(false) }
  }
  return <>
    {city && <div className="row cityTools">
      <span>{city.name}</span>
      <Button className="plain" onClick={() => { setEditing(!editing); reset(); setError('') }} disabled={busy}>{editing ? t('common.cancel') : t('almanac.changeCity')}</Button>
    </div>}
    {editing && <form noValidate onSubmit={search}>
      <div className="row">
        <label>{t('almanac.city')}<Input name="city" required minLength="2" maxLength="90" placeholder={t('almanac.example')} autoComplete="off"
          disabled={saving} onChange={() => { reset(); setError('') }} /></label>
        <Button className="primary" disabled={busy}>{busy ? t('common.wait') : t('common.search')}</Button>
      </div>
      {results?.map(place => <Button className="plain cityResult" key={`${place.latitude}:${place.longitude}:${place.name}`}
        type="button" disabled={busy} onClick={() => choose(place)}>{place.name}<small>{place.area}</small></Button>)}
      {!results?.length && results && <small role="status">{t('almanac.noMatch')}</small>}
      <small>{t('almanac.sharedCity')}</small>
      {city && <Button className="plain danger" type="button" disabled={busy} onClick={() => choose(null)}>{t('almanac.removeCity')}</Button>}
    </form>}
    {(searchError || error) && <p role="alert">{searchError ? t(searchError) : errorText(error)}</p>}
  </>
}

function Confetti() {
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 21 7 9l8 8-12 4ZM5 15l4 4m3-10 2-3-1-3m3 9 3-2h3m-4-4 2-2M7 4h.1M20 16h.1" />
  </svg>
}

function Daylight({ info }) {
  const { t, compact, elapsed } = useLanguage()
  const delta = Math.abs(info.difference)
  return <section className="daylight">
    {info.sunrise && <>
      <dl>
        <div><dt>{t('almanac.sunrise')}</dt><dd>{info.sunrise}</dd></div>
        <div><dt>{t('almanac.sunset')}</dt><dd>{info.sunset}</dd></div>
        <div><dt>{t('almanac.daylight')}</dt><dd>{elapsed(info.length)}</dd></div>
      </dl>
      <small>{!delta ? t('almanac.same') : t(info.difference > 0 ? 'almanac.longer' : 'almanac.shorter', { time: compact(delta) })}</small>
    </>}
    <p>{t(`almanac.${info.moon}`)} <small>{t('almanac.lit', { percent: info.lit })}</small></p>
  </section>
}

export function PersonalDates({ dates = [], save, date, onDraft }) {
  const { t, errorText, personalType, spanLabel } = useLanguage()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  function edit(changes) {
    const next = { ...draft, ...changes }
    setDraft(next)
    onDraft(!!next.title || next.type !== 'Birthday' || next.start !== next.original)
  }
  function finish() {
    setDraft(null)
    onDraft(false)
  }
  async function add({ title, type, start }) {
    if (!title.trim()) throw { key: 'almanac.nameRequired', field: 'title' }
    await save(current => ({ personalDates: [...(current.personalDates ?? []),
      { id: crypto.randomUUID(), title: title.trim(), type, date: start }] }))
    finish()
  }
  return <details className="personal" name="app-options">
    <summary>{t('almanac.private')} {dates.length > 0 && `(${dates.length})`} <Icon name="right" /></summary>
    <small>{t('almanac.annual')}</small>
    {dates.map(item => <div className="row" key={item.id}>
      <span>{item.title}<small>{personalType(item.type)} · {spanLabel(item.date, item.date)}</small></span>
      <Confirm action={t('almanac.removeDate')} message={t('almanac.removeConfirm', { title: item.title })}
        onConfirm={() => save(current => ({ personalDates: current.personalDates.filter(d => d.id !== item.id) })).catch(e => setError(e))}>
        <Button className="plain danger">{t('almanac.remove')}</Button>
      </Confirm>
    </div>)}
    {error && <small role="alert">{errorText(error)}</small>}
    {draft ? <Form action={t('almanac.save')} submit={add} secondary={<Button type="button" onClick={finish}>{t('common.cancel')}</Button>}>
      <small>{t('almanac.saved')}</small>
      <label>{t('almanac.name')}<Input name="title" maxLength="80" required value={draft.title} onChange={e => edit({ title: e.target.value })} /></label>
      <label>{t('almanac.occasion')}<NativeSelect name="type" value={draft.type} onChange={e => edit({ type: e.target.value })}><option value="Birthday">{t('dates.birthday')}</option><option value="Anniversary">{t('dates.anniversary')}</option></NativeSelect></label>
      <label>{t('almanac.original')}<DatePicker name="start" value={draft.start} min="0001-01-01" onValueChange={start => edit({ start })} /></label>
    </Form> : <Button onClick={() => setDraft({ title: '', type: 'Birthday', start: date, original: date })}>{t('almanac.add')}</Button>}
  </details>
}

export function DayCard({ date, today, city, display = {}, dates = [] }) {
  const { t, code, locale, personalType, spanLabel } = useLanguage()
  const showFun = !display.hideFunDays
  const special = personalEvents(dates, date)
  const [tab, setTab] = useState(null)
  const weatherTab = display.hideWeather ? 'Sky' : 'Weather'
  const showWeather = city && (!display.hideWeather || !display.hideSky)
  const explore = !display.hideHistory || !display.hideBirthdays
  const [report, setReport] = useState()
  const specialDay = polishOccasion(date)
  const matches = occasionsByLanguage[`./almanac-data/${code}.json`][date.slice(5)] ?? []
  const occasions = showFun ? [...new Set([specialDay && t(`almanac.${specialDay}`), ...matches].filter(Boolean))] : []
  const headline = occasions[0]?.replace(/^(National|International) | \((US|UK|UN)\)$/g, '')
  const month = date.slice(0, 7)
  const key = city && !display.hideWeather && `${city.latitude}:${city.longitude}:${month}:${today}`
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    const refresh = 30 * 60 * 1000
    let next = 0
    let timer
    async function load() {
      if (document.hidden || Date.now() < next) return
      next = Infinity
      const result = await outlook(city, month, today, controller.signal).catch(() => ({ days: {}, failed: true }))
      if (controller.signal.aborted) return
      setReport({ key, ...result })
      next = result.failed ? 0 : Date.now() + refresh
      clearTimeout(timer)
      timer = setTimeout(load, refresh)
    }
    timer = setTimeout(load, 250)
    document.addEventListener('visibilitychange', load)
    window.addEventListener('online', load)
    return () => {
      clearTimeout(timer)
      controller.abort()
      document.removeEventListener('visibilitychange', load)
      window.removeEventListener('online', load)
    }
  }, [key])
  const current = date === today
  const celebrants = names.get(date.slice(5))
  const waiting = key && report?.key !== key
  const { temperature, sky, aqi, low, high } = key && !waiting && report?.days[date] || {}
  const air = airLabel(aqi) && t(`almanac.${airLabel(aqi)}`).toLocaleLowerCase(locale)
  const condition = sky && t(`almanac.${sky}`)
  const weather = Number.isFinite(temperature)
  const range = Number.isFinite(low) ? t('almanac.range', { low: degrees(low), high: degrees(high) }) : t('almanac.maximum', { temp: `${degrees(high)}C` })
  const status = t(waiting ? 'almanac.checking' : report?.failed || current ? 'almanac.noWeather' : 'almanac.outside')
  const info = almanac(date, tab && !display.hideSky ? city : null)
  const summary = [condition, weather && (current ? `${degrees(temperature)}C` : range), air && t('almanac.air', { quality: air })].filter(Boolean).join(' · ')
  const showDay = special.length || occasions.length || !display.hideNames || (!city && !display.hideSky) || key || (!showWeather && !explore)
  const tabs = [...(showDay ? ['Day'] : []), ...(showWeather ? [weatherTab] : []), ...(explore ? ['Explore'] : [])]
  const active = tabs.includes(tab) ? tab : tabs[0]
  const week = t('almanac.week', info)
  const single = tabs.length === 1
  return <>
    <Button className="dayCard" onClick={() => setTab(tabs[0] || 'Day')} aria-haspopup="dialog">
      <span className="tearDate">{new Date(date).toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' })}<b key={date}>{+date.slice(-2)}</b></span>
      <span className={`cardLines${showFun ? ' withFun' : ''}`}>
        {special.length ? <span className="funDay"><Confetti />{special.map(item => item.title).join(', ')}</span> :
          headline && <span className="funDay" title={occasions[0]}><Confetti />{headline}</span>}
        {!display.hideNames && <span title={celebrants}><span className="nameLabel">{t('almanac.nameDay')} </span>{celebrants}</span>}
        <span>{!key ? week : !weather && !air ? status : <>
          {weather && <span>{sky && <Sky label={sky} />}{current ? degrees(temperature) : t('almanac.maximum', { temp: degrees(temperature) })}</span>}
          {air && <span>{t('almanac.brief', { quality: air })}</span>}
        </>}</span>
      </span>
      <Icon name="right" />
    </Button>
    {tab && <Dialog view="dayCard" tabs={!single && [active, setTab]} title={spanLabel(date, date)} close={() => setTab(null)}>
      <small className="dateMeta">{t('almanac.meta', info)}</small>
      {!single && <Tabs label={t('almanac.card')} names={tabs} />}
      {!!showDay && <Panel name="Day" active={active} single={single}>
        {special.map(item => <p className="celebrants" key={item.id}><small>{personalType(item.type)}</small>{item.title}</p>)}
        {!display.hideNames && <p className="celebrants"><small>{t('almanac.polishNames')}</small>{celebrants}</p>}
        {!!occasions.length && <section className="occasions">
          <small><Confetti />{t('almanac.fun')}</small>
          <ul>{occasions.map(name => <li key={name}>{name}</li>)}</ul>
        </section>}
        {key && <Button className="weatherBrief" onClick={() => setTab(weatherTab)}>
          {sky && <Sky label={sky} />}<span>{city.name}<small>{summary || status}</small></span>
          <Icon name="right" />
        </Button>}
        {!city && !display.hideSky && <Daylight info={info} />}
      </Panel>}
      {showWeather && <Panel name={weatherTab} active={active} single={single}>
        <div className="conditions">
          <h3>{city.name}</h3>
          {key && (weather || air ? <>
            <div className="row">{sky && <Sky label={sky} />}
              {weather ? [condition, current ? t('almanac.now', { temp: degrees(temperature) }) : range].filter(Boolean).join(' · ') : t('almanac.noWeather')}
            </div>
            {current && Number.isFinite(low) && Number.isFinite(high) && <small>{t('almanac.lowHigh', { low: degrees(low), high: degrees(high) })}</small>}
            <p>{air ? `${t('almanac.air', { quality: air })} · ${current ? t('almanac.aqi') : t('almanac.peak')} ${aqi}` : t('almanac.noAir')}</p>
            <small>{current ? t('almanac.current') : date < today ? t('almanac.historical') : t('almanac.forecast')}</small>
          </> : <p role="status">{status}</p>)}
        </div>
        {!display.hideSky && <Daylight info={info} />}
      </Panel>}
      {explore && <Panel name="Explore" active={active} single={single}>
        <Explore key={date} date={date} today={today} display={display} />
      </Panel>}
    </Dialog>}
  </>
}
