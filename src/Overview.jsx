import { useEffect, useRef, useState } from 'react'
import { contractAt, labels, monthName, report, shortDate } from './month.js'
import { annualLeave, balance, compact, forecast, monthTotal } from './insights.js'
import { identity, jira, worklogs } from './jira.js'
import { Dialog, Icon, timestamp } from './ui.jsx'

export function Forecast({ result, today }) {
  const { left, remaining, average } = forecast(result, today)
  return <div className="forecast">
    <progress aria-label="Monthly hours" value={result.total} max={result.required * 3600 || 1} />
    {!remaining ? <b className="met">{result.total === result.required * 3600 ? 'Target met' : `${balance(result.total - result.required * 3600)} above target`}</b>
      : <><b>{compact(remaining)} left</b>{left > 0 && <> · {compact(average)}/day</>}</>}
    {left > 0 && <small>{left} workday{left === 1 ? '' : 's'} left{result.days.some(d => d.date === today && d.target) && ', including today'}</small>}
  </div>
}

function Leave({ data, year, today }) {
  const groups = annualLeave(data.marks, year, today)
  const limit = data.allowances?.[year]
  return <details className="leave">
    <summary>Paid leave
      <small>{groups.used.length} used · {groups.planned.length} planned{limit != null &&
        ` · ${limit - groups.used.length - groups.planned.length} of ${limit} left`}</small><Icon name="right" />
    </summary>
    {limit == null && <small>Set the {year} allowance in Settings while viewing that year.</small>}
    {Object.entries({ used: 'Paid · used', planned: 'Paid · planned', unpaid: labels.unpaid, lieu: labels.lieu }).map(([key, title]) =>
      <p key={key}><b>{title} ({groups[key].length})</b> {groups[key].map(shortDate).join(', ') || '—'}</p>)}
  </details>
}

export function Overview({ data, today, select, commit, close, available }) {
  const [year, setYear] = useState(Number(data.month.slice(0, 4)))
  const [loading, setLoading] = useState('')
  const [error, setError] = useState('')
  const controller = useRef(null)
  useEffect(() => () => controller.current?.abort(), [data.token, data.extra])
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const current = today.slice(0, 7)
  const refreshable = months.filter(month => month <= current && month !== data.month)
  async function load() {
    controller.current = new AbortController()
    const { signal } = controller.current
    const request = jira(data, signal)
    setError('')
    setLoading('Checking Jira…')
    try {
      await identity(request, data.accountId)
      const history = {}
      for (const month of refreshable) {
        setLoading(`Syncing ${monthName(month)}…`)
        history[month] = monthTotal(await worklogs(request, data.accountId, month, data.extra))
      }
      signal.throwIfAborted()
      await commit(current => ({ history: { ...current.history, ...history } }))
    } catch (e) {
      if (!signal.aborted) setError(e.message)
    } finally { setLoading('') }
  }
  return <Dialog view="year" title="Year overview" close={close}>
    <div className="row">
      <button aria-label="Previous year" disabled={!!loading || year <= 2000} onClick={() => setYear(year - 1)}><Icon name="left" /></button>
      <h2>{year}</h2>
      <button aria-label="Next year" disabled={!!loading || year >= 2099} onClick={() => setYear(year + 1)}><Icon name="right" /></button>
      <div className="spacer" />
      {refreshable.length > 0 && <button disabled={!available || !!loading} onClick={load}>
        {loading ? <><span className="spinner" />{loading}</> : 'Sync other months'}
      </button>}
    </div>
    <Leave data={data} year={year} today={today} />
    <div className="scroll"><table className="ledger">
      <thead><tr>{['Month', 'Logged', 'Required', 'Balance', 'Invoice'].map(key => <th key={key}>{key}</th>)}</tr></thead>
      <tbody>{months.map(month => {
        const contract = contractAt(data.contracts, month)
        const { required } = report(month, [], data.marks, contract, today)
        const saved = data.snapshot?.month === month ? monthTotal(data.snapshot.entries, data.snapshot.time) : data.history?.[month]
        const invoice = contract.type !== 'B2B' ? '—' : data.issued?.[month] ? 'Issued' : month > current ? 'Upcoming' : 'Pending'
        return <tr key={month} className={month === data.month ? 'viewed' : ''}>
          <th scope="row"><button className="plain" disabled={!!loading} onClick={() => select(month)}
            title={saved ? `Synced ${timestamp(saved.time)}` : 'Open month'}>{monthName(month).split(' ')[0]}</button></th>
          <td>{saved ? compact(saved.total) : '—'}</td><td>{required} h</td>
          <td>{saved ? balance(saved.total - required * 3600) : '—'}</td><td>{invoice}</td>
        </tr>
      })}</tbody>
    </table></div>
    <small>Saved hours vs full monthly targets. Open a month to refresh it. A dash under Logged means no saved data.</small>
    <p role="alert">{error}</p>
  </Dialog>
}
