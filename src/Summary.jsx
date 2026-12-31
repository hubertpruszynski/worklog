import { Button } from '@/components/ui/button'
import { usePageTab } from './Mobile.jsx'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { useContext, useEffect, useRef, useState } from 'react'
import { unpaidScenario } from './month.js'
import { accounting, email, monthName as invoiceMonth, tsv } from './exports.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { Amount, AmountVisibility, Dialog, Icon, Panel, Tabs, downloadFile } from './ui.jsx'
import { InvoiceIssued } from './Invoices.jsx'
import { analyze, billingKey, changedDates, closingProgress, invoiceLink } from './insights.js'
import { Insights, Warnings, Health } from './MonthBreakdown.jsx'

export function Simulator({ result, contract, close }) {
  const { t, monthName, hour } = useLanguage()
  const max = result.days.filter(day => day.target && day.regular).length
  const [count, setCount] = useState(String(Math.min(3, max)))
  const scenario = count && unpaidScenario(result, contract, Number(count))
  return <Dialog view="simulator" title={t('billing.calculator')} close={close}>
    <p>{monthName(result.days[0].date.slice(0, 7))} · {t('billing.marked', { count: result.unpaid.length })}</p>
    <label className="simDays">{t('billing.additional')}
      <Input type="number" min="0" max={max} inputMode="numeric" value={count} onChange={e => setCount(e.target.value)}
        aria-invalid={!scenario} aria-describedby={!scenario ? 'simError' : undefined} />
    </label>
    {scenario ? <dl className="checklist" aria-live="polite">
      <div><dt>{t('billing.currentNet')}</dt><dd><Amount cents={result.invoice} /></dd></div>
      <div><dt>{t('billing.afterLeave')}</dt><dd><Amount cents={scenario.net} /></dd></div>
      <div><dt>{t('billing.reduction')}</dt><dd><Amount cents={scenario.loss} /></dd></div>
      <div><dt>{t('billing.requiredHours')}</dt><dd>{result.required} {hour} → {scenario.hours} {hour}</dd></div>
    </dl> : <p role="alert" id="simError">{t('billing.invalidDays', { max })}</p>}
    <small>{t('billing.estimate', { working: result.working, max })}</small>
  </Dialog>
}

function InvoiceAmount({ cents }) {
  const hidden = useContext(AmountVisibility)
  return <><Amount cents={cents} />
    {!hidden && <CopyField field="Amount" text={(cents / 100).toFixed(2)} />}
  </>
}

function CopyField({ field, text }) {
  const { t } = useLanguage()
  const label = t(`billing.copy${field}`, { text })
  const [feedback, setFeedback] = useState('')
  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(''), 2500)
    return () => clearTimeout(timer)
  }, [feedback])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setFeedback('billing.copied')
    } catch { setFeedback('billing.copyUnavailable') }
  }
  return <>
    <Button className="plain copyAmount" aria-label={label} title={label} onClick={copy}>
      <Icon name={feedback === 'billing.copied' ? 'check' : 'duplicate'} />
      {field !== 'Amount' && <small lang={field === 'Month' ? 'en' : undefined}>{text}</small>}
    </Button>
    {feedback && <small role="status">{t(feedback)}</small>}
  </>
}

export function Totals({ result, known, contract, children, showCalculation = false, simulate, openArchive, display = {} }) {
  const { t, monthName, compact, balance, hour } = useLanguage()
  const unpaid = t('billing.unpaid', { count: result.unpaid.length })
  const [expanded, setExpanded] = useState(false)
  const calculation = showCalculation && contract.type === 'B2B' && result.working > 0
  return <>
    <dl className="hours">
      <div><dt>{t('billing.logged')}</dt><dd>{known ? compact(result.total) : '—'}</dd></div>
      <div><dt>{t('billing.required')}</dt><dd>{result.required} {hour}</dd></div>
    </dl>
    {result.previous && <div className="carry">
      {result.carry == null
        ? <Button className="plain" title={t('billing.archive')} onClick={() => openArchive(result.previous)}>
          {t('billing.unconfirmedBalance', { month: monthName(result.previous) })}<Icon name="right" />
        </Button>
        : <span>{monthName(result.previous).split(' ')[0]} · {balance(result.carry)}</span>}
      <b>{t(result.carry == null ? 'billing.unadjustedPlan' : 'billing.plan', { time: compact(result.plan) })}</b>
    </div>}
    {children}
    <dl className="amounts">
      {!display.hideLeave && <div><dt>{t('billing.leave')}</dt><dd>{t('billing.paid', { count: result.paid.length })} · {simulate && result.invoice != null
        ? <Button className="plain simulate" title={t('billing.calculator')} onClick={simulate}>{unpaid} <span className="sr">{t('billing.calculator')}</span><Icon name="right" /></Button>
        : unpaid}</dd></div>}
      {!display.hideInvoice && contract.type === 'B2B' && <div>
        <dt>{calculation ? <Button className="plain formula" aria-expanded={expanded} aria-controls="invoiceCalculation"
          onClick={() => setExpanded(!expanded)}>{t('billing.netInvoice')} <Icon name={expanded ? 'down' : 'right'} /></Button> : t('billing.netInvoice')}</dt>
        <dd>{result.invoice === null ? t('billing.noDays') : <InvoiceAmount key={result.invoice} cents={result.invoice} />}</dd>
      </div>}
    </dl>
    {calculation && <small id="invoiceCalculation" hidden={!expanded}>
      <Amount cents={contract.base} /> × {result.working - result.unpaid.length} / {result.working}. {t('billing.formula')}
    </small>}
  </>
}

function InvoiceDetails({ data, result, issueDate, setIssueDate }) {
  const { t, monthName, shortDate } = useLanguage()
  const url = invoiceLink(data.invoiceUrl)
  const app = url?.hostname === 'www.ifirma.pl' ? 'iFirma' : url?.hostname
  const end = result.days.at(-1).date
  const fields = [['Month', monthName(data.month), invoiceMonth(data.month)], ['End', shortDate(end), end], ['Today', shortDate(result.today), result.today]]
  return <>
    <dl className="checklist invoiceFields">
      <div><dt>{t('billing.netInvoice')}</dt><dd><InvoiceAmount cents={result.invoice} /></dd></div>
      {fields.map(([field, value, text]) => <div key={field}><dt>{t(`billing.field${field}`)}</dt>
        <dd>{value}<CopyField field={field} text={text} /></dd></div>)}
    </dl>
    {!data.closing?.[data.month]?.sent && <label className="theme">{t('billing.issueDate')}
      <DatePicker value={issueDate} onValueChange={setIssueDate} />
    </label>}
    {url ? <a className="invoiceApp" href={url.href} target="_blank" rel="noopener noreferrer">
      {t('billing.openApp', { app })} <Icon name="external" /></a> : <small>{t('billing.shortcut')}</small>}
    {url?.hostname === 'www.ifirma.pl' && <small>{t('billing.ifirma')}</small>}
  </>
}

const maxAge = 5 * 60 * 1000
const reportFile = month => `timesheet-${month}.tsv`

function downloadReport(month, text) {
  downloadFile(reportFile(month), new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }))
}

function Archive({ data, result, record, available, ready, go, update, busy, error }) {
  const { t, timestamp, compact, hour, labels, shortDate, balance, errorText } = useLanguage()
  const { month } = data
  const { submitted, issuedAt, issuedNet, issueDate, baseline, downloaded } = record
  const file = data.reports?.[month]
  const dates = changedDates(baseline, data.history?.[month]?.hashes)
  const showInvoice = submitted ? submitted.b2b : issuedAt || issuedNet != null
  return <>
    <div className="row closingHeading"><h3>{t('billing.archive')}</h3><small>{t('billing.closed', { time: timestamp(record.closed) })}</small></div>
    {submitted && <>
      <dl className="hours">
        <div><dt>{t('billing.submitted')}</dt><dd>{compact(submitted.total)}</dd></div>
        <div><dt>{t('billing.required')}</dt><dd>{submitted.required} {hour}</dd></div>
      </dl>
      <dl className="amounts">
        {['paid', 'unpaid'].map(key => <div key={key}><dt>{labels[key]}</dt>
          <dd>{submitted[key].map(shortDate).join(', ') || t('billing.none')}</dd></div>)}
      </dl>
    </>}
    <dl className="checklist reportInfo">
      {showInvoice && <div><dt>{t('billing.issued')}</dt><dd>{issueDate ? shortDate(issueDate) : issuedAt ? timestamp(issuedAt) : t('billing.confirmed')}
        {issuedNet != null && <div><Amount cents={issuedNet} /></div>}
        {issueDate && issuedAt && <small>{t('billing.confirmedAt', { time: timestamp(issuedAt) })}</small>}</dd></div>}
      <div><dt>{t('billing.sent')}</dt><dd>{timestamp(record.sent)}</dd></div>
    </dl>
    {file && file.time === downloaded
      ? <Button disabled={!available} onClick={() => ready() && downloadReport(month, file.text)}>{t('billing.original')}</Button>
      : <small>{t('billing.noOriginal')}</small>}
    {available && <section className="comparison">
      <h3>{t('billing.currentJira')} · {compact(result.total)} {submitted && `(${balance(result.total - submitted.total)})`}</h3>
      {!baseline ? <small>{t('billing.noBaseline')}</small> : dates.length ? <>
        <small>{t('billing.comparison')}</small>
        {dates.map(date => <Button key={date} className="plain command" onClick={() => go(date)}>
          {shortDate(date)} <span>{submitted && `${compact(submitted.daily[date] || 0)} → `}{compact(data.history[month].daily[date] || 0)} <Icon name="right" /></span>
        </Button>)}
      </> : <small>{t('billing.match')}</small>}
      {record.billing && record.billing !== billingKey(data, month) && <p className="notice">{t('billing.billingChanged')}</p>}
    </section>}
    <p role="alert">{errorText(error)}</p>
    <Button className="plain" disabled={busy} onClick={() => update({ closed: null }, true)}>{t('billing.reopen')}</Button>
  </>
}

function AccountingEmail({ month, name, contract, result, available, ready, changed, setError }) {
  const { t } = useLanguage()
  const [copied, setCopied] = useState('')
  const preview = useRef(null)
  const b2b = contract.type === 'B2B'
  const mail = email(month, name, contract.type, result)
  const text = `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.body}`
  async function copy() {
    if (!ready()) return
    setError('')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
    } catch {
      if (preview.current) preview.current.open = true
      setCopied('')
      setError({ key: 'billing.clipboard' })
    }
  }
  function gmail() {
    if (!ready()) return
    const query = new URLSearchParams({ view: 'cm', fs: '1', to: mail.to, su: mail.subject, body: mail.body })
    window.open(`https://mail.google.com/mail/?${query}`, '_blank', 'noopener,noreferrer')
  }
  return <>
    <p>{t(b2b ? 'billing.attachBoth' : 'billing.attachReport')}</p>
    {available && !changed && <details className="mail" ref={preview}>
      <summary>{t('billing.preview')} <small>{accounting}</small><Icon name="right" /></summary>
      <pre lang="en">{text}</pre>
    </details>}
    <div className="row compose">
      <Button id="copy" disabled={!available || changed} onClick={copy}>{t(copied === text ? 'billing.copied' : 'billing.copyEmail')}</Button>
      <Button id="gmail" className="primary" disabled={!available || changed} onClick={gmail}>{t('billing.gmail')} <Icon name="external" /></Button>
    </div>
  </>
}

export function Summary({ data, snapshot, go, openArchive, commit, entries, result, known, contract, available: synced, sync, refresh, close, page }) {
  const { t, monthName, compact, timestamp, errorText } = useLanguage()
  const { month, name } = data
  const [error, setError] = useState('')
  const [tab, setTab] = usePageTab('summary', 'Summary')
  const [selected, select] = useState(null)
  const [busy, setBusy] = useState(false)
  const { projects, duplicates } = analyze(entries)
  const b2b = contract.type === 'B2B'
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
    } catch (e) { setError(e) }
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
  const title = done ? t('billing.sent') : t(`billing.title${step}`)
  const canConfirm = available && !busy && (!b2b || result.invoice != null)
  const times = [[b2b ? 'billing.amountConfirmed' : 'billing.hoursConfirmed', record.confirmed],
    ['billing.downloaded', record.downloaded], ['billing.issued', b2b && (record.issuedAt || data.issued?.[month]), record.issuedNet],
    ['billing.sent', sent]]
  return <Dialog view="summary" page={page} title={monthName(month)} close={close} tabs={[tab, setTab]}>
    <Tabs label={t('billing.summary')} names={['Summary', 'Breakdown']} />
    <Panel name="Summary" active={tab}>
      {closed ? <Archive {...{ data, result, record, available, ready, go, update, busy, error }} /> : <>
      <div role="group" className="closingSteps" aria-label={t('billing.closing')}>
        {steps.map((label, i) => <Button key={label} className="plain" disabled={i > index || busy}
          aria-current={label === step ? 'step' : undefined} onClick={() => select(label)}>
          <span>{i < index ? <><Icon name="check" /><span className="sr">{t('billing.completed')}: </span></> : i + 1}</span>{t(`billing.step${label}`)}
        </Button>)}
      </div>
      <div className="row closingHeading">
        <h3 ref={heading} tabIndex={-1} aria-live="polite">{title}</h3>
        <small>{done ? monthName(month) : t('billing.step', { position: position + 1, total: steps.length })}</small>
      </div>
      {reportChanges && known && <div className="notice reportChanges">
        {t(changed ? 'billing.afterSubmission' : confirmed ? 'billing.staleDownload' : 'billing.afterConfirmation')}
        <Button className="plain" onClick={() => setTab('Breakdown')}>{t('billing.viewChanges')} <Icon name="right" /></Button>
      </div>}
      {changedInvoice && <p className="notice">{!done && <>{t('billing.issuedNet')}: <Amount cents={record.issuedNet} />. </>}{t('billing.invoiceChanged')}</p>}
      {step === 'Review' && <>
        <Totals result={result} known={known} contract={contract} showCalculation openArchive={openArchive} />
        {known && result.deficit > 0 && <details className="review">
          <summary><Icon name="alert" /><span>{t('billing.deficit', { time: compact(result.deficit) })}</span><Icon name="right" /></summary>
          {result.carry < 0 && <small>{t('billing.carry', { time: compact(-result.carry), month: monthName(result.previous) })}</small>}
          <Warnings result={result} go={go} />
        </details>}
        {b2b && result.invoice == null && <small>{t('billing.checkCalendar')}</small>}
      </>}
      {(step === 'Review' || done) && known && <Health {...{ result, duplicates, update, go, record, hashes }} />}
      {step === 'Report' && <>
        <p>{t('billing.saveReport')}</p>
        <dl className="checklist reportInfo">
          <div><dt>{t('billing.file')}</dt><dd>{reportFile(month)}</dd></div>
          <div><dt>{t('billing.name')}</dt><dd>{name}</dd></div>
          <div><dt>{t('billing.worklogs')}</dt><dd>{entries.length} · {compact(result.total)}</dd></div>
          {record.downloaded && <div><dt>{t('billing.lastDownload')}</dt><dd>{timestamp(record.downloaded)}</dd></div>}
        </dl>
        {(downloaded || sent) && <Button id="download" disabled={!available || busy || (sent && changed)} onClick={download}>{t('billing.again')}</Button>}
      </>}
      {step === 'Invoice' && result.invoice != null && <InvoiceDetails {...{ data, result, issueDate, setIssueDate }} />}
      {step === 'Email' && <AccountingEmail {...{ month, name, contract, result, available, ready, changed, setError }} />}
      {done && <dl className="checklist reportInfo">
        {times.map(([label, time, net]) => time && <div key={label}>
          <dt><Icon name="check" /> {t(label)}</dt>
          <dd>{time === true ? t('billing.confirmed') : timestamp(time)}
            {net != null && <div>{t('billing.net')}: <Amount cents={net} /></div>}
          </dd>
        </div>)}
      </dl>}
      </>}
    </Panel>
    <Panel name="Breakdown" active={tab}>
      {known ? <Insights result={result} projects={projects} changes={snapshot.changes} reportChanges={reportChanges} go={go} />
        : <small>{t('billing.noSaved')}</small>}
    </Panel>
    {!available && <div role="status" className="notice">
      {sync.state === 'loading' || synced ? <><span className="spinner" />
        {stale() && t('billing.stale', { time: timestamp(saved) })} {t('billing.refreshing')} {errorText(sync.message)}</>
        : <>{errorText(sync.message) || t('billing.reconnect')}
          {['failed', 'cancelled'].includes(sync.state) && <Button className="plain" onClick={refresh}>{t('billing.retry')}</Button>}</>}
    </div>}
    {tab === 'Summary' && !closed && <div className="send">
      <p role="alert">{errorText(error)}</p>
      <div className="row">
        {position > 0 && <Button className="plain" onClick={() => select(steps[position - 1])}>{t('common.back')}</Button>}
        {step !== next && <Button className="primary" onClick={() => select(null)}>{sent ? t('billing.status') : t(`billing.continue${next}`)}</Button>}
        {step === 'Review' && !sent && !confirmed && <Button className="primary" disabled={!canConfirm}
          onClick={() => ready() && update({ confirmed: Date.now(), confirmHashes: hashes, confirmBilling: billing }, true)}>
          {t(b2b ? 'billing.confirmAmount' : 'billing.confirmHours')} <Icon name="right" />
        </Button>}
        {step === 'Report' && !downloaded && !sent && <Button id="download" className="primary" disabled={!available || busy} onClick={download}>{t('billing.downloadReport')}</Button>}
        {step === 'Invoice' && !sent && <InvoiceIssued data={data} commit={commit} changedInvoice={changedInvoice} issueDate={issueDate} />}
        {step === 'Email' && !sent && <label className="issued"><Checkbox disabled={!available || busy} checked={false}
          onCheckedChange={() => ready() && update({ sent: Date.now(), baseline: record.downloadHashes, billing: record.downloadBilling }, true)} />
          {t(b2b ? 'billing.sentBoth' : 'billing.sentReport')}</label>}
        {done && <Button className="plain" disabled={busy} onClick={() => update({ sent: null, billing: null, baseline: null }, true)}>{t('billing.undoSent')}</Button>}
        {done && <Button className="primary" disabled={busy || !available}
          onClick={() => ready() && update({ closed: Date.now() }, true)}>{t('billing.close')}</Button>}
      </div>
    </div>}
  </Dialog>
}
