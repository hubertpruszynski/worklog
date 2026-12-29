import { useEffect, useRef, useState } from 'react'
import { labels, monthName, shortDate } from './month.js'
import { annualLeave, balance, compact, forecast, paceHints, savedTotal, yearReport, yearTsv } from './insights.js'
import { identity, jira, worklogs } from './jira.js'
import { Amount, Dialog, Icon, Panel, Tabs, downloadFile, timestamp } from './ui.jsx'

export function Forecast({ result, today }) {
  const { left, remaining, average } = forecast(result, today)
  const hints = paceHints(result, today)
  return <div className="forecast">
    <progress aria-label="Monthly hours" value={result.total} max={result.plan || 1} />
    {!remaining ? <b className="met">{result.total === result.plan ? 'Target met' : `${balance(result.total - result.plan)} above target`}</b>
      : <><b>{compact(remaining)} left</b>{left > 0 && <> · {compact(Math.ceil(average / 60) * 60)}/day</>}</>}
    {left > 0 && remaining > 0 && !hints.length && <small>{left} workday{left === 1 ? '' : 's'} left{result.days.some(d => d.date === today && d.target) && ', including today'}</small>}
    {remaining > 0 && hints.map(hint => <small key={hint}>{hint}</small>)}
  </div>
}

function Leave({ data, year, today, plan }) {
  const groups = annualLeave(data.marks, year, today)
  const limit = data.allowances?.[year]
  return <div className="leave">
    <div className="row yearHeading"><b>Paid leave</b>
      <small>{groups.used.length} used · {groups.planned.length} planned{limit != null &&
        ` · ${limit - groups.used.length - groups.planned.length} of ${limit} left`}</small>
    </div>
    {limit == null ? <small>Set the {year} allowance in Settings while viewing that year.</small> :
      <progress aria-label="Paid leave used or planned" value={groups.used.length + groups.planned.length} max={limit || 1} />}
    {limit != null && groups.used.length + groups.planned.length > limit && <small className="danger">Paid leave exceeds your allowance.</small>}
    {year >= Number(today.slice(0, 4)) && <button className="planLink" disabled={!plan} onClick={() => plan(year)}><Icon name="calendar" />Plan leave<Icon name="right" /></button>}
    {Object.entries({ used: 'Paid · used', planned: 'Paid · planned', unpaid: labels.unpaid, lieu: labels.lieu }).map(([key, title]) =>
      <p key={key}><b>{title} ({groups[key].length})</b> {groups[key].map(shortDate).join(', ') || '—'}</p>)}
  </div>
}

function MonthlyHours({ rows }) {
  const max = Math.max(1, ...rows.flatMap(r => [r.required * 3600, r.saved?.total || 0]))
  return <div className="yearBars" aria-hidden="true">
    {rows.map(({ month, saved, required }) => <div key={month}
      title={`${monthName(month)}: ${saved ? compact(saved.total) : 'Not synced'} / ${required} h`}>
      <svg viewBox="0 0 32 64" preserveAspectRatio="none">
        <rect x="4" y={64 - 64 * (saved?.total || 0) / max} width="12" height={64 * (saved?.total || 0) / max} />
        <rect x="17" y={64 - 64 * required * 3600 / max} width="12" height={64 * required * 3600 / max} />
      </svg>
      {monthName(month).slice(0, 3)}
    </div>)}
  </div>
}

export function Overview({ data, today, select, commit, close, available, refresh, sync, plan }) {
  const [tab, setTab] = useState('Overview')
  const [year, setYear] = useState(Number(data.month.slice(0, 4)))
  const [loading, setLoading] = useState('')
  const [error, setError] = useState('')
  function changeYear(next) {
    setError('')
    setYear(next)
  }
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000)
    return () => clearInterval(timer)
  }, [])
  const controller = useRef(null)
  useEffect(() => () => controller.current?.abort(), [data.token, data.extra])
  const annual = yearReport(data, year, today)
  const { rows, totals, weekends, projects } = annual
  const current = today.slice(0, 7)
  const elapsed = rows.filter(r => r.month <= current)
  const other = elapsed.filter(r => r.month !== data.month)
  const stale = other.filter(r => !r.saved?.hashes || r.saved.stale || now - r.saved.time >= 300000)
  const openTime = elapsed.find(r => r.month === data.month)?.saved?.time
  useEffect(() => {
    if (available && now - openTime >= 300000) refresh()
  }, [available, openTime, now, refresh])
  function fresh(time) {
    return available && !loading && !error && elapsed.length > 0 &&
      elapsed.every(r => r.saved?.hashes && !r.saved.stale && time - r.saved.time < 300000)
  }
  function download() {
    if (!fresh(Date.now()) || !navigator.onLine) return setError('Refresh the calendar and sync this year before exporting.')
    downloadFile(`worklog-${year}.tsv`, new Blob([yearTsv({ ...annual, rows: elapsed }, data.hideAmounts)], { type: 'text/tab-separated-values;charset=utf-8' }))
  }
  async function load() {
    controller.current = new AbortController()
    const { signal } = controller.current
    const request = jira(data, signal)
    setError('')
    setLoading('Checking Jira…')
    try {
      await identity(request, data.accountId)
      for (const [index, { month }] of stale.entries()) {
        const label = `${index + 1}/${stale.length} · ${monthName(month)}`
        setLoading(label)
        const entries = await worklogs(request, data.accountId, month, data.extra, (done, count) => {
          if (!signal.aborted && count) setLoading(`${label} · ${done}/${count} issues`)
        })
        const saved = await savedTotal(entries, month, data, today)
        signal.throwIfAborted()
        await commit(current => {
          signal.throwIfAborted()
          if (current.month === month || current.history?.[month]?.time > saved.time) return {}
          const cache = current.cache?.map(item => item.month === month ? { month, entries, time: saved.time } : item)
          const snapshot = current.snapshot?.month === month ? { month, entries, time: saved.time } : current.snapshot
          return { history: { ...current.history, [month]: saved }, cache, snapshot }
        })
      }
    } catch (e) {
      if (!signal.aborted) {
        controller.current.abort()
        setError(e.message)
      }
    } finally { setLoading(''); setNow(Date.now()) }
  }
  return <Dialog view="year" title="Year overview" close={close}>
    <div className="row yearTools">
      <div className="row periodNav">
        <h2 aria-live="polite">{year}</h2>
        <button aria-label="Previous year" disabled={!!loading || year <= 2000} onClick={() => changeYear(year - 1)}><Icon name="left" /></button>
        <button aria-label="Next year" disabled={!!loading || year >= 2099} onClick={() => changeYear(year + 1)}><Icon name="right" /></button>
      </div>
      {loading ? <><small role="status"><span className="spinner" />{loading}</small>
        <button onClick={() => controller.current.abort()}>Cancel</button></> :
        other.length > 0 && <button disabled={!available || !stale.length} onClick={load}>Sync <span>other months</span></button>}
      <button onClick={download} disabled={!fresh(now)}>Download <span>year</span> TSV</button>
    </div>
    <p role="alert">{error}</p>
    {!available && <div role="status" className="notice">{sync.state === 'loading' ? 'Refreshing the open month…' :
      <>{sync.message || 'Reconnect to Jira to export.'} {data.token && navigator.onLine && <button className="plain" onClick={refresh}>Retry</button>}</>}</div>}
    <Tabs label="Year overview" names={['Overview', 'Months', 'Leave', 'Projects']} active={tab} select={setTab} />
    <Panel name="Overview" active={tab}>
      <dl className="checklist">
        <div><dt>Logged</dt><dd>{totals.complete ? compact(totals.logged) : '—'}</dd></div>
        <div><dt>Balance to date</dt><dd>{totals.complete ? balance(totals.logged - totals.target) : '—'}</dd></div>
        <div><dt>Average per worked day</dt><dd>{totals.worked ? compact(Math.round(totals.logged / totals.worked)) : '—'}</dd></div>
        <div><dt>Weekends worked</dt><dd>{totals.complete ? weekends : '—'}</dd></div>
        {totals.invoices > 0 && <div><dt>Issued net ({totals.invoices})</dt><dd><Amount cents={totals.net} /></dd></div>}
      </dl>
      <small>Balance uses hours due through yesterday.</small>
      <div className="row yearHeading"><b>Monthly hours</b><small className="barKey">Logged <span>Required</span></small></div>
      <MonthlyHours rows={rows} />
    </Panel>
    <Panel name="Leave" active={tab}>
      <Leave data={data} year={year} today={today} plan={loading ? null : plan} />
    </Panel>
    <Panel name="Projects" active={tab}>
      <div className="row yearHeading"><b>Time by Jira space</b><small>{projects.length} {projects.length === 1 ? 'space' : 'spaces'}</small></div>
      {!projects.length && <small>Sync months with entries to see the breakdown.</small>}
      <div className="projectTotals">
        {projects.map(([name, seconds]) => <div key={name}><b>{name}</b>
          <progress value={seconds} max={totals.logged || 1} aria-label={name} />{compact(seconds)}</div>)}
      </div>
    </Panel>
    <Panel name="Months" active={tab}>
      <div className="scroll" tabIndex={0} role="region" aria-label={`Monthly totals for ${year}`}><table className="ledger">
        <thead><tr>{['Month', 'Logged', 'Required', 'Balance', 'Invoice', 'Status'].map(key => <th key={key}>{key}</th>)}</tr></thead>
        <tbody>{rows.map(({ month, required, saved, invoice, status, changed }) =>
          <tr key={month} className={month === data.month ? 'viewed' : ''}>
            <th scope="row"><button className="plain" disabled={!!loading} onClick={() => select(month)}
              title={saved ? `Synced ${timestamp(saved.time)}` : 'Open month'}>{monthName(month).split(' ')[0]}</button></th>
            <td>{saved ? compact(saved.total) : '—'}</td><td>{required} h</td>
            <td>{saved ? balance(saved.total - required * 3600) : '—'}</td><td>{invoice}</td>
            <td>{status}{changed && <small className="Short">Changed</small>}</td>
          </tr>
        )}</tbody>
      </table></div>
      {rows.some(row => !row.saved) && <small>Logged: — means no saved data.</small>}
    </Panel>
    <small className="yearStats">{elapsed.length ? `${totals.complete} of ${elapsed.length} months with daily totals.` : 'No completed months yet.'}
      {!!elapsed.length && !fresh(now) && ' Sync all elapsed months within five minutes to export.'}
      {data.hideAmounts && ' Hidden amounts are omitted from the export.'}</small>
  </Dialog>
}
