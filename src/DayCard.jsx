import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { DatePicker } from '@/components/ui/date-picker'
import { useEffect, useRef, useState } from 'react'
import { shortDate } from './month.js'
import { Confirm, Dialog, Form, Icon, Panel, Tabs } from './ui.jsx'
import { almanac, birthdays, personalEvents } from './almanac.js'
import { airLabel, cities, outlook } from './weather.js'
import { loadFunDays } from './funDays.js'
import calendar from './namedays.txt?raw'
import { anniversaries, drawEvent } from './history.js'
import historyUrl from './onthisday.json?url'

const names = new Map(calendar.split('\n\n')[0].split('\n').map(line => [line.slice(0, 5), line.slice(6)]))
const degrees = value => Number.isFinite(value) ? `${Math.round(value)}°` : '—'

let historyRequest
function OnThisDay({ date, today }) {
  const [selection, setSelection] = useState()
  function draw(events) {
    const [year, text] = drawEvent(date.slice(5), events)
    setSelection({ year, text, events })
  }
  useEffect(() => {
    let active = true
    historyRequest ??= fetch(historyUrl).then(response => {
      if (!response.ok) throw new Error('History unavailable')
      return response.json()
    }).catch(() => { historyRequest = null })
    historyRequest.then(calendar => {
      if (!active) return
      const events = calendar && anniversaries(calendar, date, today)
      if (events?.length) draw(events)
      else setSelection(null)
    })
    return () => { active = false }
  }, [date, today])
  if (!selection) return <p role="status">{selection === null ? 'No historical events available for this date.' : 'Loading history…'}</p>
  const { year, text, events } = selection
  return <section className="onThisDay">
    <div className="row">
      <small>On this day</small>
      {events.length > 1 && <Button className="plain" onClick={() => draw(events)}><Icon name="sync" />Another event</Button>}
    </div>
    <p aria-live="polite" aria-atomic="true"><strong>{year}</strong> {text}</p>
  </section>
}

function Sky({ label }) {
  const cloud = <path d="M7 17a4 4 0 1 1 .3-8 6 6 0 0 1 11.6 1.5A3.3 3.3 0 0 1 18 17Z" />
  return <svg viewBox="0 0 24 24" role="img" aria-label={label}>
    {label === 'Sunny' ? <><circle cx="12" cy="12" r="5" /><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" /></>
      : label === 'Clear night' ? <path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z" />
      : <>{cloud}
        {label === 'Partly cloudy' && <path d="M3 9a4 4 0 0 1 7-4" />}
        {['Rain', 'Drizzle'].includes(label) && <path d="m8 20-1 2m6-2-1 2m6-2-1 2" />}
        {label === 'Snow' && <path d="M7 21h.1m5 0h.1m5 0h.1" strokeWidth="2.7" />}
        {label === 'Fog' && <path d="M5 21h14" />}
        {label === 'Thunderstorms' && <path d="m14 13-4 6h4l-2 4" />}
      </>}
  </svg>
}

export function CitySearch({ city, save }) {
  const [editing, setEditing] = useState(!city)
  const [results, setResults] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef()
  useEffect(() => () => request.current?.abort(), [])
  async function search(event) {
    event.preventDefault()
    const name = event.currentTarget.elements.city.value.trim()
    if (name.length < 2) return setError('Enter at least two characters.')
    setBusy(true)
    setError('')
    request.current = new AbortController()
    try { setResults(await cities(name, request.current.signal)) }
    catch { setError('City search unavailable. Check your connection and try again.') }
    finally { setBusy(false) }
  }
  async function choose(next) {
    setBusy(true)
    setError('')
    try {
      await save({ city: next })
      setResults(null)
      setEditing(!next)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <>
    {city && <div className="row cityTools">
      <span>{city.name}</span>
      <Button className="plain" onClick={() => { setEditing(!editing); setResults(null); setError('') }} disabled={busy}>{editing ? 'Cancel' : 'Change city'}</Button>
    </div>}
    {editing && <form onSubmit={search}>
      <div className="row">
        <label>City in Poland<Input name="city" required minLength="2" maxLength="90" placeholder="e.g. Poznań" autoComplete="off"
          disabled={busy} onChange={() => { setResults(null); setError('') }} /></label>
        <Button className="primary" disabled={busy}>{busy ? 'Please wait…' : 'Search'}</Button>
      </div>
      {results?.map(place => <Button className="plain cityResult" key={`${place.latitude}:${place.longitude}:${place.name}`}
        type="button" disabled={busy} onClick={() => choose(place)}>{place.name}<small>{place.area}</small></Button>)}
      {!results?.length && results && <small role="status">No matches. Try a nearby town.</small>}
      <small>Weather and air quality use the same city.</small>
      {city && <Button className="plain danger" type="button" disabled={busy} onClick={() => choose(null)}>Remove city</Button>}
    </form>}
    {error && <p role="alert">{error}</p>}
  </>
}

function Confetti() {
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 21 7 9l8 8-12 4ZM5 15l4 4m3-10 2-3-1-3m3 9 3-2h3m-4-4 2-2M7 4h.1M20 16h.1" />
  </svg>
}

function Daylight({ info }) {
  const delta = Math.abs(info.difference)
  return <section className="daylight">
    {info.sunrise && <>
      <dl>
        <div><dt>Sunrise</dt><dd>{info.sunrise}</dd></div>
        <div><dt>Sunset</dt><dd>{info.sunset}</dd></div>
        <div><dt>Daylight</dt><dd>{info.length}</dd></div>
      </dl>
      <small>{!delta ? 'Same as yesterday' : `${delta >= 60 ? `${Math.floor(delta / 60)} min ` : ''}${delta % 60} s ${info.difference > 0 ? 'longer' : 'shorter'} than yesterday`}</small>
    </>}
    <p>{info.moon} <small>{info.lit}% illuminated</small></p>
  </section>
}

function FamousBirthdays({ date }) {
  const [opened, setOpened] = useState(false)
  const [results, setResults] = useState()
  const [limit, setLimit] = useState(5)
  useEffect(() => {
    if (!opened) return
    const controller = new AbortController()
    birthdays(date, controller.signal).then(setResults).catch(() => { if (!controller.signal.aborted) setResults(null) })
    return () => controller.abort()
  }, [date, opened])
  return <details className="birthdays" onToggle={e => { if (e.currentTarget.open) setOpened(true) }}>
    <summary>Famous birthdays <Icon name="right" /></summary>
    {!results?.length ? <small role="status">{results === null ? 'Birthdays unavailable. Try again online.' : results ? 'No birthdays found for this date.' : 'Loading…'}</small> :
      results.slice(0, limit).map((b, i) => <p key={i}><span>{b.year}</span> <a target="_blank" rel="noreferrer"
        href={`https://en.wikipedia.org/wiki/${encodeURIComponent(b.page)}`}>{b.text}</a></p>)}
    {results?.length > limit && <Button onClick={() => setLimit(limit + 10)}>Show more</Button>}
  </details>
}

export function PersonalDates({ dates = [], save, date }) {
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  async function add({ title, type, start }) {
    if (!title.trim()) throw new Error('Enter a name.')
    await save(current => ({ personalDates: [...(current.personalDates ?? []),
      { id: crypto.randomUUID(), title: title.trim(), type, date: start }] }))
    setEditing(false)
  }
  return <details className="personal" name="app-options">
    <summary>Private dates {dates.length > 0 && `(${dates.length})`} <Icon name="right" /></summary>
    <small>Birthdays and anniversaries repeat yearly. Enable alerts in Settings → Reminders.</small>
    {dates.map(item => <div className="row" key={item.id}>
      <span>{item.title}<small>{item.type} · {item.date}</small></span>
      <Confirm action="Remove private date" message={`Remove ${item.title}?`}
        onConfirm={() => save(current => ({ personalDates: current.personalDates.filter(d => d.id !== item.id) })).catch(e => setError(e.message))}>
        <Button className="plain danger">Remove</Button>
      </Confirm>
    </div>)}
    {error && <small role="alert">{error}</small>}
    {editing ? <Form action="Save date" submit={add} secondary={<Button type="button" onClick={() => setEditing(false)}>Cancel</Button>}>
      <small>Saved locally and included in private setup links.</small>
      <label>Name<Input name="title" maxLength="80" required /></label>
      <label>Occasion<NativeSelect name="type"><option>Birthday</option><option>Anniversary</option></NativeSelect></label>
      <label>Original date<DatePicker name="start" defaultValue={date} min="0001-01-01" /></label>
    </Form> : <Button onClick={() => setEditing(true)}>Add private date</Button>}
  </details>
}

export function DayCard({ date, today, city, display = {}, dates = [] }) {
  const showFun = !display.hideFunDays
  const special = personalEvents(dates, date)
  const [tab, setTab] = useState(null)
  const weatherTab = display.hideWeather ? 'Sky' : 'Weather'
  const showWeather = city && (!display.hideWeather || !display.hideSky)
  const explore = !display.hideHistory || !display.hideBirthdays
  const [report, setReport] = useState()
  const [calendarDays, setCalendarDays] = useState()
  useEffect(() => {
    if (!showFun) return
    const controller = new AbortController()
    async function load() {
      const days = await loadFunDays(controller.signal)
      if (!controller.signal.aborted) setCalendarDays(days)
    }
    load()
    window.addEventListener('online', load)
    return () => {
      controller.abort()
      window.removeEventListener('online', load)
    }
  }, [showFun])
  const matches = showFun && calendarDays?.[date.slice(5)]
  const occasions = Array.isArray(matches) ? matches.filter(name => typeof name === 'string') : []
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
  const air = airLabel(aqi)
  const weather = Number.isFinite(temperature)
  const range = Number.isFinite(low) ? `${degrees(low)} to ${degrees(high)}C` : `High ${degrees(high)}C`
  const status = waiting ? 'Checking weather…' : report?.failed || current ? 'Weather unavailable' : 'Outside forecast range'
  const info = almanac(date, tab && !display.hideSky ? city : null)
  const summary = [sky, weather && (current ? `${degrees(temperature)}C` : range), air && `${air} air`].filter(Boolean).join(' · ')
  const showDay = special.length || occasions.length || !display.hideNames || (!city && !display.hideSky) || key || (!showWeather && !explore)
  const tabs = [...(showDay ? ['Day'] : []), ...(showWeather ? [weatherTab] : []), ...(explore ? ['Explore'] : [])]
  const active = tabs.includes(tab) ? tab : tabs[0]
  const week = `Week ${info.week} · Day ${info.day}`
  const single = tabs.length === 1
  return <>
    <Button className="dayCard" onClick={() => setTab(tabs[0] || 'Day')} aria-haspopup="dialog">
      <span className="tearDate">{shortDate(date).split(' ')[0]}<b key={date}>{+date.slice(-2)}</b></span>
      <span className={`cardLines${showFun ? ' withFun' : ''}`}>
        {special.length ? <span className="funDay"><Confetti />{special.map(item => item.title).join(', ')}</span> :
          headline && <span className="funDay" title={occasions[0]}><Confetti />{headline}</span>}
        {!display.hideNames && <span title={celebrants}><span className="nameLabel">Name day: </span>{celebrants}</span>}
        <span>{!key ? week : !weather && !air ? status : <>
          {weather && <span>{sky && <Sky label={sky} />}{current ? '' : 'High '}{degrees(temperature)}</span>}
          {air && <span>Air: {air.toLowerCase()}</span>}
        </>}</span>
      </span>
      <Icon name="right" />
    </Button>
    {tab && <Dialog view="dayCard" tabs={!single && [active, setTab]} title={`${shortDate(date)}, ${date.slice(0, 4)}`} close={() => setTab(null)}>
      <small className="dateMeta">ISO week {info.week} · Day {info.day} of the year</small>
      {!single && <Tabs label="Day card" names={tabs} />}
      {!!showDay && <Panel name="Day" active={active} single={single}>
        {special.map(item => <p className="celebrants" key={item.id}><small>{item.type}</small>{item.title}</p>)}
        {!display.hideNames && <p className="celebrants"><small>Polish name day</small>{celebrants}</p>}
        {!!occasions.length && <section className="occasions">
          <small><Confetti />Just for fun</small>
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
              {weather ? [sky, current ? `${degrees(temperature)}C now` : range].filter(Boolean).join(' · ') : 'Weather unavailable'}
            </div>
            {current && Number.isFinite(low) && Number.isFinite(high) && <small>Low {degrees(low)}C · High {degrees(high)}C</small>}
            <p>{air ? `${air} air · ${current ? 'European AQI' : 'Peak European AQI'} ${aqi}` : 'Air quality unavailable'}</p>
            <small>{current ? 'Current model estimates' : date < today ? 'Historical estimates' : 'Forecast'}</small>
          </> : <p role="status">{status}</p>)}
        </div>
        {!display.hideSky && <Daylight info={info} />}
      </Panel>}
      {explore && <Panel name="Explore" active={active} single={single}>
        {!display.hideHistory && <OnThisDay key={date} date={date} today={today} />}
        {!display.hideBirthdays && <FamousBirthdays key={`births${date}`} date={date} />}
      </Panel>}
    </Dialog>}
  </>
}
