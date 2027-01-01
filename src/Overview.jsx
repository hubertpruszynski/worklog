import { Button } from '@/components/ui/button'
import { useEffect, useRef, useState } from 'react'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { annualLeave, forecast, paceHints, yearReport, snapshotFor } from './insights.js'
import { yearTsv } from './exports.js'
import { jiraReader } from './jira.js'
import { loadHistory } from './sync.js'
import { Amount, Dialog, Icon, Panel, Tabs, downloadFile } from './ui.jsx'
import { Recap } from './Recap.jsx'
import { Compare, Worklogs } from './Worklogs.jsx'
import { dailyPace, finishTime, income } from './trends.js'
import { Patterns, Finance } from './Trends.jsx'
import { NativeSelect } from '@/components/ui/native-select'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'

function Today({ result, today, history, hints }) {
  const { t, compact, shortDate } = useLanguage()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  const { needed, average, free } = dailyPace(result, history, today)
  const finish = needed && finishTime(needed, today, now)
  const day = result.days.find(d => d.date === today)
  const headline = free ? t('year.covered', { date: shortDate(free.date) }) :
    !day.target ? t('year.noHoursDue') : !needed ? t('year.onTrack') :
      finish ? t('year.until', { time: compact(needed), finish }) : t('year.behind')
  return <Popover>
    <PopoverTrigger asChild><Button className="plain todayHint">{headline}<Icon name="right" /></Button></PopoverTrigger>
    <PopoverContent className="paceDetails" align="end">
      <b>{headline}</b>
      {!!needed && !finish && <small>{t('year.gap', { time: compact(needed) })}</small>}
      <small>{t('year.assumptions')} {finish ? t('year.finishTime') : ''}</small>
      {free && <small>{t('year.free', { date: shortDate(free.date) })}</small>}
      {average != null && <small>{t('year.average', { time: compact(average) })}</small>}
      {hints.map(({ type, date, seconds }) => <small key={type}>
        {t(`year.${type}`, { date: date && shortDate(date), time: seconds != null && compact(seconds) })}
      </small>)}
    </PopoverContent>
  </Popover>
}

export function Forecast({ result, today, history, available }) {
  const { t, compact, balance } = useLanguage()
  const { left, remaining, average } = forecast(result, today)
  const hints = paceHints(result, today)
  return <div className="forecast">
    <progress aria-label={t('year.monthlyHours')} value={result.total} max={result.plan || 1} />
    {!remaining ? <b className="met">{result.total === result.plan ? t('year.met') : t('year.above', { time: balance(result.total - result.plan) })}</b>
      : <><b>{t('year.left', { time: compact(remaining) })}</b>{left > 0 && <> · {t('year.perDay', { time: compact(Math.ceil(average / 60) * 60) })}</>}</>}
    {available && remaining > 0 && result.days.some(d => d.date === today) ? <Today {...{ result, today, history, hints }} /> :
      left > 0 && remaining > 0 && <small>{t('year.workdaysLeft', { count: left })}</small>}
  </div>
}

function Leave({ data, year, today, plan }) {
  const { t, labels, shortDate } = useLanguage()
  const groups = annualLeave(data.marks, year, today)
  const limit = data.allowances?.[year]
  return <div className="leave">
    <div className="row yearHeading"><b>{t('year.paid')}</b>
      <small>{t('year.leaveCounts', { used: groups.used.length, planned: groups.planned.length })}{limit != null &&
        <> · {t('year.leaveLeft', { left: limit - groups.used.length - groups.planned.length, limit })}</>}</small>
    </div>
    {limit == null ? <small>{t('year.setLimit', { year })}</small> :
      <progress aria-label={t('year.leaveProgress')} value={groups.used.length + groups.planned.length} max={limit || 1} />}
    {limit != null && groups.used.length + groups.planned.length > limit && <small className="danger">{t('year.exceeded')}</small>}
    {year >= Number(today.slice(0, 4)) && <Button className="planLink" disabled={!plan} onClick={() => plan(year)}><Icon name="calendar" />{t('year.plan')}<Icon name="right" /></Button>}
    {Object.entries({ used: t('year.used'), planned: t('year.planned'), unpaid: labels.unpaid, lieu: labels.lieu, saturday: t('year.saturday') }).map(([key, title]) =>
      <p key={key}><b>{title} ({groups[key].length})</b> {groups[key].map(shortDate).join(', ') || '—'}</p>)}
  </div>
}

function MonthlyHours({ rows }) {
  const { t, monthName, compact } = useLanguage()
  const max = Math.max(1, ...rows.flatMap(r => [r.required * 3600, r.saved?.total || 0]))
  return <div className="yearBars" aria-hidden="true">
    {rows.map(({ month, saved, required, stale }) => <div key={month}
      title={`${monthName(month)}: ${saved ? compact(saved.total) : t(stale ? 'year.outdated' : 'year.notSynced')} / ${compact(required * 3600)}`}>
      <svg viewBox="0 0 32 64" preserveAspectRatio="none">
        <rect x="4" y={64 - 64 * (saved?.total || 0) / max} width="12" height={64 * (saved?.total || 0) / max} />
        <rect x="17" y={64 - 64 * required * 3600 / max} width="12" height={64 * required * 3600 / max} />
      </svg>
      {monthName(month).slice(0, 3)}
    </div>)}
  </div>
}

export function Overview({ data, today, select, commit, close, available, refresh, sync, plan, go, term, recap }) {
  const { t, tabLabel, errorText, monthName, timestamp, compact, balance } = useLanguage()
  const [selection, setTab] = useState(recap ? 'Recap' : term != null ? 'Worklogs' : 'Overview')
  const [details, setDetails] = useState({})
  const [year, setYear] = useState(recap ?? Number(data.month.slice(0, 4)))
  const finished = year < Number(today.slice(0, 4))
  const [loading, setLoading] = useState('')
  const [error, setError] = useState('')
  function changeYear(next) {
    if (tab === 'Finance' || tab === 'Recap' && next >= Number(today.slice(0, 4))) setTab('Overview')
    setError('')
    setDetails({})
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
  const finance = income(data, rows, today)
  const tabs = ['Overview', 'Months', 'Patterns', 'Leave', 'Projects', 'Worklogs',
    ...(finance.months.length ? ['Finance'] : []), ...(finished ? ['Recap'] : [])]
  const tab = tabs.includes(selection) ? selection : 'Overview'
  const current = today.slice(0, 7)
  const elapsed = rows.filter(r => r.month <= current)
  const outdated = elapsed.filter(r => r.stale).length
  const other = elapsed.filter(r => r.month !== data.month)
  const snapshots = elapsed.map(r => {
    const snapshot = r.month === data.month ? snapshotFor(data) : details[r.month] ?? snapshotFor(data, r.month)
    return !r.saved || snapshot?.time !== r.saved.time ? null : snapshot
  })
  const missing = elapsed.filter((r,i) => !snapshots[i] && r.month !== data.month)
  const stale = other.filter(r => !r.saved?.hashes || now - r.saved.time >= 300000)
  const previous = tab === 'Recap' && year > 2000 ? yearReport(data, year - 1, today) : null
  function syncHistory() {
    const prior = previous?.rows.filter(r => r.month !== data.month && !r.saved?.daily) ?? []
    load([...other.filter(r => stale.includes(r) || missing.includes(r)), ...prior])
  }
  function print() {
    if (!fresh(Date.now()) || !navigator.onLine || !snapshots.every(Boolean)) return setError({ key: 'year.syncBeforePrint' })
    window.print()
  }
  const openTime = elapsed.find(r => r.month === data.month)?.saved?.time
  useEffect(() => {
    if (available && now - openTime >= 300000) refresh()
  }, [available, openTime, now, refresh])
  function fresh(time) {
    return available && !loading && !error && elapsed.length > 0 &&
      elapsed.every(r => r.saved?.hashes && time - r.saved.time < 300000)
  }
  function download() {
    if (!fresh(Date.now()) || !navigator.onLine) return setError({ key: 'year.syncBeforeExport' })
    downloadFile(`worklog-${year}.tsv`, new Blob([yearTsv({ ...annual, rows: elapsed }, data.hideAmounts)], { type: 'text/tab-separated-values;charset=utf-8' }))
  }
  async function load(months) {
    controller.current = new AbortController()
    const { signal } = controller.current
    setError('')
    setLoading({})
    try {
      await loadHistory(data, months.map(row => row.month), {
        read: await jiraReader(data, signal), commit, signal, today, progress: setLoading,
        details: result => setDetails(prev => ({ ...prev, [result.month]: result }))
      })
    } catch (e) {
      if (!signal.aborted) {
        controller.current.abort()
        setError(e)
      }
    } finally { setLoading(''); setNow(Date.now()) }
  }
  return <Dialog view="year" title={t('year.title')} close={close} tabs={[tab, setTab]}>
    <div className="row yearTools">
      <div className="row periodNav">
        <h2 aria-live="polite">{year}</h2>
        <Button aria-label={t('year.previous')} disabled={!!loading || year <= 2000} onClick={() => changeYear(year - 1)}><Icon name="left" /></Button>
        <Button aria-label={t('year.next')} disabled={!!loading || year >= 2099} onClick={() => changeYear(year + 1)}><Icon name="right" /></Button>
      </div>
      {loading ? <><small role="status"><span className="spinner" />
        {loading.month ? `${loading.index}/${loading.total} · ${monthName(loading.month)}` : t('year.checking')}
        {loading.count && <> · {t('year.issues', loading)}</>}</small>
        <Button onClick={() => controller.current.abort()}>{t('common.cancel')}</Button></> :
        other.length > 0 && <Button disabled={!available || !stale.length} onClick={() => load(stale)}>{t('year.syncOthers')}</Button>}
      <Button onClick={download} disabled={!fresh(now)}>{t('year.download')}</Button>
    </div>
    <p role="alert">{errorText(error)}</p>
    {!available && <div role="status" className="notice">{sync.state === 'loading' ? t('year.refreshing') :
      <>{sync.message ? errorText(sync.message) : t('year.reconnect')} {data.token && navigator.onLine && <Button className="plain" onClick={refresh}>{t('year.retry')}</Button>}</>}</div>}
    <Tabs label={t('year.title')} names={tabs} />
    <label className="yearPicker"><span className="sr">{t('year.section')}</span>
      <NativeSelect value={tab} onChange={e => setTab(e.target.value)}>{tabs.map(name => <option key={name} value={name}>{tabLabel(name)}</option>)}</NativeSelect>
    </label>
    <Panel name="Patterns" active={tab}>
      {tab === 'Patterns' && <Patterns key={year} {...{ data, year, today, go, load }} disabled={!!loading || !available} />}
    </Panel>
    <Panel name="Finance" active={tab}>
      {tab === 'Finance' && <Finance values={finance} year={year} />}
    </Panel>
    {finished && <Panel name="Recap" active={tab}>
      {tab === 'Recap' && <Recap key={year} {...{ data, year, annual, previous, snapshots, commit, syncHistory, print }}
        disabled={!available || !!loading} printReady={fresh(now)} months={() => setTab('Months')} />}
    </Panel>}
    <Panel name="Worklogs" active={tab}>
      <div className="row yearHeading"><small>{t('year.loaded', { loaded: snapshots.filter(Boolean).length, count: elapsed.length })}</small>
        {!!missing.length && <Button disabled={!available || !!loading} onClick={() => load(missing)}>{t('year.loadMissing')}</Button>}</div>
      {tab === 'Worklogs' && <Worklogs key={year} go={go} term={term} disabled={!!loading}
        logs={snapshots.flatMap(s => s?.entries ?? []).reverse()} />}
    </Panel>
    <Panel name="Overview" active={tab}>
      <dl className="checklist">
        <div><dt>{t('year.logged')}</dt><dd>{totals.complete ? compact(totals.logged) : '—'}</dd></div>
        <div><dt>{t('year.balanceToDate')}</dt><dd>{totals.complete ? balance(totals.logged - totals.target) : '—'}</dd></div>
        <div><dt>{t('year.dailyAverage')}</dt><dd>{totals.worked ? compact(Math.round(totals.logged / totals.worked)) : '—'}</dd></div>
        <div><dt>{t('year.weekends')}</dt><dd>{totals.complete ? weekends : '—'}</dd></div>
        {totals.invoices > 0 && <div><dt>{t('year.issuedNet', { count: totals.invoices })}</dt><dd><Amount cents={totals.net} /></dd></div>}
      </dl>
      <small>{t('year.balanceHelp')}</small>
      <div className="row yearHeading"><b>{t('year.monthlyHours')}</b><small className="barKey">{t('year.logged')} <span>{t('year.required')}</span></small></div>
      <MonthlyHours rows={rows} />
    </Panel>
    <Panel name="Leave" active={tab}>
      <Leave data={data} year={year} today={today} plan={loading ? null : plan} />
    </Panel>
    <Panel name="Projects" active={tab}>
      <Compare key={year} history={data.history} elapsed={elapsed} month={data.month} />
      <div className="row yearHeading"><b>{t('year.bySpace')}</b><small>{t('year.spaces', { count: projects.length })}</small></div>
      {!projects.length && <small>{t('year.noProjects')}</small>}
      <div className="projectTotals">
        {projects.map(([name, seconds]) => <div key={name}><b>{name}</b>
          <progress value={seconds} max={totals.logged || 1} aria-label={name} />{compact(seconds)}</div>)}
      </div>
    </Panel>
    <Panel name="Months" active={tab}>
      <div className="scroll" tabIndex={0} role="region" aria-label={t('year.monthlyTotals', { year })}><table className="ledger">
        <thead><tr>{['month', 'logged', 'required', 'balance', 'invoice', 'status'].map(key => <th key={key}>{t(`year.${key}`)}</th>)}</tr></thead>
        <tbody>{rows.map(({ month, required, saved, stale, invoice, status, changed }) =>
          <tr key={month} className={month === data.month ? 'viewed' : ''}>
            <th scope="row"><Button className="plain" disabled={!!loading} onClick={() => select(month)}
              title={saved ? t('year.synced', { time: timestamp(saved.time) }) : t('year.openMonth')}>{monthName(month).split(' ')[0]}</Button></th>
            <td>{saved ? compact(saved.total) : stale ? t('year.outdated') : '—'}</td><td>{compact(required * 3600)}</td>
            <td>{saved ? balance(saved.total - required * 3600) : '—'}</td><td>{t(`year.${invoice}`)}</td>
            <td>{t(`year.${status}`)}{changed && <small className="Short">{t('year.changed')}</small>}</td>
          </tr>
        )}</tbody>
      </table></div>
      {rows.some(row => !row.saved) && <small>{t('year.noData')}</small>}
    </Panel>
    <small className="yearStats">{elapsed.length ? t('year.coverage', { complete: totals.complete, count: elapsed.length }) : t('year.noMonths')}
      {outdated > 0 && <> {t('year.refreshCount', { count: outdated })}</>}
      {!!elapsed.length && !fresh(now) && <> {t('year.exportHelp')}</>}
      {data.hideAmounts && <> {t('year.hidden')}</>}</small>
  </Dialog>
}
