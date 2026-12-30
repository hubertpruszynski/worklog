import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { useDeferredValue, useState } from 'react'
import { monthName, shortDate, shift } from './month.js'
import { balance, compact, matchesEntry, frequentIssues, compareProjects } from './insights.js'
import { Icon } from './ui.jsx'

export function Compare({ history, elapsed, month }) {
  const [selected, setSelected] = useState(elapsed.some(row => row.month === month) ? month : elapsed.at(-1)?.month)
  if (!selected) return null
  const rows = compareProjects(history, selected)
  const previous = monthName(shift(`${selected}-01`, 0, -1).slice(0, 7))
  return <details>
    <summary>Compare months <Icon name="right" /></summary>
    <label className="theme">Month<NativeSelect value={selected} onChange={e => setSelected(e.target.value)}>
      {elapsed.map(({month}) => <option key={month} value={month}>{monthName(month)}</option>)}
    </NativeSelect></label>
    {!rows ? <small>Sync {previous} and {monthName(selected)} to compare.</small> : !rows.length ? <small>No worklogs in either month.</small> :
      <table className="projectDiff"><thead><tr><th>Space</th><th>{previous.split(' ')[0].slice(0,3)}</th>
        <th>{monthName(selected).slice(0,3)}</th><th>Change</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.key}><th>{r.key}</th><td>{compact(r.before)}</td><td>{compact(r.after)}</td><td>{balance(r.change)}</td></tr>)}</tbody>
      </table>}
  </details>
}

export function Worklogs({ logs, go, term, disabled }) {
  const [query, setQuery] = useState(term ?? '')
  const [exact, setExact] = useState(false)
  const [limit, setLimit] = useState(30)
  const q = useDeferredValue(query).trim().toLowerCase()
  const results = q ? logs.filter(e => exact ? e.key.toLowerCase() === q : matchesEntry(e, q)) : logs
  const issues = frequentIssues(results)
  function search(text, byKey = false) {
    setQuery(text)
    setExact(byKey)
    setLimit(30)
  }
  const count = n => `${n} ${n === 1 ? 'entry' : 'entries'}`
  return <>
    <Input type="search" data-focus aria-label="Search year" value={query} placeholder="Issue, space or comment"
      onChange={e => search(e.target.value)} />
    <small role="status">{count(results.length)} · {compact(results.reduce((sum,e) => sum + e.seconds, 0))}</small>
    {!!results.length && <details open={!q}>
      <summary>Most frequent issues <Icon name="right" /></summary>
      {issues.slice(0, 10).map(i => <Button key={i.key} className="plain command" title={i.summary}
        onClick={() => search(i.key, true)}>{i.key}<small>{count(i.count)} · {compact(i.seconds)}</small></Button>)}
    </details>}
    {results.slice(0, limit).map(log => <div className="logResult" key={log.id}>
      <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(log.key)}`}>{log.key}</a>
      <Button className="plain" disabled={disabled} onClick={() => go(log.date)}>{shortDate(log.date)} · {compact(log.seconds)} <Icon name="right" /></Button>
      <span>{log.summary}</span>{log.comment && <small dir="auto">{log.comment}</small>}
    </div>)}
    {limit < results.length && <Button onClick={() => setLimit(limit + 30)}>Show more entries</Button>}
  </>
}
