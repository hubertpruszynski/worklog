import { useContext, useEffect, useRef, useState } from 'react'
import { accounting, email, monthName, shortDate, tsv } from './month.js'
import { Amount, AmountVisibility, Dialog, Icon, Panel, Tabs, downloadFile, timestamp } from './ui.jsx'
import { InvoiceIssued } from './Invoices.jsx'
import { analyze, balance, compact, weeks } from './insights.js'

function InvoiceAmount({ cents }) {
  const { hidden } = useContext(AmountVisibility)
  const [feedback, setFeedback] = useState('')
  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(''), 2500)
    return () => clearTimeout(timer)
  }, [feedback])
  async function copy() {
    try {
      await navigator.clipboard.writeText((cents / 100).toFixed(2))
      setFeedback('Copied')
    } catch { setFeedback('Copy unavailable') }
  }
  return <><Amount cents={cents} />
    {!hidden && <button className="plain copyAmount" aria-label="Copy invoice amount" title="Copy invoice amount" onClick={copy}>
      <Icon name={feedback === 'Copied' ? 'check' : 'duplicate'} />
    </button>}
    {feedback && <small role="status">{feedback}</small>}
  </>
}

export function Totals({ result, known, contract, children }) {
  return <>
    <dl className="hours">
      <div><dt>Logged</dt><dd>{known ? compact(result.total) : '—'}</dd></div>
      <div><dt>Required</dt><dd>{result.required} h</dd></div>
    </dl>
    {children}
    <dl className="amounts">
      <div><dt>Leave</dt><dd>{result.paid.length} paid · {result.unpaid.length} unpaid</dd></div>
      {contract.type === 'B2B' && <div>
        <dt>Net invoice</dt><dd>{result.invoice === null ? 'No working days' : <InvoiceAmount key={result.invoice} cents={result.invoice} />}</dd>
      </div>}
    </dl>
  </>
}

const describe = e => `${timestamp(e.time)} · ${e.key} · ${compact(e.seconds)}`

function Insights({ result, projects, changes }) {
  const weekly = weeks(result.days, result.today)
  return <>
    <details open={weekly.length > 0}>
      <summary>Weekly balance <Icon name="right" /></summary>
      <small>{weekly.length ? 'Only completed days count, through yesterday in Warsaw.' : 'No completed days in this month yet.'}</small>
      {weekly.length > 0 && <table className="ledger">
        <thead><tr><th>Dates</th><th>Logged</th><th>Target</th><th>Balance</th></tr></thead>
        <tbody>{weekly.map(w => <tr key={w.from}>
          <th scope="row">{shortDate(w.from)}{w.to !== w.from && `–${Number(w.to.slice(-2))}`}</th>
          <td>{compact(w.total)}</td><td>{compact(w.required)}</td>
          <td className={w.balance < 0 ? 'Missing' : 'met'}>{w.balance === 0 ? 'OK' : balance(w.balance)}</td>
        </tr>)}</tbody>
      </table>}
    </details>
    {projects.length > 0 && <details>
      <summary>Jira projects <small>{projects.length}</small><Icon name="right" /></summary>
      {projects.map(({ name, total, issues }) => <details className="project" key={name}>
        <summary>{name} <small>{compact(total)}</small><Icon name="right" /></summary>
        {[...issues].map(([key, seconds]) => <div className="row" key={key}>
          <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(key)}`}>{key}</a>
          <div className="spacer" />{compact(seconds)}
        </div>)}
      </details>)}
    </details>}
    <details className="changes">
      <summary>Changes since previous sync <small>{changes?.length ?? 'No comparison'}</small><Icon name="right" /></summary>
      {!changes ? <small>Sync this month again to compare its entries.</small> : !changes.length ? <small>No changes.</small>
        : changes.map(({ kind, entry, before }) => <p key={entry.id}>
          <b>{kind}</b> {before && <del>{describe(before)}{before.summary !== entry.summary && ` · ${before.summary}`}</del>} {describe(entry)} · {entry.summary}
          {before?.comment !== undefined && before.comment !== entry.comment && ' · Comment changed'}
        </p>)}
    </details>
  </>
}

function Warnings({ result }) {
  const groups = [['No time logged', result.missing], ['Short days', result.short], ['Work on leave', result.conflicts]]
  return groups.filter(([, dates]) => dates.length).map(([text, dates]) =>
    <div key={text}><b>{text}</b><div className="dates">
      {dates.map(shortDate).join(', ')}
    </div></div>)
}

const maxAge = 5 * 60 * 1000

export function Summary({ data, commit, entries, result, known, contract, available: synced, sync, refresh, close }) {
  const { month, name } = data
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')
  const [tab, setTab] = useState('Summary')
  const { projects, duplicates } = analyze(entries)
  const preview = useRef(null)
  const b2b = contract.type === 'B2B'
  const mail = email(month, name, contract.type, result)
  const text = `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.body}`
  const saved = known && data.snapshot.time
  const stale = () => saved && Date.now() - saved >= maxAge
  const available = synced && !stale()
  useEffect(() => {
    if (!synced) return
    const timer = setTimeout(refresh, Math.max(0, saved + maxAge - Date.now()))
    return () => clearTimeout(timer)
  }, [saved, synced, refresh])
  function ready() {
    if (synced && stale()) refresh()
    return available && !stale() && navigator.onLine
  }
  function download() {
    if (!ready()) return
    downloadFile(`timesheet-${month}.tsv`, new Blob([tsv(entries, name)], { type: 'text/tab-separated-values;charset=utf-8' }))
  }
  async function copy() {
    if (!ready()) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
    } catch {
      setTab('Summary')
      if (preview.current) preview.current.open = true
      setError('Clipboard unavailable. Select and copy the email above.')
    }
  }
  function gmail() {
    if (!ready()) return
    const query = new URLSearchParams({ view: 'cm', fs: '1', to: mail.to, su: mail.subject, body: mail.body })
    window.open(`https://mail.google.com/mail/?${query}`, '_blank', 'noopener,noreferrer')
  }
  return <Dialog view="summary" title={monthName(month)} close={close}>
    <Tabs label="Monthly summary" names={['Summary', 'Breakdown']} active={tab} select={setTab} />
    <Panel name="Summary" active={tab}>
      <Totals result={result} known={known} contract={contract} />
      {b2b && result.working > 0 && <small><Amount cents={contract.base} /> × {result.working - result.unpaid.length} / {result.working} working days. Only unpaid leave reduces the invoice.</small>}
      {b2b && <InvoiceIssued data={data} commit={commit} />}
      {known && result.issues.length > 0 && <details className="review">
        <summary><Icon name="alert" />
          <span>{result.deficit > 0 && `${compact(result.deficit)} to log`}
          {result.deficit > 0 && result.conflicts.length > 0 && ' · '}
          {result.conflicts.length > 0 && 'Work on leave'}</span><Icon name="right" />
        </summary>
        <Warnings result={result} />
      </details>}
      {duplicates.length > 0 && <details className="review">
        <summary><Icon name="alert" />Possible duplicates ({duplicates.length})<Icon name="right" /></summary>
        <div>Same issue, start and duration. All distinct Jira entries are counted.</div>
        {duplicates.map(group => <div key={group[0].id || describe(group[0])}>{group.length} × {describe(group[0])}</div>)}
      </details>}
      {available && <details className="mail" ref={preview}>
        <summary>Email preview <small>{accounting}</small><Icon name="right" /></summary>
        <pre>{text}</pre>
      </details>}
    </Panel>
    <Panel name="Breakdown" active={tab}>
      {known ? <Insights result={result} projects={projects} changes={data.snapshot.changes} />
        : <small>No saved worklogs for this month.</small>}
    </Panel>
    {!available && <div role="status" className="notice">
      {sync.state === 'loading' || synced ? <><span className="spinner" />
        {stale() && `Data from ${timestamp(saved)} is out of date. `}Refreshing Jira, please wait… {sync.message}</>
        : <>{sync.message || 'Reconnect to Jira to download or prepare an email.'}
          {sync.state === 'failed' && <button className="plain" onClick={refresh}>Retry</button>}</>}
    </div>}
    <div className="send">
      {available && <small>Attach the TSV{b2b ? ' and your invoice' : ''} manually before sending.</small>}
      <p role="alert">{error}</p>
      <div className="row">
        <button id="download" disabled={!available} onClick={download}>Download TSV</button>
        <button id="copy" disabled={!available} onClick={copy}>{copied === text ? 'Copied' : 'Copy email'}</button>
        <button id="gmail" className="primary" disabled={!available} onClick={gmail}>Open in Gmail <Icon name="external" /></button>
      </div>
    </div>
  </Dialog>
}
