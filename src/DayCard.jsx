import { useEffect, useRef, useState } from 'react'
import { monthName, shortDate } from './month.js'
import { Dialog, Icon } from './ui.jsx'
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
      if (!active || !calendar) return
      const events = anniversaries(calendar, date, today)
      if (events.length) draw(events)
    })
    return () => { active = false }
  }, [date, today])
  if (!selection) return null
  const { year, text, events } = selection
  const page = `${monthName(date.slice(0, 7)).split(' ')[0]}_${+date.slice(-2)}`
  return <section className="onThisDay">
    <div className="row">
      <small>On this day</small>
      {events.length > 1 && <button className="plain" onClick={() => draw(events)}><Icon name="sync" />Another event</button>}
    </div>
    <p aria-live="polite" aria-atomic="true"><strong>{year}</strong> {text}</p>
    <small><a href={`https://en.wikipedia.org/wiki/${page}`} target="_blank" rel="noreferrer">Wikipedia contributors</a>
      {' · '}<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></small>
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

function CitySearch({ city, save }) {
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
      <button onClick={() => { setEditing(!editing); setResults(null); setError('') }} disabled={busy}>{editing ? 'Cancel' : 'Change city'}</button>
      <button className="plain" disabled={busy} onClick={() => choose(null)}>Remove city</button>
    </div>}
    {editing && <form onSubmit={search}>
      <div className="row">
        <label>City in Poland<input name="city" required minLength="2" maxLength="90" placeholder="e.g. Poznań" autoComplete="off"
          disabled={busy} onChange={() => { setResults(null); setError('') }} /></label>
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : 'Search'}</button>
      </div>
      {results?.map(place => <button className="plain cityResult" key={`${place.latitude}:${place.longitude}:${place.name}`}
        type="button" disabled={busy} onClick={() => choose(place)}>{place.name}<small>{place.area}</small></button>)}
      {!results?.length && results && <small role="status">No matches. Try a nearby town.</small>}
      <small>Open-Meteo uses the city you choose. This setting stays on this device.</small>
    </form>}
    {error && <p role="alert">{error}</p>}
  </>
}

function Confetti() {
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 21 7 9l8 8-12 4ZM5 15l4 4m3-10 2-3-1-3m3 9 3-2h3m-4-4 2-2M7 4h.1M20 16h.1" />
  </svg>
}

export function DayCard({ date, today, city, save, showFun }) {
  const [open, setOpen] = useState(false)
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
  const key = city && `${city.latitude}:${city.longitude}:${month}:${today}`
  useEffect(() => {
    if (!city) return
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
  const waiting = city && report?.key !== key
  const { temperature, sky, aqi, low, high } = !waiting && report?.days[date] || {}
  const air = airLabel(aqi)
  const weather = Number.isFinite(temperature)
  const range = Number.isFinite(low) ? `${degrees(low)} to ${degrees(high)}C` : `High ${degrees(high)}C`
  const status = waiting ? 'Checking weather…' : report?.failed || current ? 'Weather unavailable' : 'Outside forecast range'
  return <>
    <button className="dayCard" onClick={() => setOpen(true)} aria-haspopup="dialog">
      <span className="tearDate">{shortDate(date).split(' ')[0]}<b key={date}>{+date.slice(-2)}</b></span>
      <span className={`cardLines${showFun ? ' withFun' : ''}`}>
        {headline && <span className="funDay" title={occasions[0]}><Confetti />{headline}</span>}
        <span title={celebrants}><span className="nameLabel">Name day: </span>{celebrants}</span>
        <span>{!city ? 'Add city for weather & air' : !weather && !air ? status : <>
          {weather && <span>{sky && <Sky label={sky} />}{current ? '' : 'High '}{degrees(temperature)}</span>}
          {air && <span>Air: {air.toLowerCase()}</span>}
        </>}</span>
      </span>
      <Icon name="right" />
    </button>
    {open && <Dialog view="dayCard" title={`${shortDate(date)}, ${date.slice(0, 4)}`} close={() => setOpen(false)}>
      {!!occasions.length && <section className="occasions">
        <small><Confetti />Just for fun</small>
        <ul>{occasions.map(name => <li key={name}>{name}</li>)}</ul>
      </section>}
      <small>Polish name day</small><p className="celebrants">{celebrants}</p>
      {city && <div className="conditions">
        <h3>{city.name}</h3>
        {weather || air ? <>
          <div className="row">{sky && <Sky label={sky} />}
            {weather ? [sky, current ? `${degrees(temperature)}C now` : range].filter(Boolean).join(' · ') : 'Weather unavailable'}
          </div>
          {current && Number.isFinite(low) && Number.isFinite(high) && <small>Low {degrees(low)}C · High {degrees(high)}C</small>}
          <p>{air ? `${air} air · ${current ? 'European AQI' : 'Peak European AQI'} ${aqi}` : 'Air quality unavailable'}</p>
          <small>{current ? 'Current model estimates' : date < today ? 'Historical estimates' : 'Forecast'} · Europe/Warsaw</small>
        </> : <p role="status">{status}</p>}
      </div>}
      <CitySearch city={city} save={save} />
      <OnThisDay key={date} date={date} today={today} />
      <small className="attribution">{!!occasions.length && <>Fun days: <a href="https://adayisaholiday.com/" target="_blank" rel="noreferrer">A Day Is a Holiday</a>. </>}
        Weather and air: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> and <a
        href="https://atmosphere.copernicus.eu/" target="_blank" rel="noreferrer">CAMS ENSEMBLE</a>. Cities: GeoNames.</small>
    </Dialog>}
  </>
}
