import { useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Gate, Settings } from './Account.jsx'
import { Days, MarkDays } from './Days.jsx'
import { Summary, Totals } from './Summary.jsx'
import { Forecast, Overview } from './Overview.jsx'
import { InvoiceIssued, useInvoices } from './Invoices.jsx'
import { AmountVisibility, Dialog, Icon, timestamp } from './ui.jsx'
import { monthName, shift, contractAt, report } from './month.js'
import { locks, profiles, remember } from './vault.js'
import { useWorklog } from './useWorklog.js'
import { useUpdates } from './useUpdates.js'
import { releases, since } from './releases.js'
import './style.css'

const root = document.documentElement
const darkMode = window.matchMedia('(prefers-color-scheme: dark)')
function applyTheme() {
  const { theme } = root.dataset
  root.classList.toggle('dark', theme === 'dark' || (theme !== 'light' && darkMode.matches))
}
darkMode.addEventListener('change', applyTheme)
applyTheme()

function WhatsNew({ history, close }) {
  return <Dialog view="news" title="What’s new in Worklog" close={close}>
    <div className="releaseNotes" role="region" aria-label="Release notes" tabIndex={0}>
      {history.map(({ version, changes }, index) => <details key={version} open={index === 0}>
        <summary>{version}<Icon name="right" /></summary>
        {changes.map(([label, text]) => <p key={label}><b>{label}.</b> {text}</p>)}
      </details>)}
    </div>
    <button className="primary" onClick={close}>Got it</button>
  </Dialog>
}

function Header({ name, settings, lock, update }) {
  return <header>
    <div className="wrap bar">
      <img src="./co3.png" width="72" height="24" alt="CO3" />
      <strong>Worklog</strong>
      <div className="spacer" />
      {update && <button id="update" onClick={update}>Update to new version</button>}
      {name && <>
        <span id="user">{name}</span>
        <nav>
          <button id="settings" onClick={settings}><Icon name="tune" />Settings</button>
          <button id="lock" onClick={lock}><Icon name="padlock" />Lock</button>
        </nav>
      </>}
    </div>
  </header>
}

function SyncState({ sync, snapshot, known, select }) {
  const notes = {
    disconnected: 'Disconnected. Add a token in Settings.',
    loading: sync.message || 'Refreshing Jira…', offline: 'Offline. Reconnect to refresh.',
    failed: `Sync failed. ${sync.message}`, ready: 'Jira synced'
  }
  return <div id="syncState" role="status" className={sync.state === 'failed' ? 'danger' : ''}>
    {sync.state === 'loading' && <span className="spinner" />}
    {notes[sync.state]}
    {known && ` · ${sync.state === 'ready' ? '' : 'Saved '}${timestamp(snapshot.time)}`} · Europe/Warsaw
    {!known && snapshot && sync.state !== 'loading' && <button className="plain" id="saved" onClick={() => select(snapshot.month)}>
      View saved {monthName(snapshot.month)}
    </button>}
  </div>
}

function Workspace({ session, updates, reset }) {
  const { data, sync, available, refresh, commit, stop } = useWorklog(session)
  const [dialog, setDialog] = useState(null)
  const [error, setError] = useState('')
  const [news, setNews] = useState(() => since(data.seenRelease))
  useLayoutEffect(() => {
    root.dataset.theme = data.theme ?? 'system'
    applyTheme()
    return () => {
      delete root.dataset.theme
      applyTheme()
    }
  }, [data.theme])
  function dismissNews() {
    setNews([])
    if (data.seenRelease !== __RELEASE__) {
      commit({ seenRelease: __RELEASE__ }).catch(e => setError(e.message))
    }
  }
  function toggle() {
    commit({ hideAmounts: !data.hideAmounts }).catch(e => setError(e.message))
  }
  const { month, snapshot, marks, name } = data
  const known = snapshot?.month === month
  const entries = known ? snapshot.entries : []
  const { today, due, error: reminderError } = useInvoices(data, session.vault.number, commit, available)
  const currentMonth = today.slice(0, 7)
  const contract = contractAt(data.contracts, month)
  const invoiced = contract.type === 'B2B' && data.issued?.[month]
  const period = month < currentMonth ? (invoiced ? 'Past month · Invoiced' : 'Past month')
    : month > currentMonth ? 'Future month' : ''
  const result = report(month, entries, marks, contract, today)
  const close = () => setDialog(null)
  const edit = date => setDialog({ view: 'mark', date })
  const update = updates.worker && (async () => {
    await stop()
    updates.worker.postMessage('activate')
  })

  async function lock() {
    try {
      await stop()
      await remember(null)
      locks?.postMessage(session.vault.id)
      reset()
    } catch { setError('Could not lock this browser. Check site storage and try again.') }
  }

  async function select(next, summary = false) {
    setError('')
    try {
      if (next !== month) await commit({ month: next })
      if (summary) setDialog({ view: 'summary' })
    }
    catch (e) { setError(e.message) }
  }
  const move = offset => select(shift(`${month}-01`, 0, offset).slice(0, 7))
  return <AmountVisibility value={{ hidden: !!data.hideAmounts, toggle }}>
    <Header name={name} settings={() => setDialog({ view: 'settings' })} lock={lock} update={update} />
    <main className="wrap" id="workspace">
      <p role="alert">{error || reminderError}</p>
      <div className="toolbar">
        <div className="row month">
          <h1 id="title"><button className="plain" title="Year overview" aria-label={`${monthName(month)} · Year overview`}
            onClick={() => setDialog({ view: 'year' })}>{monthName(month)} <Icon name="down" /></button></h1>
          <button id="prev" aria-label="Previous month" disabled={month <= '2000-01'} onClick={() => move(-1)}><Icon name="left" /></button>
          <button id="next" aria-label="Next month" disabled={month >= '2099-12'} onClick={() => move(1)}><Icon name="right" /></button>
        </div>
        <div className="row actions">
          {period && <button id="thisMonth" onClick={() => select(currentMonth)}>This month</button>}
          {due.length > 0 && <button className="invoiceDue" onClick={() => select(due[0], true)}>
            <Icon name="alert" />Invoice due: {monthName(due[0])}{due.length > 1 && ` +${due.length - 1}`}
          </button>}
          <button id="refresh" disabled={sync.state === 'loading' || !data.token} onClick={refresh}><Icon name="sync" />Refresh</button>
          <button id="mark" onClick={() => edit(month === currentMonth ? today : `${month}-01`)}><Icon name="calendar" />Mark days</button>
        </div>
      </div>
      <SyncState sync={sync} snapshot={snapshot} known={known} select={select} />
      <Days key={month} result={result} known={known} today={today} period={period} edit={edit} sync={sync.state}>
        <aside className="paper">
          <h2>Month totals</h2>
          <Totals result={result} contract={contract} known={known}>
            {known && <Forecast result={result} today={today} />}
          </Totals>
          {contract.type === 'B2B' && <InvoiceIssued data={data} commit={commit} />}
          <button className="primary" id="summary" onClick={() => setDialog({ view: 'summary' })}>Monthly summary <Icon name="right" /></button>
        </aside>
      </Days>
    </main>
    {dialog?.view === 'year' && <Overview data={data} today={today} available={available} commit={commit} close={close} select={next => { close(); select(next) }} />}
    {dialog?.view === 'settings' && <Settings key={month} data={data} contract={contract} session={session} commit={commit} stop={stop} close={close} updates={updates} updateApp={update} showNews={() => setNews(releases)} reset={reset} />}
    {dialog?.view === 'mark' && dialog.date.startsWith(month) && <MarkDays days={result.days} date={dialog.date} marks={marks} commit={commit} close={close} />}
    {dialog?.view === 'summary' && <Summary key={month} data={data} commit={commit} entries={entries} result={result} contract={contract} known={known} available={available} sync={sync} refresh={refresh} close={close} />}
    {news.length > 0 && <WhatsNew history={news} close={dismissNews} />}
  </AmountVisibility>
}

function App() {
  const [records, setRecords] = useState(null)
  const [session, setSession] = useState(null)
  const updates = useUpdates()
  const [error, setError] = useState('')
  function reset(restore = false) {
    setSession(null)
    setRecords(null)
    profiles(restore).then(({ records, session }) => {
      setRecords(records)
      if (session) setSession({ ...session, trusted: true })
    }).catch(e => setError(e.message))
  }
  useEffect(() => { reset(true) }, [])
  useEffect(() => {
    if (!session || !locks) return
    locks.onmessage = event => {
      if (event.data === session.vault.id) reset()
    }
    return () => { locks.onmessage = null }
  }, [session])
  return <>
    {session ? <Workspace session={session} updates={updates} reset={reset} /> : <>
      <Header update={updates.worker && (() => updates.worker.postMessage('activate'))} />
      <main className="wrap">
        <p id="fatal" role="alert">{error}</p>
        {records && <Gate records={records} open={setSession} reset={reset} />}
      </main>
    </>}
    {updates.status === 'unavailable' && <p id="cacheState" className="wrap" role="status">Offline startup unavailable. Check site permissions.</p>}
  </>
}

window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
createRoot(document.getElementById('root')).render(<App />)
