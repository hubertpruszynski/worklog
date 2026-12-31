import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { useDeferredValue, useState } from 'react'
import { shift } from './month.js'
import { matchesEntry, frequentIssues, compareProjects } from './insights.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { Icon } from './ui.jsx'

export function Compare({ history, elapsed, month }) {
  const { t, locale, monthName, compact, balance } = useLanguage()
  const [selected, setSelected] = useState(elapsed.some(row => row.month === month) ? month : elapsed.at(-1)?.month)
  if (!selected) return null
  const rows = compareProjects(history, selected)
  const previous = shift(`${selected}-01`, 0, -1).slice(0, 7)
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  return <details>
    <summary>{t('worklogs.compare')} <Icon name="right" /></summary>
    <label className="theme">{t('worklogs.month')}<NativeSelect value={selected} onChange={e => setSelected(e.target.value)}>
      {elapsed.map(({month}) => <option key={month} value={month}>{monthName(month)}</option>)}
    </NativeSelect></label>
    {!rows ? <small>{t('worklogs.syncMonths', { previous: monthName(previous), selected: monthName(selected) })}</small>
      : !rows.length ? <small>{t('worklogs.emptyMonths')}</small> :
      <table className="projectDiff"><thead><tr><th>{t('worklogs.space')}</th><th>{shortMonth.format(new Date(previous))}</th>
        <th>{shortMonth.format(new Date(selected))}</th><th>{t('worklogs.change')}</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.key}><th>{r.key}</th><td>{compact(r.before)}</td><td>{compact(r.after)}</td><td>{balance(r.change)}</td></tr>)}</tbody>
      </table>}
  </details>
}

export function Worklogs({ logs, go, term, disabled }) {
  const { t, compact, shortDate } = useLanguage()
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
  const entries = (count, seconds) => t('worklogs.entries', { count, duration: compact(seconds) })
  return <>
    <Input type="search" data-focus aria-label={t('worklogs.searchYear')} value={query} placeholder={t('worklogs.searchHint')}
      onChange={e => search(e.target.value)} />
    <small role="status">{entries(results.length, results.reduce((sum,e) => sum + e.seconds, 0))}</small>
    {!!results.length && <details open={!q}>
      <summary>{t('worklogs.frequent')} <Icon name="right" /></summary>
      {issues.slice(0, 10).map(i => <Button key={i.key} className="plain command" title={i.summary}
        onClick={() => search(i.key, true)}>{i.key}<small>{entries(i.count, i.seconds)}</small></Button>)}
    </details>}
    {results.slice(0, limit).map(log => <div className="logResult" key={log.id}>
      <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(log.key)}`}>{log.key}</a>
      <Button className="plain" disabled={disabled} onClick={() => go(log.date)}>{shortDate(log.date)} · {compact(log.seconds)} <Icon name="right" /></Button>
      <span>{log.summary}</span>{log.comment && <small dir="auto">{log.comment}</small>}
    </div>)}
    {limit < results.length && <Button onClick={() => setLimit(limit + 30)}>{t('worklogs.showMore')}</Button>}
  </>
}
