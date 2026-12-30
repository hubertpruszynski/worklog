import { Button } from '@/components/ui/button'
import { usePageTab } from './Mobile.jsx'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { useContext, useEffect, useRef, useState } from 'react'
import { accounting, email, monthName, shortDate, tsv, unpaidScenario } from './month.js'
import { Amount, AmountVisibility, Dialog, Icon, Panel, Tabs, downloadFile, timestamp } from './ui.jsx'
import { InvoiceIssued } from './Invoices.jsx'
import { analyze, balance, billingKey, changedDates, closingProgress, compact, health, invoiceLink, weeks } from './insights.js'

export function Simulator({ result, contract, close }) {
  const max = result.days.filter(day => day.target && day.regular).length
  const [count, setCount] = useState(String(Math.min(3, max)))
  const scenario = count && unpaidScenario(result, contract, Number(count))
  return <Dialog view="simulator" title="Unpaid leave calculator" close={close}>
    <p>{monthName(result.days[0].date.slice(0, 7))} · {result.unpaid.length} unpaid days already marked</p>
    <label className="simDays">Additional unpaid days
      <Input type="number" min="0" max={max} inputMode="numeric" value={count} onChange={e => setCount(e.target.value)} />
    </label>
    {scenario ? <dl className="checklist" aria-live="polite">
      <div><dt>Current net</dt><dd><Amount cents={result.invoice} /></dd></div>
      <div><dt>Net after leave</dt><dd><Amount cents={scenario.net} /></dd></div>
      <div><dt>Reduction</dt><dd><Amount cents={scenario.loss} /></dd></div>
      <div><dt>Required hours</dt><dd>{result.required} h → {scenario.hours} h</dd></div>
    </dl> : <p role="alert">Enter a whole number from 0 to {max}.</p>}
    <small>Based on {result.working} working days. Up to {max} scheduled weekdays can change to unpaid leave. This estimate does not change your calendar.</small>
  </Dialog>
}

function InvoiceAmount({ cents }) {
  const hidden = useContext(AmountVisibility)
  return <><Amount cents={cents} />
    {!hidden && <CopyField label="invoice amount" text={(cents / 100).toFixed(2)} />}
  </>
}

function CopyField({ label, text }) {
  const [feedback, setFeedback] = useState('')
  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(''), 2500)
    return () => clearTimeout(timer)
  }, [feedback])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setFeedback('Copied')
    } catch { setFeedback('Copy unavailable') }
  }
  return <>
    <Button className="plain copyAmount" aria-label={`Copy ${label}`} title={`Copy ${label}`} onClick={copy}>
      <Icon name={feedback === 'Copied' ? 'check' : 'duplicate'} />
    </Button>
    {feedback && <small role="status">{feedback}</small>}
  </>
}

export function Totals({ result, known, contract, children, showCalculation = false, simulate, display = {} }) {
  const [expanded, setExpanded] = useState(false)
  const calculation = showCalculation && contract.type === 'B2B' && result.working > 0
  return <>
    <dl className="hours">
      <div><dt>Logged</dt><dd>{known ? compact(result.total) : '—'}</dd></div>
      <div><dt>Required</dt><dd>{result.required} h</dd></div>
    </dl>
    {result.previous && <div className="carry">
      <span>{monthName(result.previous).split(' ')[0]} {result.carry == null ? 'unavailable' : balance(result.carry)}</span>
      <b>Plan {compact(result.plan)}</b>
    </div>}
    {children}
    <dl className="amounts">
      {!display.hideLeave && <div><dt>Leave</dt><dd>{result.paid.length} paid · {simulate && result.invoice != null
        ? <Button className="plain simulate" title="Unpaid leave calculator" aria-label="Unpaid leave calculator" onClick={simulate}>{result.unpaid.length} unpaid <Icon name="right" /></Button>
        : `${result.unpaid.length} unpaid`}</dd></div>}
      {!display.hideInvoice && contract.type === 'B2B' && <div>
        <dt>{calculation ? <Button className="plain formula" aria-expanded={expanded} aria-controls="invoiceCalculation"
          onClick={() => setExpanded(!expanded)}>Net invoice <Icon name={expanded ? 'down' : 'right'} /></Button> : 'Net invoice'}</dt>
        <dd>{result.invoice === null ? 'No working days' : <InvoiceAmount key={result.invoice} cents={result.invoice} />}</dd>
      </div>}
    </dl>
    {calculation && <small id="invoiceCalculation" hidden={!expanded}>
      <Amount cents={contract.base} /> × {result.working - result.unpaid.length} / {result.working} working days. Only unpaid leave reduces the invoice.
    </small>}
  </>
}

const describe = e => `${timestamp(e.time)} · ${e.key} · ${compact(e.seconds)}`

function ReportChanges({ changes, go }) {
  const { since, worklogs, fields, calendar } = changes
  return <section className="notice reportChanges">
    <b>Changes since {since === 'confirmation' ? 'report confirmation' : since}</b>
    {fields.length > 0 && <div>{fields.join(' · ')}</div>}
    {[['Jira worklogs', worklogs], ['Leave or calendar', calendar]].map(([label, dates]) =>
      dates.length > 0 && <div key={label}>{label}:
        {dates.map(date => <Button key={date} className="plain" onClick={() => go(date)}>{shortDate(date)}</Button>)}
      </div>)}
  </section>
}

function Insights({ result, projects, changes, reportChanges, go }) {
  const weekly = weeks(result.days, result.today)
  return <>
    {reportChanges && <ReportChanges changes={reportChanges} go={go} />}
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
      <summary>Jira changes since previous sync <small>{changes?.length ?? 'No comparison'}</small><Icon name="right" /></summary>
      {!changes ? <small>Sync this month again to compare its entries.</small> : !changes.length ? <small>No worklog changes between the last two Jira syncs.</small>
        : changes.map(({ kind, entry, before }) => <p key={entry.id}>
          <b>{kind}</b> {before && <del>{describe(before)}{before.summary !== entry.summary && ` · ${before.summary}`}</del>} {describe(entry)} · {entry.summary}
          {before?.comment !== undefined && before.comment !== entry.comment && ' · Comment changed'}
        </p>)}
    </details>
  </>
}

function Warnings({ result, go }) {
  const groups = [['No time logged', result.missing], ['Short days', result.short]]
  return groups.filter(([, dates]) => dates.length).map(([text, dates]) =>
    <div key={text}><b>{text}</b><div className="dates">
      {dates.map(date => <Button key={date} className="plain" onClick={() => go(date)}>{shortDate(date)}</Button>)}
    </div></div>)
}

function Health({ result, duplicates, update, go, record, hashes }) {
  const { reviewed = [] } = record
  const flags = health(result, duplicates, hashes, record.sent && record.baseline)
  const pending = flags.filter(f => !reviewed.includes(f.id))
  return flags.length > 0 && <details className={pending.length ? 'review' : ''}>
      <summary>Worklog health <small>{pending.length ? `${pending.length} to review` : 'Reviewed'}</small><Icon name="right" /></summary>
      {flags.map(({ date, label, key, id }) => <div key={id} className="row flag">
        <Button className="plain" onClick={() => go(date)}>{shortDate(date)}</Button>
        <span>{label} {key && <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(key)}`}>{key}</a>}</span>
        <label className="issued"><Checkbox checked={reviewed.includes(id)}
          onCheckedChange={checked => update({ reviewed: checked ? [...reviewed, id] : reviewed.filter(value => value !== id) })} />Reviewed</label>
      </div>)}
      <small>All distinct Jira entries count. Review long entries over 12 h, totals over 24 h and possible duplicates with the same issue, start and duration.</small>
    </details>
}

function InvoiceDetails({ data, result, issueDate, setIssueDate }) {
  const url = invoiceLink(data.invoiceUrl)
  const app = url?.hostname === 'www.ifirma.pl' ? 'iFirma' : url?.hostname
  const fields = [['Billing month', monthName(data.month)], ['Period end', result.days.at(-1).date], ['Today in Warsaw', result.today]]
  return <>
    <dl className="checklist invoiceFields">
      <div><dt>Net invoice</dt><dd><InvoiceAmount cents={result.invoice} /></dd></div>
      {fields.map(([label, text]) => <div key={label}><dt>{label}</dt>
        <dd>{text}<CopyField label={label.toLowerCase()} text={text} /></dd></div>)}
    </dl>
    {!data.closing?.[data.month]?.sent && <label className="theme">Issue date
      <DatePicker value={issueDate} onValueChange={setIssueDate} />
    </label>}
    {url ? <a className="invoiceApp" href={url.href} target="_blank" rel="noopener noreferrer">
      Open {app} <Icon name="external" /></a> : <small>You can add a shortcut to your invoicing app in Settings → Invoicing.</small>}
    {app === 'iFirma' && <small>In iFirma, use “Wystaw podobną” on your previous invoice. Check the dates and net amount before issuing.</small>}
  </>
}

const maxAge = 5 * 60 * 1000

function downloadReport(month, text) {
  downloadFile(`timesheet-${month}.tsv`, new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }))
}

function Archive({ data, result, record, available, ready, go, update, busy, error }) {
  const { month } = data
  const { submitted, issuedAt, issuedNet, issueDate, baseline, downloaded } = record
  const file = data.reports?.[month]
  const dates = changedDates(baseline, data.history?.[month]?.hashes)
  const showInvoice = submitted ? submitted.b2b : issuedAt || issuedNet != null
  return <>
    <div className="row closingHeading"><h3>Month archive</h3><small>Closed {timestamp(record.closed)}</small></div>
    {submitted && <>
      <dl className="hours">
        <div><dt>Submitted</dt><dd>{compact(submitted.total)}</dd></div>
        <div><dt>Required</dt><dd>{submitted.required} h</dd></div>
      </dl>
      <dl className="amounts">
        {['paid', 'unpaid'].map(key => <div key={key}><dt>{key === 'paid' ? 'Paid' : 'Unpaid'} leave</dt>
          <dd>{submitted[key].map(shortDate).join(', ') || 'None'}</dd></div>)}
      </dl>
    </>}
    <dl className="checklist reportInfo">
      {showInvoice && <div><dt>Invoice issued</dt><dd>{issueDate || (issuedAt ? timestamp(issuedAt) : 'Confirmed')}
        {issuedNet != null && <div><Amount cents={issuedNet} /></div>}
        {issueDate && issuedAt && <small>Confirmed {timestamp(issuedAt)}</small>}</dd></div>}
      <div><dt>Email sent</dt><dd>{timestamp(record.sent)}</dd></div>
    </dl>
    {file && file.time === downloaded
      ? <Button disabled={!available} onClick={() => ready() && downloadReport(month, file.text)}>Download original TSV</Button>
      : <small>No original file was stored in this browser for this submission.</small>}
    {available && <section className="comparison">
      <h3>Current Jira · {compact(result.total)} {submitted && `(${balance(result.total - submitted.total)})`}</h3>
      {!baseline ? <small>No submission comparison available.</small> : dates.length ? <>
        <small>Changed since submission · submitted → current</small>
        {dates.map(date => <Button key={date} className="plain command" onClick={() => go(date)}>
          {shortDate(date)} <span>{submitted && `${compact(submitted.daily[date] || 0)} → `}{compact(data.history[month].daily[date] || 0)} <Icon name="right" /></span>
        </Button>)}
      </> : <small>Worklogs match the submission.</small>}
      {record.billing && record.billing !== billingKey(data, month) && <p className="notice">Name, contract or calendar marks changed since submission.</p>}
    </section>}
    <p role="alert">{error}</p>
    <Button className="plain" disabled={busy} onClick={() => update({ closed: null }, true)}>Reopen month</Button>
  </>
}

export function Summary({ data, snapshot, go, commit, entries, result, known, contract, available: synced, sync, refresh, close, page }) {
  const { month, name } = data
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')
  const [tab, setTab] = usePageTab('summary', 'Summary')
  const [selected, select] = useState(null)
  const [busy, setBusy] = useState(false)
  const { projects, duplicates } = analyze(entries)
  const preview = useRef(null)
  const b2b = contract.type === 'B2B'
  const mail = email(month, name, contract.type, result)
  const text = `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.body}`
  const saved = known && snapshot.time
  const { record, steps, next, confirmed, downloaded, changedInvoice, hashes, billing, reportChanges } = closingProgress(data, result)
  const { sent, closed } = record
  const [issueDate, setIssueDate] = useState(record.issueDate || result.today)
  const changed = !!sent && !!reportChanges
  const index = sent ? steps.length : steps.indexOf(next)
  const step = selected && steps.includes(selected) && steps.indexOf(selected) < index ? selected : next
  const done = step === 'Done'
  const position = steps.indexOf(step)
  const heading = useRef(null)
  useEffect(() => {
    if (heading.current && tab === 'Summary') {
      heading.current.closest('[data-view=summary]').scrollTop = 0
      heading.current.focus({ preventScroll: true })
    }
  }, [step])
  async function update(patch, advance = false, file) {
    setError('')
    setBusy(true)
    try {
      await commit(current => ({
        closing: { ...current.closing, [month]: { ...current.closing?.[month], ...patch } },
        ...(file && { reports: { ...current.reports, [month]: file } })
      }))
      if (advance) select(null)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  const stale = () => saved && Date.now() - saved >= maxAge
  const available = synced && !stale() && !!hashes && navigator.onLine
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
    const file = { text: tsv(entries, name), time: Date.now() }
    downloadReport(month, file.text)
    if (!sent) {
      const { total, required, paid, unpaid } = result
      update({ downloaded: file.time, downloadHashes: hashes, downloadBilling: billing,
        submitted: { total, required, paid, unpaid, b2b, daily: data.history[month].daily } }, true, file)
    }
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
  const title = { Review: 'Review your month', Report: 'Download your timesheet', Invoice: 'Issue your invoice',
    Email: 'Email accounting', Done: 'Email sent' }[step]
  const canConfirm = available && !busy && (!b2b || result.invoice != null)
  const times = [[b2b ? 'Hours & amount confirmed' : 'Hours confirmed', record.confirmed],
    ['TSV downloaded', record.downloaded], ['Invoice issued', b2b && (record.issuedAt || data.issued?.[month]), record.issuedNet],
    ['Email sent', sent]]
  return <Dialog view="summary" page={page} title={monthName(month)} close={close} tabs={[tab, setTab]}>
    <Tabs label="Monthly summary" names={['Summary', 'Breakdown']} />
    <Panel name="Summary" active={tab}>
      {closed ? <Archive {...{ data, result, record, available, ready, go, update, busy, error }} /> : <>
      <div role="group" className="closingSteps" aria-label="Month closing">
        {steps.map((label, i) => <Button key={label} className="plain" disabled={i > index || busy}
          aria-current={label === step ? 'step' : undefined} onClick={() => select(label)}>
          <span>{i < index ? <><Icon name="check" /><span className="sr">Completed: </span></> : i + 1}</span>{label}
        </Button>)}
      </div>
      <div className="row closingHeading">
        <h3 ref={heading} tabIndex={-1} aria-live="polite">{title}</h3>
        <small>{done ? monthName(month) : `Step ${position + 1} of ${steps.length}`}</small>
      </div>
      {reportChanges && known && <div className="notice reportChanges">
        {changed ? 'The month changed after submission. Review the differences before correcting it.'
          : confirmed ? 'The previous download is out of date. Download a fresh TSV.'
            : 'Details changed since you confirmed this month. Review the totals and download a fresh TSV.'}
        <Button className="plain" onClick={() => setTab('Breakdown')}>View changes <Icon name="right" /></Button>
      </div>}
      {changedInvoice && <p className="notice">{!done && <>Issued net: <Amount cents={record.issuedNet} />. </>}The amount has changed. Check the invoice and update its confirmation.</p>}
      {step === 'Review' && <>
        <Totals result={result} known={known} contract={contract} showCalculation />
        {known && result.deficit > 0 && <details className="review">
          <summary><Icon name="alert" /><span>{compact(result.deficit)} to log</span><Icon name="right" /></summary>
          {result.carry < 0 && <small>Includes {compact(-result.carry)} carried over from {monthName(result.previous)}.</small>}
          <Warnings result={result} go={go} />
        </details>}
        {b2b && result.invoice == null && <small>Check your calendar. A working day is required to calculate the invoice.</small>}
      </>}
      {(step === 'Review' || done) && known && <Health {...{ result, duplicates, update, go, record, hashes }} />}
      {step === 'Report' && <>
        <p>Save the TSV for your email to accounting.</p>
        <dl className="checklist reportInfo">
          <div><dt>File</dt><dd>timesheet-{month}.tsv</dd></div>
          <div><dt>Name</dt><dd>{name}</dd></div>
          <div><dt>Worklogs</dt><dd>{entries.length} · {compact(result.total)}</dd></div>
          {record.downloaded && <div><dt>Last download</dt><dd>{timestamp(record.downloaded)}</dd></div>}
        </dl>
        {(downloaded || sent) && <Button id="download" disabled={!available || busy || (sent && changed)} onClick={download}>Download again</Button>}
      </>}
      {step === 'Invoice' && result.invoice != null && <InvoiceDetails {...{ data, result, issueDate, setIssueDate }} />}
      {step === 'Email' && <>
        <p>Attach the TSV{b2b ? ' and your invoice' : ''} manually before sending.</p>
        {available && !(sent && changed) && <details className="mail" ref={preview}>
          <summary>Email preview <small>{accounting}</small><Icon name="right" /></summary>
          <pre>{text}</pre>
        </details>}
        <div className="row compose">
          <Button id="copy" disabled={!available || changed} onClick={copy}>{copied === text ? 'Copied' : 'Copy email'}</Button>
          <Button id="gmail" className="primary" disabled={!available || changed} onClick={gmail}>Open in Gmail <Icon name="external" /></Button>
        </div>
      </>}
      {done && <dl className="checklist reportInfo">
        {times.map(([label, time, net]) => time && <div key={label}>
          <dt><Icon name="check" /> {label}</dt>
          <dd>{time === true ? 'Confirmed' : timestamp(time)}
            {net != null && <div>Net: <Amount cents={net} /></div>}
          </dd>
        </div>)}
      </dl>}
      </>}
    </Panel>
    <Panel name="Breakdown" active={tab}>
      {known ? <Insights result={result} projects={projects} changes={snapshot.changes} reportChanges={reportChanges} go={go} />
        : <small>No saved worklogs for this month.</small>}
    </Panel>
    {!available && <div role="status" className="notice">
      {sync.state === 'loading' || synced ? <><span className="spinner" />
        {stale() && `Data from ${timestamp(saved)} is out of date. `}Refreshing Jira, please wait… {sync.message}</>
        : <>{sync.message || 'Reconnect to Jira to download or prepare an email.'}
          {['failed', 'cancelled'].includes(sync.state) && <Button className="plain" onClick={refresh}>Retry</Button>}</>}
    </div>}
    {tab === 'Summary' && !closed && <div className="send">
      <p role="alert">{error}</p>
      <div className="row">
        {position > 0 && <Button className="plain" onClick={() => select(steps[position - 1])}>Back</Button>}
        {step !== next && <Button className="primary" onClick={() => select(null)}>{sent ? 'View status' : `Continue to ${next}`}</Button>}
        {step === 'Review' && !sent && !confirmed && <Button className="primary" disabled={!canConfirm}
          onClick={() => ready() && update({ confirmed: Date.now(), confirmHashes: hashes, confirmBilling: billing }, true)}>
          {b2b ? 'Confirm hours & net amount' : 'Confirm hours'} <Icon name="right" />
        </Button>}
        {step === 'Report' && !downloaded && !sent && <Button id="download" className="primary" disabled={!available || busy} onClick={download}>Download TSV</Button>}
        {step === 'Invoice' && !sent && <InvoiceIssued data={data} commit={commit} changedInvoice={changedInvoice} issueDate={issueDate} />}
        {step === 'Email' && !sent && <label className="issued"><Checkbox disabled={!available || busy} checked={false}
          onCheckedChange={() => ready() && update({ sent: Date.now(), baseline: record.downloadHashes, billing: record.downloadBilling }, true)} />
          I sent the email with {b2b ? 'both attachments' : 'the timesheet'}</label>}
        {done && <Button className="plain" disabled={busy} onClick={() => update({ sent: null, billing: null, baseline: null }, true)}>Undo email confirmation</Button>}
        {done && <Button className="primary" disabled={busy || !available}
          onClick={() => ready() && update({ closed: Date.now() }, true)}>Close month</Button>}
      </div>
    </div>}
  </Dialog>
}
