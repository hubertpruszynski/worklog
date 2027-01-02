import { Button } from '@/components/ui/button'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty, CommandShortcut } from '@/components/ui/command'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Toast } from '@/components/ui/toast'
import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react'
import { LanguageProvider, keywords, useLanguage } from './i18n/LanguageProvider.jsx'
import { languages, normalize } from './i18n/languages.js'
import { Bell, Command as CommandIcon } from 'lucide-react'
import { Inbox } from './Inbox.jsx'
import { PageMemory, PullRefresh } from './Mobile.jsx'
import { noticeList, snoozed } from './notices.js'
import { createRoot } from 'react-dom/client'
import { Gate, Settings } from './Account.jsx'
import { Days } from './Days.jsx'
import { CalendarHistory, MarkDays } from './CalendarEdits.jsx'
import { WorklogEditor } from './WorklogEditor.jsx'
import { LeavePlanner } from './LeavePlanner.jsx'
import { Simulator, Summary, Totals } from './Summary.jsx'
import { Forecast, Overview } from './Overview.jsx'
import { useInvoices } from './Invoices.jsx'
import { AmountVisibility, Dialog, Icon } from './ui.jsx'
import { localDay, shift, contractAt, report, undoCalendar, hoursCheckDue } from './month.js'
import { locks, profiles, remember, touchSession } from './vault.js'
import { previousBalance, snapshotFor } from './insights.js'
import { useWorklog } from './useWorklog.js'
import { useShare } from './useShare.js'
import { useUpdates } from './useUpdates.js'
import { takeDeviceLink } from './device.js'
import { personalEvents } from './almanac.js'
import { releases, since } from './releases.js'
import { Alerts } from './Alerts.jsx'
import { useNavigation } from './useNavigation.js'
import './theme.css'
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
  const { t } = useLanguage()
  return <Dialog view="news" title={t('shell.news')} close={close}>
    <ScrollArea className="releaseNotes" aria-label={t('shell.releases')}>
      <Accordion type="single" collapsible defaultValue={history[0]?.version}>
        {history.map(({ version, changes }) => <AccordionItem key={version} value={version}>
          <AccordionTrigger>{version}</AccordionTrigger>
          <AccordionContent>
            <Accordion type="single" collapsible defaultValue={changes[0]?.[0]}>
              {changes.map(([label, text]) => <AccordionItem key={label} value={label}>
                <AccordionTrigger>{t(label)}</AccordionTrigger>
                <AccordionContent><p>{t(text)}</p></AccordionContent>
              </AccordionItem>)}
            </Accordion>
          </AccordionContent>
        </AccordionItem>)}
      </Accordion>
    </ScrollArea>
    <Button className="primary" onClick={close}>{t('shell.ok')}</Button>
  </Dialog>
}

function Tool({ title, ...props }) {
  return <Tooltip>
    <TooltipTrigger asChild><Button {...props} /></TooltipTrigger>
    <TooltipContent sideOffset={6}>{title}</TooltipContent>
  </Tooltip>
}

function Header({ name, settings, lock, update, commands, full, toggleFull, privateMode, togglePrivacy, inbox, unread }) {
  const { t } = useLanguage()
  const label = full ? t('shell.exitFull') : t('shell.full')
  return <header>
    <div className="wrap bar">
      <div className="brand">
        <img src={__CO3_LOGO__} width="72" height="24" alt="CO3" />
        <strong>Worklog</strong>
      </div>
      <div className="spacer" />
      {update && <Button id="update" onClick={update}>{t('shell.update')}</Button>}
      {name && <>
        <span id="user">{name}</span>
        <nav>
          <Tool id="bell" title={t('shell.notifications')} aria-label={t('shell.unread', { count: unread })} onClick={inbox}>
            <Bell />{unread > 0 && <b>{unread > 9 ? '9+' : unread}</b>}
          </Tool>
          <Tool id="privacy" title={privateMode ? t('shell.show') : t('shell.hide')}
            aria-label={t('shell.private')} aria-pressed={privateMode} onClick={togglePrivacy}>
            <Icon name={privateMode ? 'eye-off' : 'eye'} /><span>{t('shell.private')}</span>
          </Tool>
          <Tool className="fullToggle" title={`${label} (${full ? 'Esc' : 'F'})`} aria-label={label} onClick={toggleFull}>
            <Icon name={full ? 'shrink' : 'expand'} />
          </Tool>
          <Tool title={`${t('shell.actions')} (⌘ K / Ctrl K)`} aria-label={t('shell.actions')} onClick={commands}><CommandIcon aria-hidden="true" /></Tool>
          <Tool id="settings" title={t('shell.settings')} onClick={settings}><Icon name="tune" /><span>{t('shell.settings')}</span></Tool>
          <Tool id="lock" title={t('shell.lock')} onClick={lock}><Icon name="padlock" /><span>{t('shell.lock')}</span></Tool>
        </nav>
      </>}
    </div>
  </header>
}

function SyncState({ sync, snapshot, known, select, alerts, today }) {
  const { t, timestamp, clock, monthName, errorText } = useLanguage()
  const current = known && sync.state === 'ready' && localDay(snapshot.time) === today
  const notes = {
    disconnected: sync.remote ? t('shell.remote') : t('shell.disconnected'),
    loading: errorText(sync.message) || t('shell.loading'), offline: t('shell.offline'),
    failed: t('shell.failed', { message: errorText(sync.message) }), ready: t('shell.ready'), cancelled: errorText(sync.message)
  }
  return <div id="syncState" role="status" className={sync.state === 'failed' ? 'danger' : ''}>
    {current ? <Popover>
      <PopoverTrigger asChild><Button className="plain syncTime">
        {t('shell.syncedAt', { time: clock(snapshot.time) })}<Icon name="down" />
      </Button></PopoverTrigger>
      <PopoverContent className="paceDetails" align="start" aria-label={t('shell.ready')}>
        <b>{t('shell.ready')}</b>{timestamp(snapshot.time)} · Europe/Warsaw
      </PopoverContent>
    </Popover> : <span>
      {sync.state === 'loading' && <span className="spinner" />}
      {notes[sync.state]}
      {known && ` · ${sync.state === 'ready' ? timestamp(snapshot.time) : t('shell.saved', { time: timestamp(snapshot.time) })}`} · Europe/Warsaw
    </span>}
    {alerts}
    {!known && snapshot && sync.state !== 'loading' && <Button className="plain" id="saved" onClick={() => select(snapshot.month)}>
      {t('shell.snapshot', { month: monthName(snapshot.month) })}
    </Button>}
  </div>
}

function Commands({ actions, close }) {
  const { t } = useLanguage()
  return <Dialog view="commands" title={t('shell.actions')} close={close}>
    <Command loop label={t('shell.find')} filter={(_, query, aliases) => Number(aliases.join(' ').includes(normalize(query).trim()))}>
      <CommandInput data-focus placeholder={t('shell.find')} />
      <CommandList>
        <CommandEmpty>{t('shell.none')}</CommandEmpty>
        {actions.map(([id, run, key, params, alias]) => <CommandItem key={id} value={id}
          keywords={[keywords(id, params), alias ? keywords(alias) : '']} onSelect={() => { close(); run() }}>
          {t(id, params)}<CommandShortcut>{key}</CommandShortcut>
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
  const worklog = useWorklog(session, reset)
  return <LanguageProvider language={worklog.data.language} commit={worklog.commit}>
    <Dashboard session={session} updates={updates} reset={reset} worklog={worklog} />
    {updates.status === 'unavailable' && <CacheStatus />}
  </LanguageProvider>
}

function Dashboard({ session, updates, reset, worklog }) {
  const { t, code, changeLanguage, monthName, errorText } = useLanguage()
  const { data, sync, available, refresh, refreshWritten, commit, stop, cancel, disconnectRemote } = worklog
  const [error, setError] = useState('')
  const { month, marks, name, display = {} } = data
  const snapshot = snapshotFor(data)
  const known = !!snapshot
  const entries = known ? snapshot.entries : []
  const { today, due, leave, error: reminderError } = useInvoices(data, session.vault.number, commit, available)
  const currentMonth = today.slice(0, 7)
  const { navigation, navigate, dialog, setDialog, setTodayView, picked, expanded, setExpanded, search, setSearch,
    full, setFull, direction, onToday, mobile, page, showDock, destination, close, choose, go,
    select, showToday, calendar, pageBack, move } = useNavigation({ month, currentMonth, commit, setError })
  const cloud = useShare(data, commit, !!dialog, available, sync.state, disconnectRemote)
  const [commands, setCommands] = useState(false)
  const [toast, setToast] = useState(session.rememberFailed
    ? { text: 'shell.remember', warning: true }
    : null)
  async function save(patch, silent = false) {
    const updated = await commit(patch)
    if (silent) return
    const edit = updated.edits?.[0]
    const edited = edit && JSON.stringify(edit) !== JSON.stringify(data.edits?.[0])
    setToast({ text: edited ? 'shell.calendarSaved' : 'shell.savedChanges', undo: edited && edit })
  }
  async function undo(count = 1) {
    await commit(current => {
      if (JSON.stringify(current.edits?.[0]) !== JSON.stringify(data.edits?.[0])) throw { key: 'shell.changed' }
      return undoCalendar(current, count)
    })
    setToast({ text: 'shell.undone' })
  }
  const undoLast = () => undo().catch(e => setError(e))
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
  async function dismissNews() {
    if (data.seenRelease !== __RELEASE__) {
      await commit({ seenRelease: __RELEASE__ }).catch(e => setError(e))
    }
    setNews([])
  }
  function toggle() {
    commit({ hideAmounts: !data.hideAmounts }).catch(e => setError(e))
  }
  const personal = personalEvents(data.personalDates, today)
  const lastYear = +today.slice(0, 4) - 1
  function openRecap() {
    setDialog({ view: 'year', recap: lastYear })
    commit({ recapSeen: lastYear }).catch(e => setError(e))
  }
  const searchYear = (term = '') => setDialog({ view: 'year', term })
  const contract = contractAt(data.contracts, month)
  const invoiced = contract.type === 'B2B' && data.issued?.[month]
  const period = month < currentMonth ? (invoiced ? t('shell.invoiced') : t('shell.past'))
    : month > currentMonth ? t('shell.future') : ''
  const result = report(month, entries, marks, contract, today, previousBalance(data, month))
  const date = picked.startsWith(month) ? picked : data.selected?.[month]
  const selected = result.days.find(day => day.date === date) || (known && result.issues[0])
    || result.days.find(day => day.date === today) || result.days.find(day => day.logs.length) || result.days[0]
  const edit = (date, end) => setDialog({ view: 'mark', date, end })
  const markDays = () => edit(onToday ? today : selected.date)
  function findLogs() {
    setExpanded(false)
    setTodayView(false)
    setSearch(true)
    requestAnimationFrame(() => document.querySelector('.finder input')?.focus())
  }
  function toggleFull() {
    setExpanded(false)
    setTodayView(false)
    setFull(!full)
  }
  const confirmLeave = (date, end) => setDialog({ view: 'mark', date, end, confirm: true })
  const write = data.writeWorklogs && available && ((date, log) => setDialog({ view: 'worklog', date, log }))
  function written(draft, id) {
    close()
    refreshWritten(draft.key)
    if (id) {
      setError('')
      setToast({ text: draft.remove ? 'shell.deleted' : draft.log ? 'shell.updated' : 'shell.added', params: { issue: draft.key } })
    } else {
      setError({ key: 'shell.notConfirmed', params: { issue: draft.key } })
    }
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
    } catch { setError({ key: 'shell.lockFailed' }) }
  }
  useIdleLock(data.lockMinutes, session.vault, lock)

  const languageActions = Object.keys(languages).filter(id => id !== code).map(id => [
    'common.switchLanguage', () => changeLanguage(id), undefined, { name: languages[id].name }, 'shell.languageAliases'
  ])
  const actions = dialog || news.length ? languageActions : [
    ...languageActions,
    ['shell.notifications', () => setDialog({ view: 'inbox' })],
    ['shell.filter', findLogs, '/'],
    ['shell.searchYear', () => searchYear(), 'Y'],
    ['shell.goToday', () => go(today), 'T'],
    [onToday ? 'shell.showCalendar' : 'shell.todayView', onToday ? calendar : showToday],
    ...(sync.state === 'loading' ? [['shell.cancelSync', cancel]] : data.token ? [['shell.refreshJira', refresh, 'R', undefined, 'shell.syncAliases']] : []),
    ['shell.summary', () => setDialog({ view: 'summary' })],
    ['shell.year', () => setDialog({ view: 'year' })],
    ['shell.recap', openRecap, undefined, { year: lastYear }],
    ['shell.plan', () => setDialog({ view: 'planner' }), 'P'],
    [full ? 'shell.exitFull' : 'shell.full', toggleFull, 'F'],
    ...result.invoice != null ? [['shell.calculator', simulate]] : [],
    ['shell.mark', markDays],
    ...data.undo || data.edits?.length ? [['shell.undo', undoLast]] : [],
    ['shell.history', history],
    [data.hideAmounts ? 'shell.show' : 'shell.hide', toggle],
    ['shell.payments', () => setDialog({ view: 'settings', tab: 'Invoicing' })],
    ['shell.settings', () => setDialog({ view: 'settings' })], ['shell.lock', lock]
  ]
  useEffect(() => {
    function keys(e) {
      if (e.altKey || e.repeat || e.defaultPrevented) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommands(true)
        return
      }
      if (document.querySelector('dialog[open]') || e.target.matches('input,textarea,select')) return
      if (page) {
        if (e.key === 'Escape' && !document.querySelector('[role=alertdialog],[role=listbox],[role=menu]')) pageBack()
        return
      }
      const run = full && e.key === 'Escape' ? () => setFull(false)
        : e.metaKey || e.ctrlKey || !e.target.matches('#days button.day') ? null
        : actions.find(([, , key]) => key === e.key.toUpperCase())?.[1]
      if (run) { e.preventDefault(); run() }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  })
  const record = data.closing?.[month]
  const openArchive = previous => select(previous, true)
  const pendingInvoices = due.filter(m => !snoozed(data, `invoice:${m}`, today))
  const active = [...leave, ...due.map(month => ({ id: `invoice:${month}`, type: 'invoice',
    params: { month }, view: 'summary', month }))]
  const priorShort = data.inbox?.some(n => n.id === `hours:${currentMonth}` && !n.resolved)
  const short = month === currentMonth && available ? result.deficit : priorShort || (data.hoursNotified === today && data.hoursShort)
  if (short && (priorShort || hoursCheckDue({ marks: data.marks, hoursReminders: true }, Date.now()))) {
    active.push({ id: `hours:${currentMonth}`, type: 'hours', params: { month: currentMonth },
      view: 'summary', month: currentMonth })
  }
  if (personal.length) active.push({ id: `personal:${today}`, type: 'personal', params: { count: personal.length, date: today }, date: today })
  if (data.token && data.expires && data.expires <= shift(today, 14)) active.push({ id: `expiry:${data.expires}`, type: 'expiry',
    params: { date: data.expires }, view: 'settings', tab: 'Jira' })
  if (data.share ? cloud.error || cloud.warning || cloud.conflict : data.backupReminder && Date.now() - (data.lastBackup || 0) >= 30 * 86400000) {
    active.push({ id: 'backup', type: data.share ? 'share' : 'backup', view: 'settings', tab: 'Backup & sync' })
  }
  const items = noticeList(active, data.inbox, today)
  const notices = JSON.stringify(items)
  useEffect(() => {
    if (JSON.stringify(data.inbox ?? []) !== notices) {
      commit(current => current.inbox === data.inbox ? { inbox: items } : {}).catch(e => setError(e))
    }
  }, [notices, data.inbox, commit])
  function openNotice(n) {
    if (n.month) select(n.month, true)
    else if (n.view) setDialog(n)
    else go(n.date)
  }
  const alerts = <Alerts {...{ data, today, cloud, setDialog, openRecap, go }} />
  return <AmountVisibility value={!!data.hideAmounts}><PageMemory value={page ? navigation.current : null}>
    {!page && <>
    <Header name={name} privateMode={!!data.hideAmounts} togglePrivacy={toggle} settings={() => setDialog({ view: 'settings' })} lock={lock} update={update} commands={() => setCommands(true)} full={full} toggleFull={toggleFull}
      inbox={() => setDialog({ view: 'inbox' })} unread={items.filter(n => !n.read).length} />
    <main className={`wrap${full ? ' full' : ''}${display.compact ? ' compact' : ''}${display.hideComments ? ' noComments' : ''}`} id="workspace">
      {mobile && !dialog && data.token && sync.state !== 'loading' && <PullRefresh refresh={refresh} />}
      <p role="alert">{errorText(error) || reminderError}</p>
      {onToday ? <div className="row todayTools">
        <Button className="plain" onClick={calendar}><Icon name="left" />{t('shell.calendar')}</Button>
        <Button onClick={sync.state === 'loading' ? cancel : refresh} disabled={!data.token}><Icon name="sync" />{sync.state === 'loading' ? t('common.cancel') : t('shell.refresh')}</Button>
      </div> : <div className="toolbar">
        <div className="row month periodNav">
          <h1 id="title"><Button className="plain" title={t('shell.year')} aria-label={`${monthName(month)} · ${t('shell.year')}`}
            onClick={() => setDialog({ view: 'year' })}>{monthName(month)} <Icon name="down" /></Button></h1>
          <Button id="prev" aria-label={t('shell.previous')} disabled={month <= '2000-01'} onClick={() => move(-1)}><Icon name="left" /></Button>
          <Button id="next" aria-label={t('shell.next')} disabled={month >= '2099-12'} onClick={() => move(1)}><Icon name="right" /></Button>
        </div>
        <div className="row actions">
          {period && <Tool id="thisMonth" title={`${t('shell.goToday')} (T)`} onClick={() => go(today)}>{t('shell.current')}</Tool>}
          {pendingInvoices.length > 0 && <Button className="invoiceDue" onClick={() => select(pendingInvoices[0], true)}>
            <Icon name="alert" />{t('shell.due', { month: monthName(pendingInvoices[0]) })}{pendingInvoices.length > 1 && ` +${pendingInvoices.length - 1}`}
          </Button>}
          <Tool aria-label={t('shell.findLogs')} title={t('shell.findHint')} aria-pressed={search} onClick={() => setSearch(!search)}><Icon name="search" /></Tool>
          <Tool id="refresh" title={sync.state === 'loading' ? t('common.cancel') : `${t('shell.refreshJira')} (R)`} disabled={!data.token} onClick={sync.state === 'loading' ? cancel : refresh}><Icon name="sync" />{sync.state === 'loading' ? t('common.cancel') : <span>{t('shell.refresh')}</span>}</Tool>
          {!display.hidePlanner && <Tool id="planLeave" title={`${t('shell.plan')} (P)`} onClick={() => setDialog({ view: 'planner' })}>{t('shell.plan')}</Tool>}
          <Button id="mark" onClick={markDays}><Icon name="calendar" />{t('shell.mark')}</Button>
        </div>
      </div>}
      <Days key={month} todayView={onToday} available={available} direction={direction} result={result} known={known} today={today} period={period} edit={edit} confirmLeave={confirmLeave} sync={sync.state} write={write}
        syncStatus={<SyncState sync={sync} snapshot={snapshot || data.snapshot} known={known} select={select} alerts={alerts} today={today} />}
        data={data} selected={selected} expanded={expanded} setExpanded={setExpanded} choose={choose} search={search} searchYear={searchYear} closeSearch={() => setSearch(false)} moveMonth={move} full={full}>
        <aside key="totals" className="paper">
          <div className="row headingTotals"><h2>{t('shell.totals')}</h2><small>{record?.closed ? t('shell.closed') : record?.sent ? t('shell.submitted') : ''}</small></div>
          <Totals result={result} contract={contract} known={known} simulate={simulate} display={display} openArchive={openArchive}>
            {known && !record?.closed && !display.hideForecast && <Forecast result={result} today={today} history={data.history} available={available} />}
          </Totals>
          <Button className="primary" id="summary" onClick={() => setDialog({ view: 'summary' })}>{record?.closed ? t('shell.archive') : t('shell.summary')} <Icon name="right" /></Button>
        </aside>
      </Days>
    </main>
    </>}
    {showDock && <nav className="mobileNav" aria-label="Worklog">
      <Button aria-current={destination === 'calendar' ? 'page' : undefined} onClick={() => navigate(calendar)}><Icon name="month" />{t('shell.calendar')}</Button>
      <Button aria-current={destination === 'today' ? 'page' : undefined} onClick={() => navigate(showToday)}><Icon name="today" />{t('shell.today')}</Button>
      {!display.hidePlanner && <Button aria-current={page === 'planner' ? 'page' : undefined} onClick={() => navigate(() => setDialog({ view: 'planner' }))}><Icon name="leave" />{t('shell.leave')}</Button>}
      <Button aria-current={page === 'summary' ? 'page' : undefined} onClick={() => navigate(() => setDialog({ view: 'summary' }))}><Icon name="bar-chart" />{t('shell.balance')}</Button>
      <Button aria-current={page === 'settings' ? 'page' : undefined} onClick={() => setDialog({ view: 'settings' })}><Icon name="tune" />{t('shell.settings')}</Button>
    </nav>}
    {dialog?.view === 'year' && <Overview data={data} today={today} available={available} refresh={refresh} sync={sync} commit={commit} close={close} go={go} term={dialog.term} recap={dialog.recap} select={next => { close(); select(next) }} plan={year => setDialog({ view: 'planner', year })} />}
    {dialog?.view === 'inbox' && <Inbox items={items} today={today} commit={commit} open={openNotice} close={close} />}
    {dialog?.view === 'planner' && <LeavePlanner page={pageBack} data={data} today={today} year={dialog.year} holiday={dialog.holiday} initialTab={dialog.tab} commit={save} close={close} confirmLeave={confirmLeave} />}
    {dialog?.view === 'settings' && <Settings page={pageBack} initialTab={dialog.tab} data={data} cloud={cloud} contract={contract} session={session} commit={save} updatePasskey={passkey => commit({}, { passkey })} stop={stop} close={close} updates={updates} updateApp={update} showNews={() => setNews(releases)} reset={reset} />}
    {dialog?.view === 'history' && <CalendarHistory edits={data.edits} undo={undo} close={close} />}
    {dialog?.view === 'simulator' && result.invoice != null && <Simulator key={month} contract={contract} result={result} close={close} />}
    {dialog?.view === 'mark' && <MarkDays key={dialog.confirm ? 'confirm' : 'mark'} data={data} date={dialog.date} end={dialog.end} today={today} commit={save} close={close} history={history} confirm={dialog.confirm} confirmLeave={confirmLeave} />}
    {dialog?.view === 'worklog' && <WorklogEditor key={month} data={data} date={dialog.date} log={dialog.log} available={available} close={close} done={written} />}
    {dialog?.view === 'summary' && <Summary page={pageBack} key={month} data={data} snapshot={snapshot} go={go} openArchive={openArchive} commit={save} entries={entries} result={result} contract={contract} known={known} available={available} sync={sync} refresh={refresh} close={close} />}
    {news.length > 0 && <WhatsNew history={news} close={dismissNews} />}
    {commands && <Commands actions={actions} close={() => setCommands(false)} />}
    {toast && !dialog && (!toast.undo || toast.undo === data.edits?.[0]) && <Toast key={toast.undo?.time ?? toast.text} dismiss={() => setToast(null)} undo={toast.undo && undoLast}>
      <Icon name={toast.warning ? 'alert' : 'check'} />{t(toast.text, toast.params)}
    </Toast>}
  </PageMemory></AmountVisibility>
}

function CacheStatus() {
  const { t } = useLanguage()
  return <p id="cacheState" className="wrap" role="status">{t('shell.cache')}</p>
}

function Fatal({ error }) {
  const { errorText } = useLanguage()
  return <p id="fatal" role="alert">{errorText(error)}</p>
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
    }).catch(e => setError(e))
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
    {session ? <Workspace session={session} updates={updates} reset={reset} /> : (records || error) && <LanguageProvider>
      <Header update={updates.worker && (() => updates.worker.postMessage('activate'))} />
      <main className="wrap">
        <Fatal error={error} />
        {records && <Gate key={link == null ? 'local' : link ? 'import' : 'recover'} records={records} link={link} receive={setLink} discard={() => setLink(null)}
          open={next => { setLink(null); setSession(next) }} reset={reset} />}
      </main>
      {updates.status === 'unavailable' && <CacheStatus />}
    </LanguageProvider>}
  </>
}

window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
createRoot(document.getElementById('root')).render(<TooltipProvider delayDuration={450}><App /></TooltipProvider>)
