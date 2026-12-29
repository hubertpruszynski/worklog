import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Gate, Settings } from './Account.jsx'
import { CalendarHistory, Days, MarkDays } from './Days.jsx'
import { WorklogEditor } from './WorklogEditor.jsx'
import { LeavePlanner } from './LeavePlanner.jsx'
import { carriedLeave } from './planner.js'
import { Simulator, Summary, Totals } from './Summary.jsx'
import { Forecast, Overview } from './Overview.jsx'
import { useInvoices } from './Invoices.jsx'
import { AmountVisibility, Dialog, Icon, timestamp } from './ui.jsx'
import { monthName, shift, contractAt, report, undoCalendar } from './month.js'
import { locks, profiles, remember, touchSession } from './vault.js'
import { previousBalance, snapshotFor, submissionChanged } from './insights.js'
import { useWorklog } from './useWorklog.js'
import { useShare } from './useShare.js'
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
      {history.map(({ version, changes }, index) => <details key={version} name="releases" open={index === 0}>
        <summary>{version}<Icon name="right" /></summary>
        {changes.map(([label, text], i) => <details key={label} name={version} open={!i}>
          <summary>{label}<Icon name="right" /></summary>
          <p>{text}</p>
        </details>)}
      </details>)}
    </div>
    <button className="primary" onClick={close}>Got it</button>
  </Dialog>
}

function Header({ name, settings, lock, update, commands, full, toggleFull }) {
  const label = full ? 'Exit full-screen calendar' : 'Full-screen calendar'
  return <header>
    <div className="wrap bar">
      <img src="./co3.png" width="72" height="24" alt="CO3" />
      <strong>Worklog</strong>
      <div className="spacer" />
      {update && <button id="update" onClick={update}>Update to new version</button>}
      {name && <>
        <span id="user">{name}</span>
        <nav>
          <button className="fullToggle" title={`${label} (${full ? 'Esc' : 'F'})`} aria-label={label} onClick={toggleFull}>
            <Icon name={full ? 'shrink' : 'expand'} />
          </button>
          <button title="Quick actions (⌘ K / Ctrl K)" aria-label="Quick actions" onClick={commands}><Icon name="search" /></button>
          <button id="settings" title="Settings" onClick={settings}><Icon name="tune" /><span>Settings</span></button>
          <button id="lock" title="Lock" onClick={lock}><Icon name="padlock" /><span>Lock</span></button>
        </nav>
      </>}
    </div>
  </header>
}

function SyncState({ sync, snapshot, known, select, alerts }) {
  const notes = {
    disconnected: 'Disconnected. Add a token in Settings.',
    loading: sync.message || 'Refreshing Jira…', offline: 'Offline. Reconnect to refresh.',
    failed: `Sync failed. ${sync.message}`, ready: 'Jira synced', cancelled: sync.message
  }
  return <div id="syncState" role="status" className={sync.state === 'failed' ? 'danger' : ''}>
    {sync.state === 'loading' && <span className="spinner" />}
    {notes[sync.state]}
    {alerts}
    {known && ` · ${sync.state === 'ready' ? '' : 'Saved '}${timestamp(snapshot.time)}`} · Europe/Warsaw
    {!known && snapshot && sync.state !== 'loading' && <button className="plain" id="saved" onClick={() => select(snapshot.month)}>
      View saved {monthName(snapshot.month)}
    </button>}
  </div>
}

function Commands({ actions, close }) {
  const [query, setQuery] = useState('')
  const list = actions.filter(([name]) => name.toLowerCase().includes(query.trim().toLowerCase()))
  return <Dialog view="commands" title="Quick actions" close={close}>
    <input data-focus aria-label="Find an action" placeholder="Find an action" value={query} onChange={e => setQuery(e.target.value)}
      onKeyDown={e => {
        if (e.key !== 'Enter' || !list.length) return
        e.preventDefault()
        close()
        list[0][1]()
      }} />
    {!list.length && <p>No matching actions.</p>}
    {list.map(([name, run, key]) => <button className="plain command" key={name} onClick={() => { close(); run() }}>
      {name}<small>{key}</small></button>)}
  </Dialog>
}

function useIdleLock(minutes, vault, lock) {
  const expire = useEffectEvent(lock)
  useEffect(() => {
    if (!minutes) return
    let active = Date.now(), lastWrite = 0
    function check(event) {
      const now = Date.now()
      if (now - active >= minutes * 60000) return expire()
      if (!event || event.type === 'visibilitychange') return
      active = now
      if (now - lastWrite < 5000) return
      lastWrite = now
      touchSession(vault)
      locks?.postMessage({ active, profile: vault.id })
    }
    function receive({ data }) {
      if (data.profile === vault.id && data.active > active) active = data.active
    }
    const events = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'visibilitychange']
    for (const name of events) document.addEventListener(name, check, { passive: true })
    locks?.addEventListener('message', receive)
    const timer = setInterval(check, 1000)
    check({ type: 'start' })
    return () => {
      clearInterval(timer)
      locks?.removeEventListener('message', receive)
      for (const name of events) document.removeEventListener(name, check)
    }
  }, [minutes, vault])
}

function Workspace({ session, updates, reset }) {
  const { data, sync, available, refresh, refreshWritten, commit, stop, cancel } = useWorklog(session)
  const [dialog, setDialog] = useState(null)
  const cloud = useShare(data, commit, !!dialog, available)
  const [error, setError] = useState('')
  const [jump, setJump] = useState(null)
  const [search, setSearch] = useState(false)
  const [full, setFull] = useState(false)
  const [toast, setToast] = useState(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(timer)
  }, [toast])
  async function save(patch) {
    const updated = await commit(patch)
    const edited = updated.edits?.length > 0 && updated.edits[0].time !== data.edits?.[0]?.time
    setToast({ text: edited ? 'Calendar saved' : 'Changes saved', undo: edited })
  }
  async function undo(count = 1) {
    await commit(current => {
      if (current.edits?.[0]?.time !== data.edits?.[0]?.time) throw new Error('Calendar changed. Review your history again.')
      return undoCalendar(current, count)
    })
    setToast({ text: 'Calendar changes undone' })
  }
  const undoLast = () => undo().catch(e => setError(e.message))
  const history = () => setDialog({ view: 'history' })
  const simulate = () => setDialog({ view: 'simulator' })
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
  const { month, marks, name, display = {} } = data
  const snapshot = snapshotFor(data)
  const known = !!snapshot
  const entries = known ? snapshot.entries : []
  const { today, due, error: reminderError } = useInvoices(data, session.vault.number, commit, available)
  const currentMonth = today.slice(0, 7)
  const carry = carriedLeave(data, today)
  const searchYear = (term = '') => setDialog({ view: 'year', term })
  const contract = contractAt(data.contracts, month)
  const invoiced = contract.type === 'B2B' && data.issued?.[month]
  const period = month < currentMonth ? (invoiced ? 'Past month · Invoiced' : 'Past month')
    : month > currentMonth ? 'Future month' : ''
  const result = report(month, entries, marks, contract, today, previousBalance(data, month))
  const close = () => setDialog(null)
  const edit = (date, end) => setDialog({ view: 'mark', date, end })
  const write = data.writeWorklogs && available && ((date, log) => setDialog({ view: 'worklog', date, log }))
  function written(draft, id) {
    close()
    refreshWritten(draft.key)
    if (id) {
      setError('')
      setToast({ text: `${draft.key} · Worklog ${draft.log ? 'updated' : 'added'}` })
    } else {
      setError(`Jira did not confirm the change. Check ${draft.key} in Jira before trying again.`)
    }
  }
  const choose = date => commit(current => ({ selected: { ...current.selected, [date.slice(0, 7)]: date } })).catch(e => setError(e.message))
  function go(date) {
    close()
    setJump({ date })
    choose(date)
    select(date.slice(0, 7))
  }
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
  useIdleLock(data.lockMinutes, session.vault, lock)

  async function select(next, summary = false) {
    setError('')
    try {
      if (next !== month) {
        setSearch(false)
        setJump(previous => previous?.date.startsWith(next) ? previous : null)
        await commit({ month: next })
      }
      if (summary) setDialog({ view: 'summary' })
    }
    catch (e) { setError(e.message) }
  }
  function move(offset) {
    const next = shift(`${month}-01`, 0, offset).slice(0, 7)
    if (next >= '2000-01' && next <= '2099-12') select(next)
  }
  const actions = [
    ['Find worklogs and filter days', () => setSearch(true), '/'],
    ['Search worklogs across the year', () => searchYear(), 'Y'],
    ['Go to today', () => go(today), 'T'],
    ...(sync.state === 'loading' ? [['Cancel sync', cancel]] : data.token ? [['Refresh Jira', refresh, 'R']] : []),
    ['Monthly summary', () => setDialog({ view: 'summary' })],
    ['Year overview', () => setDialog({ view: 'year' })],
    ['Plan leave', () => setDialog({ view: 'planner' }), 'P'],
    [full ? 'Exit full-screen calendar' : 'Full-screen calendar', () => setFull(!full), 'F'],
    ...result.invoice != null ? [['Unpaid leave calculator', simulate]] : [],
    ['Mark days', () => edit(data.selected?.[month] || (month === currentMonth ? today : `${month}-01`))],
    ...data.undo || data.edits?.length ? [['Undo last calendar change', undoLast]] : [],
    ['Calendar history', history],
    [data.hideAmounts ? 'Show amounts' : 'Hide amounts', toggle],
    ['Settings', () => setDialog({ view: 'settings' })], ['Lock', lock]
  ]
  useEffect(() => {
    function keys(e) {
      if (document.querySelector('dialog[open]') || e.target.matches('input,textarea,select') || e.altKey || e.repeat) return
      const run = full && e.key === 'Escape' ? () => setFull(false)
        : e.metaKey || e.ctrlKey ? e.key.toLowerCase() === 'k' && (() => setDialog({ view: 'commands' }))
        : actions.find(([, , key]) => key === e.key.toUpperCase())?.[1]
      if (run) { e.preventDefault(); run() }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  })
  const record = data.closing?.[month]
  const changed = submissionChanged(data, month)
  const alerts = <>
    {carry?.soon && <button className="plain Short" onClick={() => setDialog({ view: 'planner', tab: 'Year plan', year: +today.slice(0, 4) })}>
      {carry.left} carried leave {carry.left === 1 ? 'day' : 'days'} · {carry.deadline < today ? 'deadline passed' : `use by ${carry.deadline}`}</button>}
    {changed ? <button className="plain Short" onClick={() => setDialog({ view: 'summary' })}>Changed after submission</button> : null}
    {data.token && data.expires && data.expires <= shift(today, 14) && <button className="plain Short" onClick={() => setDialog({ view: 'settings', tab: 'Jira' })}>
      Token {data.expires < today ? 'expired' : 'expires'} {data.expires}</button>}
    {data.share ?
      <button className={`plain ${cloud.conflict || cloud.error || cloud.warning ? 'Short' : ''}`} title={`Last Share sync: ${timestamp(data.share.lastSync)}`}
        onClick={() => setDialog({ view: 'settings', tab: 'Backup & sync' })}>{cloud.conflict ? 'Compare backups' : cloud.error || cloud.warning ? 'Check Share sync'
          : cloud.filling ? `Loading ${cloud.filling}` : cloud.busy ? 'Syncing Share…' : !navigator.onLine ? 'Share offline' : 'Share synced'}</button>
      : data.backupReminder && Date.now() - Math.max(data.lastBackup || 0, data.share?.lastSync || 0) >= 30 * 86400000 &&
        <button className="plain Short" onClick={() => setDialog({ view: 'settings', tab: 'Backup & sync' })}>Backup due</button>}
  </>
  return <AmountVisibility value={{ hidden: !!data.hideAmounts, toggle }}>
    <Header name={name} settings={() => setDialog({ view: 'settings' })} lock={lock} update={update} commands={() => setDialog({ view: 'commands' })} full={full} toggleFull={() => setFull(!full)} />
    <main className={`wrap${full ? ' full' : ''}${display.compact ? ' compact' : ''}${display.hideComments ? ' noComments' : ''}`} id="workspace">
      <p role="alert">{error || reminderError}</p>
      <div className="toolbar">
        <div className="row month periodNav">
          <h1 id="title"><button className="plain" title="Year overview" aria-label={`${monthName(month)} · Year overview`}
            onClick={() => setDialog({ view: 'year' })}>{monthName(month)} <Icon name="down" /></button></h1>
          <button id="prev" aria-label="Previous month" disabled={month <= '2000-01'} onClick={() => move(-1)}><Icon name="left" /></button>
          <button id="next" aria-label="Next month" disabled={month >= '2099-12'} onClick={() => move(1)}><Icon name="right" /></button>
        </div>
        <div className="row actions">
          {period && <button id="thisMonth" onClick={() => select(currentMonth)}>Current month</button>}
          {due.length > 0 && <button className="invoiceDue" onClick={() => select(due[0], true)}>
            <Icon name="alert" />Invoice due: {monthName(due[0])}{due.length > 1 && ` +${due.length - 1}`}
          </button>}
          <button aria-label="Find worklogs" title="Find worklogs (/)" aria-pressed={search} onClick={() => setSearch(!search)}><Icon name="search" /></button>
          <button id="refresh" title={sync.state === 'loading' ? 'Cancel' : 'Refresh'} disabled={!data.token} onClick={sync.state === 'loading' ? cancel : refresh}><Icon name="sync" />{sync.state === 'loading' ? 'Cancel' : <span>Refresh</span>}</button>
          {!display.hidePlanner && <button id="planLeave" title="Plan leave (P)" onClick={() => setDialog({ view: 'planner' })}>Plan leave</button>}
          <button id="mark" onClick={() => edit(data.selected?.[month] || (month === currentMonth ? today : `${month}-01`))}><Icon name="calendar" />Mark days</button>
        </div>
      </div>
      <SyncState sync={sync} snapshot={snapshot || data.snapshot} known={known} select={select} alerts={alerts} />
      <Days key={month} result={result} known={known} today={today} period={period} edit={edit} sync={sync.state} write={write} save={commit}
        data={data} jump={jump} choose={choose} search={search} searchYear={searchYear} closeSearch={() => setSearch(false)} moveMonth={move} full={full}>
        <aside className="paper">
          <div className="row headingTotals"><h2>Month totals</h2><small>{record?.closed ? 'Closed' : record?.sent ? 'Submitted' : ''}</small></div>
          <Totals result={result} contract={contract} known={known} simulate={simulate} display={display}>
            {known && !display.hideForecast && <Forecast result={result} today={today} />}
          </Totals>
          <button className="primary" id="summary" onClick={() => setDialog({ view: 'summary' })}>{record?.closed ? 'Month archive' : 'Monthly summary'} <Icon name="right" /></button>
        </aside>
      </Days>
    </main>
    {dialog?.view === 'year' && <Overview data={data} today={today} available={available} refresh={refresh} sync={sync} commit={commit} close={close} go={go} term={dialog.term} select={next => { close(); select(next) }} plan={year => setDialog({ view: 'planner', year })} />}
    {dialog?.view === 'planner' && <LeavePlanner data={data} today={today} year={dialog.year} initialTab={dialog.tab} commit={save} close={close} />}
    {dialog?.view === 'commands' && <Commands actions={actions} close={close} />}
    {dialog?.view === 'settings' && <Settings key={month} initialTab={dialog.tab} data={data} cloud={cloud} contract={contract} session={session} commit={save} stop={stop} close={close} updates={updates} updateApp={update} showNews={() => setNews(releases)} reset={reset} />}
    {dialog?.view === 'history' && <CalendarHistory edits={data.edits} undo={undo} close={close} />}
    {dialog?.view === 'simulator' && result.invoice != null && <Simulator key={month} contract={contract} result={result} close={close} />}
    {dialog?.view === 'mark' && <MarkDays data={data} date={dialog.date} end={dialog.end} today={today} commit={save} close={close} history={history} />}
    {dialog?.view === 'worklog' && <WorklogEditor key={month} data={data} date={dialog.date} log={dialog.log} available={available} close={close} done={written} />}
    {dialog?.view === 'summary' && <Summary key={month} data={data} snapshot={snapshot} go={go} commit={save} entries={entries} result={result} contract={contract} known={known} available={available} sync={sync} refresh={refresh} close={close} />}
    {news.length > 0 && <WhatsNew history={news} close={dismissNews} />}
    {toast && !dialog && <div role="status" className="toast">{toast.text}{toast.undo && <button onClick={undoLast}>Undo</button>}</div>}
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
