import { Button } from '@/components/ui/button'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty, CommandShortcut } from '@/components/ui/command'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Toast } from '@/components/ui/toast'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Bell } from 'lucide-react'
import { Inbox } from './Inbox.jsx'
import { PageMemory, PullRefresh } from './Mobile.jsx'
import { noticeList, snoozed } from './notices.js'
import { createRoot } from 'react-dom/client'
import { Gate, Settings } from './Account.jsx'
import { Days } from './Days.jsx'
import { CalendarHistory, MarkDays } from './CalendarEdits.jsx'
import { WorklogEditor } from './WorklogEditor.jsx'
import { LeavePlanner } from './LeavePlanner.jsx'
import { carriedLeave, nextLeave } from './planner.js'
import { Simulator, Summary, Totals } from './Summary.jsx'
import { Forecast, Overview } from './Overview.jsx'
import { useInvoices } from './Invoices.jsx'
import { AmountVisibility, Dialog, Icon, timestamp } from './ui.jsx'
import { localDay, monthName, shift, contractAt, report, undoCalendar, hoursCheckDue } from './month.js'
import { locks, profiles, remember, touchSession } from './vault.js'
import { previousBalance, snapshotFor, submissionChanged } from './insights.js'
import { useWorklog } from './useWorklog.js'
import { useShare } from './useShare.js'
import { deviceWarning } from './share.js'
import { useUpdates } from './useUpdates.js'
import { takeDeviceLink } from './device.js'
import { personalEvents } from './almanac.js'
import { releases, since } from './releases.js'
import './theme.css'
import './style.css'

const root = document.documentElement
const darkMode = window.matchMedia('(prefers-color-scheme: dark)')
const phone = window.matchMedia('(max-width: 730px)')
const mobilePages = ['planner', 'summary', 'settings']
function watchPhone(change) {
  phone.addEventListener('change', change)
  return () => phone.removeEventListener('change', change)
}
function applyTheme() {
  const { theme } = root.dataset
  root.classList.toggle('dark', theme === 'dark' || (theme !== 'light' && darkMode.matches))
}
darkMode.addEventListener('change', applyTheme)
applyTheme()

function WhatsNew({ history, close }) {
  return <Dialog view="news" title="What’s new in Worklog" close={close}>
    <ScrollArea className="releaseNotes" aria-label="Release notes">
      <Accordion type="single" collapsible defaultValue={history[0]?.version}>
        {history.map(({ version, changes }) => <AccordionItem key={version} value={version}>
          <AccordionTrigger>{version}</AccordionTrigger>
          <AccordionContent>
            <Accordion type="single" collapsible defaultValue={changes[0]?.[0]}>
              {changes.map(([label, text]) => <AccordionItem key={label} value={label}>
                <AccordionTrigger>{label}</AccordionTrigger>
                <AccordionContent><p>{text}</p></AccordionContent>
              </AccordionItem>)}
            </Accordion>
          </AccordionContent>
        </AccordionItem>)}
      </Accordion>
    </ScrollArea>
    <Button className="primary" onClick={close}>Got it</Button>
  </Dialog>
}

function Tool({ title, ...props }) {
  return <Tooltip>
    <TooltipTrigger asChild><Button {...props} /></TooltipTrigger>
    <TooltipContent sideOffset={6}>{title}</TooltipContent>
  </Tooltip>
}

function Header({ name, settings, lock, update, commands, full, toggleFull, privateMode, togglePrivacy, inbox, unread }) {
  const label = full ? 'Exit full-screen calendar' : 'Full-screen calendar'
  return <header>
    <div className="wrap bar">
      <div className="brand">
        <img src={__CO3_LOGO__} width="72" height="24" alt="CO3" />
        <strong>Worklog</strong>
      </div>
      <div className="spacer" />
      {update && <Button id="update" onClick={update}>Update to new version</Button>}
      {name && <>
        <span id="user">{name}</span>
        <nav>
          <Tool id="bell" title="Notifications" aria-label={`Notifications · ${unread} unread`} onClick={inbox}>
            <Bell />{unread > 0 && <b>{unread > 9 ? '9+' : unread}</b>}
          </Tool>
          <Tool id="privacy" title={privateMode ? 'Turn off Private mode to show amounts' : 'Turn on Private mode to hide amounts'}
            aria-label="Private mode" aria-pressed={privateMode} onClick={togglePrivacy}>
            <Icon name={privateMode ? 'eye-off' : 'eye'} /><span>Private mode</span>
          </Tool>
          <Tool className="fullToggle" title={`${label} (${full ? 'Esc' : 'F'})`} aria-label={label} onClick={toggleFull}>
            <Icon name={full ? 'shrink' : 'expand'} />
          </Tool>
          <Tool title="Quick actions (⌘ K / Ctrl K)" aria-label="Quick actions" onClick={commands}><Icon name="search" /></Tool>
          <Tool id="settings" title="Settings" onClick={settings}><Icon name="tune" /><span>Settings</span></Tool>
          <Tool id="lock" title="Lock" onClick={lock}><Icon name="padlock" /><span>Lock</span></Tool>
        </nav>
      </>}
    </div>
  </header>
}

function SyncState({ sync, snapshot, known, select, alerts }) {
  const notes = {
    disconnected: sync.remote ? 'Disconnected remotely. Reconnect Jira and Share in Settings.' : 'Disconnected. Add a token in Settings.',
    loading: sync.message || 'Refreshing Jira…', offline: 'Offline. Reconnect to refresh.',
    failed: `Sync failed. ${sync.message}`, ready: 'Jira synced', cancelled: sync.message
  }
  return <div id="syncState" role="status" className={sync.state === 'failed' ? 'danger' : ''}>
    {sync.state === 'loading' && <span className="spinner" />}
    {notes[sync.state]}
    {alerts}
    {known && ` · ${sync.state === 'ready' ? '' : 'Saved '}${timestamp(snapshot.time)}`} · Europe/Warsaw
    {!known && snapshot && sync.state !== 'loading' && <Button className="plain" id="saved" onClick={() => select(snapshot.month)}>
      View saved {monthName(snapshot.month)}
    </Button>}
  </div>
}

function Commands({ actions, close }) {
  return <Dialog view="commands" title="Quick actions" close={close}>
    <Command loop label="Find an action">
      <CommandInput data-focus placeholder="Find an action" />
      <CommandList>
        <CommandEmpty>No matching actions.</CommandEmpty>
        {actions.map(([name, run, key]) => <CommandItem key={name} value={name} onSelect={() => { close(); run() }}>
          {name}<CommandShortcut>{key}</CommandShortcut>
        </CommandItem>)}
      </CommandList>
    </Command>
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
  const navigation = useRef({})
  const { data, sync, available, refresh, refreshWritten, commit, stop, cancel, disconnectRemote } = useWorklog(session, reset)
  const [dialog, setOverlay] = useState(() => {
    const view = window.history.state?.worklog
    return phone.matches && mobilePages.includes(view) ? { view, page: true } : null
  })
  // Keep the same component tree while the device rotates or the window resizes.
  function setDialog(next) {
    setOverlay(next && { ...next, page: mobilePages.includes(next.view) && (phone.matches || !!dialog?.page) })
  }
  const cloud = useShare(data, commit, !!dialog, available, sync.state, disconnectRemote)
  const [todayView, setTodayView] = useState(() => phone.matches && window.history.state?.worklog === 'today')
  const [error, setError] = useState('')
  const [jump, setJump] = useState(null)
  const [search, setSearch] = useState(false)
  const [full, setFull] = useState(false)
  const [direction, setDirection] = useState('')
  const [toast, setToast] = useState(session.rememberFailed
    ? { text: 'This browser could not save your session. You’ll need your password next time.' }
    : null)
  async function save(patch, silent = false) {
    const updated = await commit(patch)
    if (silent) return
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
  const { today, due, leave, error: reminderError } = useInvoices(data, session.vault.number, commit, available)
  const currentMonth = today.slice(0, 7)
  const onToday = todayView && currentMonth === month
  const mobile = useSyncExternalStore(watchPhone, () => phone.matches)
  const page = dialog?.page ? dialog.view : null
  const showDock = mobile || !!page
  const destination = page || (onToday ? 'today' : 'calendar')
  const otherDevice = data.share && cloud.devices.find(d => deviceWarning(d, today))
  const carry = carriedLeave(data, today)
  const vacation = nextLeave(data.marks, today)
  const personal = personalEvents(data.personalDates, today)
  const lastYear = +today.slice(0, 4) - 1
  function openRecap() {
    setDialog({ view: 'year', recap: lastYear })
    commit({ recapSeen: lastYear }).catch(e => setError(e.message))
  }
  const searchYear = (term = '') => setDialog({ view: 'year', term })
  const contract = contractAt(data.contracts, month)
  const invoiced = contract.type === 'B2B' && data.issued?.[month]
  const period = month < currentMonth ? (invoiced ? 'Past month · Invoiced' : 'Past month')
    : month > currentMonth ? 'Future month' : ''
  const result = report(month, entries, marks, contract, today, previousBalance(data, month))
  const close = () => setDialog(null)
  const edit = (date, end) => setDialog({ view: 'mark', date, end })
  const confirmLeave = (date, end) => setDialog({ view: 'mark', date, end, confirm: true })
  const write = data.writeWorklogs && available && ((date, log) => setDialog({ view: 'worklog', date, log }))
  function written(draft, id) {
    close()
    refreshWritten(draft.key)
    if (id) {
      setError('')
      setToast({ text: `${draft.key} · Worklog ${draft.remove ? 'deleted' : draft.log ? 'updated' : 'added'}` })
    } else {
      setError(`Jira did not confirm the change. Check ${draft.key} in Jira before trying again.`)
    }
  }
  const choose = date => commit(current => ({ selected: { ...current.selected, [date.slice(0, 7)]: date } })).catch(e => setError(e.message))
  function go(date) {
    setTodayView(false)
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
        setTodayView(false)
        setDirection(next > month ? 'forward' : 'back')
        setSearch(false)
        setJump(previous => previous?.date.startsWith(next) ? previous : null)
        await commit({ month: next })
      }
      if (summary) setDialog({ view: 'summary' })
    }
    catch (e) { setError(e.message) }
  }
  async function showToday() {
    setFull(false)
    setSearch(false)
    await select(currentMonth)
    close()
    setTodayView(true)
  }
  function calendar() {
    close()
    setTodayView(false)
    setFull(false)
  }
  const restorePage = useEffectEvent(() => {
    const view = window.history.state?.worklog
    if (view === 'today') showToday()
    else if (mobilePages.includes(view)) setDialog({ view })
    else calendar()
  })
  useEffect(() => {
    if (!showDock) return
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    window.addEventListener('popstate', restorePage)
    return () => {
      window.history.scrollRestoration = previous
      window.removeEventListener('popstate', restorePage)
    }
  }, [showDock])
  useLayoutEffect(() => {
    if (!showDock || (dialog && !page)) return
    const stack = window.history
    if ((stack.state?.worklog ?? 'calendar') !== destination) {
      stack.pushState({ worklog: destination }, '')
    }
    const memory = navigation.current
    const key = `${destination}:${month}`
    window.scrollTo(0, memory[key] || 0)
    document.getElementById('pageTitle')?.focus({ preventScroll: true })
    const screen = document.querySelector('.mobilePage, #workspace')
    if (screen && memory.previous && memory.previous !== destination && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const order = ['calendar', 'today', 'planner', 'summary', 'settings']
      const x = order.indexOf(destination) > order.indexOf(memory.previous) ? 14 : -14
      screen.animate([{ opacity: .65, transform: `translateX(${x}px)` }, { opacity: 1, transform: 'none' }], { duration: 185, easing: 'ease-out' })
    }
    memory.previous = destination
    function saveScroll() { memory[key] = window.scrollY }
    if (page) return
    window.addEventListener('scroll', saveScroll)
    return () => window.removeEventListener('scroll', saveScroll)
  }, [showDock, destination])
  const pageBack = page && (() => window.history.back())
  useEffect(() => {
    const url = new URL(location.href)
    const view = url.searchParams.get('open')
    if (!view) return
    url.searchParams.delete('open')
    window.history.replaceState(null, '', url)
    if (view === 'today') showToday()
    if (view === 'planner' || view === 'summary') setDialog({ view })
  }, [])
  function move(offset) {
    const next = shift(`${month}-01`, 0, offset).slice(0, 7)
    if (next >= '2000-01' && next <= '2099-12') select(next)
  }
  const actions = [
    ['Notifications', () => setDialog({ view: 'inbox' })],
    ['Find worklogs and filter days', () => { setTodayView(false); setSearch(true) }, '/'],
    ['Search worklogs across the year', () => searchYear(), 'Y'],
    ['Go to today', () => go(today), 'T'],
    [onToday ? 'Show calendar' : 'Today overview', onToday ? calendar : showToday],
    ...(sync.state === 'loading' ? [['Cancel sync', cancel]] : data.token ? [['Refresh Jira', refresh, 'R']] : []),
    ['Monthly summary', () => setDialog({ view: 'summary' })],
    ['Year overview', () => setDialog({ view: 'year' })],
    [`${lastYear} in review`, openRecap],
    ['Plan leave', () => setDialog({ view: 'planner' }), 'P'],
    [full ? 'Exit full-screen calendar' : 'Full-screen calendar', () => { setTodayView(false); setFull(!full) }, 'F'],
    ...result.invoice != null ? [['Unpaid leave calculator', simulate]] : [],
    ['Mark days', () => edit(data.selected?.[month] || (month === currentMonth ? today : `${month}-01`))],
    ...data.undo || data.edits?.length ? [['Undo last calendar change', undoLast]] : [],
    ['Calendar history', history],
    [data.hideAmounts ? 'Private mode off · Show amounts' : 'Private mode on · Hide amounts', toggle],
    ['Settings', () => setDialog({ view: 'settings' })], ['Lock', lock]
  ]
  useEffect(() => {
    function keys(e) {
      if (document.querySelector('dialog[open]') || e.target.matches('input,textarea,select') || e.altKey || e.repeat) return
      if (page) {
        if (e.key === 'Escape' && !document.querySelector('[role=alertdialog],[role=listbox],[role=menu]')) pageBack()
        return
      }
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
  const pendingInvoices = due.filter(m => !snoozed(data, `invoice:${m}`, today))
  const active = [...leave, ...due.map(m => ({ id: `invoice:${m}`, title: `Invoice due · ${monthName(m)}`,
    detail: 'Confirm the invoice after issuing it.', view: 'summary', month: m }))]
  const priorShort = data.inbox?.some(n => n.id === `hours:${currentMonth}` && !n.resolved)
  const short = month === currentMonth && available ? result.deficit : priorShort || (data.hoursNotified === today && data.hoursShort)
  if (short && (priorShort || hoursCheckDue({ marks: data.marks, hoursReminders: true }, Date.now()))) {
    active.push({ id: `hours:${currentMonth}`, title: `Missing hours · ${monthName(currentMonth)}`,
      detail: 'Check the hours still to log through yesterday.', view: 'summary', month: currentMonth })
  }
  if (personal.length) active.push({ id: `personal:${today}`, title: 'Private dates', detail: `Open the calendar for ${personal.length} ${personal.length === 1 ? 'occasion' : 'occasions'} on ${today}.`, date: today })
  if (data.token && data.expires && data.expires <= shift(today, 14)) active.push({ id: `expiry:${data.expires}`, title: 'Check your Jira token',
    detail: `Expiry date: ${data.expires}`, view: 'settings', tab: 'Jira' })
  if (data.share ? cloud.error || cloud.warning || cloud.conflict : data.backupReminder && Date.now() - (data.lastBackup || 0) >= 30 * 86400000) {
    active.push({ id: 'backup', title: data.share ? 'Check Share sync' : 'Backup due', detail: 'Review Backup & sync in Settings.', view: 'settings', tab: 'Backup & sync' })
  }
  const items = noticeList(active, data.inbox, today)
  const notices = JSON.stringify(items)
  useEffect(() => {
    if (JSON.stringify(data.inbox ?? []) !== notices) commit({ inbox: items }).catch(e => setError(e.message))
  }, [notices, commit])
  function openNotice(n) {
    if (n.month) select(n.month, true)
    else if (n.view) setDialog(n)
    else go(n.date)
  }
  const alerts = <>
    {otherDevice && <Button className="plain Short" onClick={() => setDialog({ view: 'settings', tab: 'Backup & sync' })}>
      {otherDevice.name} · {deviceWarning(otherDevice, today)}</Button>}
    {currentMonth.endsWith('-01') && data.recapSeen !== lastYear && <Button className="plain recapLink" onClick={openRecap}>{lastYear} in review</Button>}
    {vacation && <Button className="plain" onClick={() => go(vacation.date)}>{vacation.text}</Button>}
    {!!personal.length && !snoozed(data, `personal:${today}`, today) && <Button className="plain" onClick={() => go(today)}>Private dates today: {personal.length}</Button>}
    {carry?.soon && <Button className="plain Short" onClick={() => setDialog({ view: 'planner', tab: 'Year plan', year: +today.slice(0, 4) })}>
      {carry.left} carried leave {carry.left === 1 ? 'day' : 'days'} · {carry.deadline < today ? 'deadline passed' : `use by ${carry.deadline}`}</Button>}
    {changed ? <Button className="plain Short" onClick={() => setDialog({ view: 'summary' })}>Changed after submission</Button> : null}
    {data.token && data.expires && data.expires <= shift(today, 14) && !snoozed(data, `expiry:${data.expires}`, today) && <Button className="plain Short" onClick={() => setDialog({ view: 'settings', tab: 'Jira' })}>
      Token {data.expires < today ? 'expired' : 'expires'} {data.expires}</Button>}
    {data.share ?
      <Button className={`plain ${cloud.conflict || cloud.error || cloud.warning ? 'Short' : ''}`} title={`Last Share sync: ${timestamp(data.share.lastSync)}`}
        onClick={() => setDialog({ view: 'settings', tab: 'Backup & sync' })}>{cloud.conflict ? 'Compare backups' : cloud.error || cloud.warning ? 'Check Share sync'
          : cloud.filling ? `Loading ${cloud.filling}` : cloud.busy ? 'Syncing Share…' : !navigator.onLine ? 'Share offline' :
            `Share · ${localDay(data.share.lastSync) === today ? new Date(data.share.lastSync).toLocaleTimeString('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' }) : timestamp(data.share.lastSync)}`}</Button>
      : data.backupReminder && !snoozed(data, 'backup', today) && Date.now() - Math.max(data.lastBackup || 0, data.share?.lastSync || 0) >= 30 * 86400000 &&
        <Button className="plain Short" onClick={() => setDialog({ view: 'settings', tab: 'Backup & sync' })}>Backup due</Button>}
  </>
  return <AmountVisibility value={!!data.hideAmounts}><PageMemory value={page ? navigation.current : null}>
    {!page && <>
    <Header name={name} privateMode={!!data.hideAmounts} togglePrivacy={toggle} settings={() => setDialog({ view: 'settings' })} lock={lock} update={update} commands={() => setDialog({ view: 'commands' })} full={full} toggleFull={() => { setTodayView(false); setFull(!full) }}
      inbox={() => setDialog({ view: 'inbox' })} unread={items.filter(n => !n.read).length} />
    <main className={`wrap${full ? ' full' : ''}${display.compact ? ' compact' : ''}${display.hideComments ? ' noComments' : ''}`} id="workspace">
      {mobile && !dialog && data.token && sync.state !== 'loading' && <PullRefresh refresh={refresh} />}
      <p role="alert">{error || reminderError}</p>
      {onToday ? <div className="row todayTools">
        <Button className="plain" onClick={calendar}><Icon name="left" />Calendar</Button>
        <Button onClick={sync.state === 'loading' ? cancel : refresh} disabled={!data.token}><Icon name="sync" />{sync.state === 'loading' ? 'Cancel' : 'Refresh'}</Button>
      </div> : <div className="toolbar">
        <div className="row month periodNav">
          <h1 id="title"><Button className="plain" title="Year overview" aria-label={`${monthName(month)} · Year overview`}
            onClick={() => setDialog({ view: 'year' })}>{monthName(month)} <Icon name="down" /></Button></h1>
          <Button id="prev" aria-label="Previous month" disabled={month <= '2000-01'} onClick={() => move(-1)}><Icon name="left" /></Button>
          <Button id="next" aria-label="Next month" disabled={month >= '2099-12'} onClick={() => move(1)}><Icon name="right" /></Button>
        </div>
        <div className="row actions">
          {period && <Tool id="thisMonth" title="Go to today (T)" onClick={() => go(today)}>Current month</Tool>}
          {pendingInvoices.length > 0 && <Button className="invoiceDue" onClick={() => select(pendingInvoices[0], true)}>
            <Icon name="alert" />Invoice due: {monthName(pendingInvoices[0])}{pendingInvoices.length > 1 && ` +${pendingInvoices.length - 1}`}
          </Button>}
          <Tool aria-label="Find worklogs" title="Find worklogs (/) · Search year (Y)" aria-pressed={search} onClick={() => setSearch(!search)}><Icon name="search" /></Tool>
          <Tool id="refresh" title={sync.state === 'loading' ? 'Cancel' : 'Refresh Jira (R)'} disabled={!data.token} onClick={sync.state === 'loading' ? cancel : refresh}><Icon name="sync" />{sync.state === 'loading' ? 'Cancel' : <span>Refresh</span>}</Tool>
          {!display.hidePlanner && <Tool id="planLeave" title="Plan leave (P)" onClick={() => setDialog({ view: 'planner' })}>Plan leave</Tool>}
          <Button id="mark" onClick={() => edit(data.selected?.[month] || (month === currentMonth ? today : `${month}-01`))}><Icon name="calendar" />Mark days</Button>
        </div>
      </div>}
      <Days key={month} todayView={onToday} available={available} direction={direction} result={result} known={known} today={today} period={period} edit={edit} confirmLeave={confirmLeave} sync={sync.state} write={write}
        syncStatus={<SyncState sync={sync} snapshot={snapshot || data.snapshot} known={known} select={select} alerts={alerts} />}
        data={data} jump={jump} choose={choose} search={search} searchYear={searchYear} closeSearch={() => setSearch(false)} moveMonth={move} full={full}>
        <aside key="totals" className="paper">
          <div className="row headingTotals"><h2>Month totals</h2><small>{record?.closed ? 'Closed' : record?.sent ? 'Submitted' : ''}</small></div>
          <Totals result={result} contract={contract} known={known} simulate={simulate} display={display}>
            {known && !display.hideForecast && <Forecast result={result} today={today} history={data.history} available={available} />}
          </Totals>
          <Button className="primary" id="summary" onClick={() => setDialog({ view: 'summary' })}>{record?.closed ? 'Month archive' : 'Monthly summary'} <Icon name="right" /></Button>
        </aside>
      </Days>
    </main>
    </>}
    {showDock && <nav className="mobileNav" aria-label="Worklog">
      <Button aria-current={destination === 'calendar' ? 'page' : undefined} onClick={calendar}><Icon name="month" />Calendar</Button>
      <Button aria-current={destination === 'today' ? 'page' : undefined} onClick={showToday}><Icon name="today" />Today</Button>
      {!display.hidePlanner && <Button aria-current={page === 'planner' ? 'page' : undefined} onClick={() => setDialog({ view: 'planner' })}><Icon name="leave" />Leave</Button>}
      <Button aria-current={page === 'summary' ? 'page' : undefined} onClick={() => setDialog({ view: 'summary' })}><Icon name="bar-chart" />Summary</Button>
      <Button aria-current={page === 'settings' ? 'page' : undefined} onClick={() => setDialog({ view: 'settings' })}><Icon name="tune" />Settings</Button>
    </nav>}
    {dialog?.view === 'year' && <Overview data={data} today={today} available={available} refresh={refresh} sync={sync} commit={commit} close={close} go={go} term={dialog.term} recap={dialog.recap} select={next => { close(); select(next) }} plan={year => setDialog({ view: 'planner', year })} />}
    {dialog?.view === 'inbox' && <Inbox items={items} today={today} commit={commit} open={openNotice} close={close} />}
    {dialog?.view === 'planner' && <LeavePlanner page={pageBack} data={data} today={today} year={dialog.year} holiday={dialog.holiday} initialTab={dialog.tab} commit={save} close={close} confirmLeave={confirmLeave} />}
    {dialog?.view === 'commands' && <Commands actions={actions} close={close} />}
    {dialog?.view === 'settings' && <Settings page={pageBack} key={month} initialTab={dialog.tab} data={data} cloud={cloud} contract={contract} session={session} commit={save} updatePasskey={passkey => commit({}, { passkey })} stop={stop} close={close} updates={updates} updateApp={update} showNews={() => setNews(releases)} reset={reset} />}
    {dialog?.view === 'history' && <CalendarHistory edits={data.edits} undo={undo} close={close} />}
    {dialog?.view === 'simulator' && result.invoice != null && <Simulator key={month} contract={contract} result={result} close={close} />}
    {dialog?.view === 'mark' && <MarkDays key={dialog.confirm ? 'confirm' : 'mark'} data={data} date={dialog.date} end={dialog.end} today={today} commit={save} close={close} history={history} confirm={dialog.confirm} confirmLeave={confirmLeave} />}
    {dialog?.view === 'worklog' && <WorklogEditor key={month} data={data} date={dialog.date} log={dialog.log} available={available} close={close} done={written} />}
    {dialog?.view === 'summary' && <Summary page={pageBack} key={month} data={data} snapshot={snapshot} go={go} commit={save} entries={entries} result={result} contract={contract} known={known} available={available} sync={sync} refresh={refresh} close={close} />}
    {news.length > 0 && <WhatsNew history={news} close={dismissNews} />}
    {toast && !dialog && <Toast key={toast.text} dismiss={() => setToast(null)} undo={toast.undo && undoLast}>{toast.text}</Toast>}
  </PageMemory></AmountVisibility>
}

function App() {
  const [link, setLink] = useState(takeDeviceLink)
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
  useEffect(() => {
    reset(link == null)
    const receive = () => {
      const code = takeDeviceLink()
      if (code != null) { setLink(code); reset() }
    }
    window.addEventListener('hashchange', receive)
    return () => window.removeEventListener('hashchange', receive)
  }, [])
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
        {records && <Gate key={link == null ? 'local' : link ? 'import' : 'recover'} records={records} link={link} receive={setLink} discard={() => setLink(null)}
          open={next => { setLink(null); setSession(next) }} reset={reset} />}
      </main>
    </>}
    {updates.status === 'unavailable' && <p id="cacheState" className="wrap" role="status">Offline startup unavailable. Check site permissions.</p>}
  </>
}

window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
createRoot(document.getElementById('root')).render(<TooltipProvider delayDuration={450}><App /></TooltipProvider>)
