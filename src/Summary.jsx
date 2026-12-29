import { useRef, useState } from 'react'
import { accounting, elapsed, email, monthName, shortDate, tsv } from './month.js'
import { Amount, Dialog, Icon } from './ui.jsx'
import { InvoiceIssued } from './Invoices.jsx'

export function Totals({ result, known, contract }) {
  return <dl>
    <dt>Logged</dt><dd>{known ? elapsed(result.total) : '—'}</dd>
    <dt>Required</dt><dd>{result.required} h</dd>
    <dt>Paid leave</dt><dd>{result.paid.length}</dd>
    <dt>Unpaid leave</dt><dd>{result.unpaid.length}</dd>
    {contract.type === 'B2B' && <>
      <dt>Net invoice</dt><dd>{result.invoice === null ? 'No working days' : <Amount cents={result.invoice} />}</dd>
    </>}
  </dl>
}

function Warnings({ result }) {
  const groups = [['No time logged', result.missing], ['Short days', result.short], ['Work on leave', result.conflicts]]
  return groups.filter(([, dates]) => dates.length).map(([text, dates]) =>
    <div key={text}><b>{text}</b><div className="dates">
      {dates.map(shortDate).join(', ')}
    </div></div>)
}

export function Summary({ data, commit, entries, result, known, contract, available, close }) {
  const { month, name } = data
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const preview = useRef(null)
  const b2b = contract.type === 'B2B'
  const mail = email(month, name, contract.type, result)
  const text = `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.body}`
  function download() {
    if (!available || !navigator.onLine) return
    const a = document.createElement('a')
    a.download = `timesheet-${month}.tsv`
    a.href = URL.createObjectURL(new Blob([tsv(entries, name)], { type: 'text/tab-separated-values;charset=utf-8' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  async function copy() {
    if (!available || !navigator.onLine) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      if (preview.current) preview.current.open = true
      setError('Clipboard unavailable. Select and copy the email above.')
    }
  }
  function gmail() {
    if (!available || !navigator.onLine) return
    const query = new URLSearchParams({ view: 'cm', fs: '1', to: mail.to, su: mail.subject, body: mail.body })
    window.open(`https://mail.google.com/mail/?${query}`, '_blank', 'noopener,noreferrer')
  }
  return <Dialog view="summary" title={monthName(month)} close={close}>
    <Totals result={result} known={known} contract={contract} />
    {b2b && result.working > 0 && <small><Amount cents={contract.base} /> × {result.working - result.unpaid.length} / {result.working} working days. Only unpaid leave reduces the invoice.</small>}
    {b2b && <InvoiceIssued data={data} commit={commit} />}
    {known && result.issues.length > 0 && <details className="review">
      <summary><Icon name="alert" />
        <span>{result.deficit > 0 && `${elapsed(result.deficit)} to log`}
        {result.deficit > 0 && result.conflicts.length > 0 && ' · '}
        {result.conflicts.length > 0 && 'Work on leave'}</span><Icon name="right" />
      </summary>
      <Warnings result={result} />
    </details>}
    {!available && <p className="notice">Refresh successfully online to download or prepare an email.</p>}
    {available && <details className="mail" ref={preview}>
      <summary>Email preview <small>{accounting}</small><Icon name="right" /></summary>
      <pre>{text}</pre>
    </details>}
    <div className="send">
      {available && <small>Attach the TSV{b2b ? ' and your invoice' : ''} manually before sending.</small>}
      <p role="alert">{error}</p>
      <div className="row">
        <button id="download" disabled={!available} onClick={download}>Download TSV</button>
        <button id="copy" disabled={!available} onClick={copy}>{copied ? 'Copied' : 'Copy email'}</button>
        <button id="gmail" className="primary" disabled={!available} onClick={gmail}>Open in Gmail <Icon name="external" /></button>
      </div>
    </div>
  </Dialog>
}
