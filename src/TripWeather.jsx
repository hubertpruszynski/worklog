import { useEffect, useRef, useState } from 'react'
import { Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Dialog } from './ui.jsx'
import { localDay } from './month.js'
import { spanLabel } from './plannerLabels.js'
import { cities, pastPeriods, pastWeather } from './weather.js'

function Archive({ first, last, city }) {
  const [place, setPlace] = useState(city)
  const [years, setYears] = useState(5)
  const [rows, setRows] = useState(null)
  const [places, setPlaces] = useState([])
  const [message, setMessage] = useState('')
  const search = useRef()
  useEffect(() => () => search.current?.abort(), [])
  async function find(event) {
    event.preventDefault()
    const name = event.target.elements.city.value.trim()
    search.current?.abort()
    setPlaces([])
    if (name.length < 2) return setMessage('Enter at least two characters.')
    const { signal } = search.current = new AbortController()
    setMessage('Finding destinations…')
    try {
      const matches = await cities(name, signal, true)
      if (signal.aborted) return
      setPlaces(matches)
      setMessage(matches.length ? '' : 'No matches. Try a nearby town.')
    } catch { if (!signal.aborted) setMessage('Could not search destinations. Try again.') }
  }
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
  const avg = key => (rows.reduce((sum, row) => sum + row[key] * row.days, 0) / days).toFixed(1)
  return <section className="tripWeather">
    <h3>{spanLabel(first, last)}</h3>
    <form onSubmit={find}>
      <Input name="city" aria-label="Destination" placeholder="City or town worldwide" maxLength={100} required />
      <Button type="submit">Search</Button>
    </form>
    <div role="status">{message}</div>
    {places.map(p => <Button key={`${p.latitude}:${p.longitude}:${p.name}`} className="plain" onClick={() => {
      setPlace(p); setPlaces([])
    }}>{p.name} · {p.area}</Button>)}
    <label className="row">Compare
      <NativeSelect value={years} onChange={e => setYears(+e.target.value)}>
        {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>Past {i + 1} {i ? 'years' : 'year'}</option>)}
      </NativeSelect>
    </label>
    {place && <><h3>{place.name}</h3><small>{place.area}</small>
      {!rows ? <p role="status">Loading historical weather…</p> : !days ? <p role="status">No complete periods available. Try another location or a longer history.</p> : <>
        <div className="weatherStats">
          <div><b>{avg('high')}°C</b>Avg. high</div>
          <div><b>{avg('sun')} h</b>Sun / day</div>
          <div><b>{Math.round(rows.reduce((sum, r) => sum + r.wet, 0) / days * 100)}%</b>Wet days</div>
        </div>
        <table aria-label="Historical weather by year"><thead><tr><th>Year</th><th>High</th><th>Low</th><th>Wet</th><th>Sun</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.year}><th>{r.year}</th><td>{r.high.toFixed(1)}°</td><td>{r.low.toFixed(1)}°</td>
            <td>{r.wet}/{r.days}</td><td>{r.sun.toFixed(1)} h</td></tr>)}</tbody></table>
        {rows.length < years && <small>{years - rows.length} periods unavailable or incomplete.</small>}
      </>}
    </>}
    <small>Historical estimates for the same dates, not a forecast. Daily averages in °C and sunshine hours. Wet days had at least 1 mm of precipitation.</small>
  </section>
}

export function TripWeather({ option, city }) {
  const [open, setOpen] = useState(false)
  return <>
    <Button type="button" className="plain tripButton" onClick={() => setOpen(true)}><Sun />Past weather</Button>
    {open && <Dialog view="weather" title="Past weather" close={() => setOpen(false)}>
      <Archive city={city} first={option.first} last={option.last} />
    </Dialog>}
  </>
}
