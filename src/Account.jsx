import { Button } from '@/components/ui/button'
import { PageMemory, usePageTab } from './Mobile.jsx'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { useContext, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { localDay } from './month.js'
import { jira, identity } from './jira.js'
import { preferencePatch } from './preferences.js'
import { createVault, unlock, save, change, remember, locks, changePassword, enrollPasskey, unlockPasskey } from './vault.js'
import { keywords, LanguageSwitch, useLanguage } from './i18n/LanguageProvider.jsx'
import { normalize } from './i18n/languages.js'
import { checkRepeat, Confirm, Form, Dialog, Icon, Panel, Tabs } from './ui.jsx'
import { Sidebar } from '@/components/ui/sidebar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ChevronDown } from 'lucide-react'
import { ShareBackup } from './ShareBackup.jsx'
import { ReminderSettings } from './Invoices.jsx'
import { Holidays } from './Holidays.jsx'
import { CitySearch, PersonalDates } from './DayCard.jsx'
import { importDevice } from './device.js'
import { RecoverDevice } from './RecoverDevice.jsx'
import { DeviceSetup, Backup } from './BackupSettings.jsx'
import { Contract, Credentials, Preferences, parseContract, tokens } from './Preferences.jsx'

function DeleteProfile({ record, reset, setError }) {
  const { t } = useLanguage()
  async function forget() {
    try {
      await change(record)
      locks?.postMessage(record.id)
      reset()
    } catch (e) { setError(e) }
  }
  return <Confirm action={t('settings.deleteProfile')} onConfirm={forget}
    message={t('settings.deleteConfirm', { number: record.number })}>
    <Button type="button" className="plain danger" id="delete">{t('settings.deleteProfile')}</Button>
  </Confirm>
}

function KeepSignedIn() {
  const { t } = useLanguage()
  return <div>
    <label className="issued"><Checkbox name="trusted" aria-describedby="trust" />{t('settings.keepSignedIn')}</label>
    <small id="trust">{t('settings.trustHint')}</small>
  </div>
}

async function checkCredentials(address, token, signal, original) {
  try {
    return await identity(jira({ address, token }, signal), original?.accountId)
  } catch (error) {
    if (['errors.jira401', 'errors.jira403', 'errors.token'].includes(error.key)) {
      error.field = token === original?.token ? 'address' : 'token'
      error.clearOn = ['address', 'token']
    }
    throw error
  }
}

export function Gate({ records, open, reset, link, receive, discard }) {
  const { t, errorText, timestamp, newProfileLanguage } = useLanguage()
  const [setup, setSetup] = useState(!records.length && !link)
  const [index, setIndex] = useState(link ? -1 : 0)
  const [error, setError] = useState('')
  const [verifying, setVerifying] = useState(false)
  const gate = useRef(null)
  useLayoutEffect(() => {
    gate.current = new AbortController()
    return () => gate.current.abort()
  }, [])
  async function verify() {
    setVerifying(true)
    setError('')
    try { await enter(await unlockPasskey(records[index]), false) }
    catch { setError({ key: 'settings.verifyFailed' }) }
    finally { setVerifying(false) }
  }
  async function enter(session, trusted) {
    if (gate.current.signal.aborted) return
    if (trusted) {
      try { await remember(session.vault) }
      catch {
        if (!gate.current.signal.aborted) open({ ...session, trusted: false, rememberFailed: true })
        return
      }
    }
    if (!gate.current.signal.aborted) open({ ...session, trusted: !!trusted })
  }
  async function connect(fields) {
    const { address, password, repeat } = fields
    const token = fields.token.trim()
    if (!token) throw Object.assign(new Error(), { key: 'settings.tokenRequired', params: {}, field: 'token' })
    const contract = parseContract(fields)
    checkRepeat(password, repeat, 'settings.mismatch')
    const { signal } = gate.current
    const me = await checkCredentials(address, token, signal)
    signal.throwIfAborted()
    const vault = await createVault(me.accountId, password, 1 + Math.max(0, ...records.map(r => r.number)))
    signal.throwIfAborted()
    const month = localDay().slice(0, 7)
    const data = {
      accountId: me.accountId, address, token, name: me.displayName, month, invoiceStart: month, language: newProfileLanguage,
      contracts: { initial: contract }, marks: {}, extra: [], snapshot: null, seenRelease: __RELEASE__, expires: fields.expires
    }
    await save(vault, data)
    await enter({ vault, data }, fields.trusted)
  }
  async function login({ password, trusted }) {
    const session = index === -1 ? await importDevice(link, password, records) : await unlock(records[index], password)
    if (!session.data.invoiceStart) {
      session.data.invoiceStart = localDay().slice(0, 7)
      await save(session.vault, session.data)
    }
    await enter(session, trusted)
  }
  if (link === '') return <RecoverDevice receive={receive} cancel={discard} />
  return <section id="gate">
    <div className="intro">
      <LanguageSwitch />
      <h1>{setup ? t('settings.connect') : t('settings.unlock')}</h1>
      <p>{t('settings.intro')}</p>
      {!link && <Button id="recoverDevice" onClick={() => receive('')}>{t('settings.setupLink')}</Button>}
      {setup && <div id="guide">
        <h2>{t('settings.scopedToken')}</h2>
        <p>{t('settings.tokenGuide')}</p>
        <p><code>read:jira-user</code> <code>read:jira-work</code></p>
        <p>{t('settings.writeGuide', { scope: 'write:jira-work' })}</p>
        <a target="_blank" rel="noopener" href={tokens}>{t('settings.openTokens')} <Icon name="external" /></a>
      </div>}
    </div>
    <div className="paper">
      {setup ? <Form key="setup" id="setup" lockFields submit={connect} action={t('settings.connect')}
        secondary={records.length > 0 && <Button type="button" className="plain" onClick={() => setSetup(false)}>{t('settings.backToUnlock')}</Button>}>
        <Credentials />
        <Contract />
        <label>{t('settings.newPassword')}<Input type="password" name="password" required minLength="10" autoComplete="new-password" placeholder={t('settings.passwordLength')} /></label>
        <label>{t('settings.repeat')}<Input type="password" name="repeat" required autoComplete="new-password" /></label>
        <small>{t('settings.passwordHint')}</small>
        <KeepSignedIn />
      </Form> : <Form key="unlock" id="unlock" lockFields submit={login} action={t('settings.unlock')} secondary={<>
        {link ? <Button type="button" onClick={() => { discard(); setIndex(0); setSetup(!records.length) }}>{t('settings.cancelSetup')}</Button> :
          <Button type="button" onClick={() => setSetup(true)}>{t('settings.anotherAccount')}</Button>}
        {index >= 0 && <DeleteProfile record={records[index]} reset={reset} setError={setError} />}
      </>}>
        <label>{t('settings.localProfile')}
          <NativeSelect value={index} disabled={verifying} onChange={event => setIndex(Number(event.target.value))}>
            {link && <option value="-1">{t('settings.linkProfile')}</option>}
            {records.map((record, i) => <option key={record.id} value={i}>{t('settings.profile', { number: record.number, detail: timestamp(record.updated) })}</option>)}
          </NativeSelect>
        </label>
        {index === -1 && <small>{t('settings.deviceHint')}</small>}
        {records[index]?.passkey && <Button type="button" disabled={verifying} onClick={verify}>
          {verifying ? t('settings.verifying') : t('settings.unlockPasskey')}
        </Button>}
        <label>{t('settings.password')}<Input type="password" required name="password" autoComplete="current-password" autoFocus /></label>
        <KeepSignedIn />
      </Form>}
      {error && <p role="alert">{errorText(error)}</p>}
    </div>
  </section>
}

function AppUpdates({ updates, updateApp, trusted, dirty, showNews }) {
  const { t } = useLanguage()
  if (!import.meta.env.PROD) return null
  const { status, check } = updates
  const messages = {
    checking: t('settings.checking'), current: t('settings.current'),
    ready: dirty ? t('settings.saveBeforeUpdate') : trusted ? t('settings.staySignedIn') : t('settings.passwordAfterUpdate'),
    offline: t('settings.offline'), failed: t('settings.checkFailed'), unavailable: t('settings.unavailable')
  }
  return <section className="settingsUpdates" aria-label={t('settings.updates')}>
    <div><span title={t('settings.build', { build: __BUILD__ })}>{__RELEASE__}</span>
      <Button className="plain newsLink" type="button" onClick={showNews}>{t('settings.news')}</Button></div>
    <Button id="checkUpdates" type="button" className={updateApp ? 'primary' : ''} disabled={['checking', 'idle', 'unavailable'].includes(status) || (!!updateApp && dirty)}
      onClick={updateApp || check}>{status === 'checking' && <span className="spinner" />}
      {updateApp ? t('settings.update') : t('settings.check')}</Button>
    <small role="status">{messages[status]}</small>
  </section>
}

const sections = ['Profile', 'Jira', 'Invoicing', 'Calendar', 'Day card', 'Reminders', 'Backup & sync', 'Help']
const settingsIndex = [
  ['Profile', 'common.language', '#language', 'polski english angielski polish'],
  ['Profile', 'settings.security', '#security', 'change password zmiana hasła zmień hasło idle lock inactivity passkey touch id face id biometrics blokada bezczynność klucz dostępu biometria'],
  ['Profile', 'settings.name', '[name=name]', 'nazwisko podpis'],
  ['Invoicing', 'settings.rates', '[name=type]', 'b2b uop salary rate pln private mode payments płatności stawka wynagrodzenie tryb prywatny'],
  ['Invoicing', 'settings.invoiceUrl', '[name=invoiceUrl]', 'invoice ifirma shortcut faktura skrót'],
  ['Profile', 'settings.leaveLimit', '[name=allowance]', 'days vacation holiday dni wolne'],
  ['Profile', 'settings.leaveDeadline', '[name=carried]', 'carryover days vacation holiday expiry przeniesione dni'],
  ['Jira', 'settings.credentials', '[name=address]', 'atlassian credentials disconnect rozłącz logowanie email'],
  ['Jira', 'settings.keys', '[name=keys]', 'worklogs wpisy czasu pracy'],
  ['Jira', 'settings.write', '[data-field=writeWorklogs]', 'write permissions log time remove uprawnienia zarejestruj czas'],
  ['Backup & sync', 'settings.share', '.shareBackup', 'cloud project chmura projekt'],
  ['Backup & sync', 'settings.file', '.shareBackup + details + details', 'restore export import password przywróć eksport hasło'],
  ['Reminders', 'settings.reminders', 'small[role=status], .preference', 'notifications alerts saturday holidays planned leave powiadomienia alerty sobota święta planowany urlop'],
  ['Profile', 'settings.theme', '#theme', 'dark light system ciemny jasny wygląd'],
  ['Calendar', 'settings.panel', '#appearance', 'compact comfortable forecast weekly invoice leave comments hide planner density sidebar order sections zwarty wygodny prognoza tygodniowy faktura urlop komentarze ukryj planer gęstość kolejność sekcje'],
  ['Day card', 'settings.weather', '.citySettings', 'city location Poland sunset sunrise miasto lokalizacja Polska wschód zachód'],
  ['Day card', 'settings.personal', '.personal', 'birthdays anniversaries annual urodziny rocznice'],
  ['Day card', 'settings.dayCard', '#showDayCard', 'name days calendar hide famous birthdays moon daylight sunrise sunset history imieniny kalendarz ukryj urodziny księżyc słońce historia'],
  ['Backup & sync', 'settings.device', '#deviceSetup', 'phone encrypted link transfer telefon szyfrowany qr'],
  ['Day card', 'settings.funDays', '#showFunDays', 'unusual funny celebrations zabawne okazje'],
  ['Calendar', 'settings.breaks', '#region', 'winter region province leave summer calendar public OpenHolidays MEN województwo wakacje szkolne ustawowe'],
  ['Settings', 'settings.updateSearch', '#checkUpdates', 'version wersja'],
  ['Profile', 'settings.deleteProfile', '#delete'],
  ['Help', 'settings.shortcuts', 'h2', 'keys navigation klawisze nawigacja'],
  ['Help', 'settings.sources', '#sources', 'credits licenses licencje Wikipedia Open-Meteo CAMS GeoNames SunCalc OpenHolidays MEN']
].map(([name, key, selector, synonyms = '']) => {
  const section = name === 'Settings' ? 'settings.title' : `common.tab${name.replace(/\W/g, '')}`
  return { name, key, selector, section, search: `${keywords('settings.title')} ${keywords(section)} ${keywords(key)} ${normalize(synonyms)}` }
})

function Display({ data, tab, save, onError, onDateDraft }) {
  const { t } = useLanguage()
  const display = data.display ?? {}
  const panels = { t: t('settings.totals'), c: t('common.tabDaycard'), d: t('settings.details') }
  const orderLabel = order => order ? [...order].map(k => panels[k]).join(' → ') : t('settings.automatic')
  function set(key, value) {
    save(current => ({ display: { ...current.display, [key]: value } })).catch(onError)
  }
  function options(labels, disabled = false) {
    return <div className="displayOptions">
      {Object.entries(labels).map(([key, text]) =>
        <label key={key} className="issued"><Checkbox id={key.replace('hide', 'show')} checked={!display[key]}
          disabled={disabled} onCheckedChange={checked => set(key, !checked)} />{text}</label>)}
    </div>
  }
  return <>
    <Panel name="Calendar" active={tab}>
      <small>{t('settings.displaySaved')}</small>
      <label className="theme" id="appearance">{t('settings.density')}
        <NativeSelect value={display.compact ? 'compact' : 'comfortable'} onChange={e => set('compact', e.target.value === 'compact')}>
          <option value="comfortable">{t('settings.comfortable')}</option><option value="compact">{t('settings.compact')}</option>
        </NativeSelect>
      </label>
      <h3>{t('settings.panel')}</h3>
      <label>{t('settings.order')}
        <NativeSelect id="panelOrder" value={display.order ?? ''} displayValue={orderLabel(display.order)} onChange={e => set('order', e.target.value)}>
          <option value="">{t('settings.automatic')}</option>
          {['tcd','tdc','ctd','cdt','dtc','dct'].map(order => <option key={order} value={order}>
            {orderLabel(order)}
          </option>)}
        </NativeSelect>
      </label>
      {options({ hideWeekly: t('settings.weekly'), hidePlanner: t('settings.planner'), hideComments: t('settings.comments'),
        hideForecast: t('settings.forecast'), hideLeave: t('settings.leave'), hideInvoice: t('settings.invoice') })}
      <Holidays data={data} commit={save} onError={onError} />
    </Panel>
    <Panel name="Day card" active={tab}>
      <small>{t('settings.displaySaved')}</small>
      <label className="issued"><Checkbox id="showDayCard" checked={!display.hideDayCard}
        onCheckedChange={checked => set('hideDayCard', !checked)} />{t('settings.dayCard')}</label>
      {options({ hideNames: t('settings.names'), hideFunDays: t('settings.funDays'), hideWeather: t('settings.weather'), hideSky: t('settings.sky'),
        hideBirthdays: t('settings.birthdays'), hideHistory: t('settings.history') }, !!display.hideDayCard)}
      <div className="citySettings">
        <h3>{t('settings.weather')}</h3>
        <CitySearch city={data.city} save={save} />
      </div>
      <PersonalDates dates={data.personalDates} date={data.selected?.[data.month] || localDay()} save={save} onDraft={onDateDraft} />
    </Panel>
  </>
}

function Biometrics({ vault, update }) {
  const { t } = useLanguage()
  const enabled = !!vault.passkey
  const [supported, setSupported] = useState(null)
  useLayoutEffect(() => {
    async function check() {
      try {
        const api = window.PublicKeyCredential
        const caps = await api?.getClientCapabilities?.()
        setSupported(!!await api?.isUserVerifyingPlatformAuthenticatorAvailable?.() && caps?.['extension:prf'] !== false)
      } catch { setSupported(false) }
    }
    check()
  }, [])
  async function change({ password }) {
    try {
      await update(enabled ? null : await enrollPasskey(vault, password))
    } catch (e) {
      if (e.name === 'NotAllowedError') throw Object.assign(new Error(), { key: 'settings.verificationCancelled', params: {} })
      throw e
    }
  }
  return <section className="biometric">
    <b>{t('settings.biometrics')}</b>
    <small>{enabled ? t('settings.enabled') : supported === false ? t('settings.unsupported') : t('settings.passkeyHint')}</small>
    {(enabled || supported) && <Form key={String(enabled)} id="passkey" submit={change} action={enabled ? t('settings.disable') : t('settings.enable')}>
      {!enabled && <label>{t('settings.password')}<Input name="password" type="password" autoComplete="current-password" required /></label>}
    </Form>}
  </section>
}

export function Settings({ data, cloud, contract, session, commit, updatePasskey, stop, close, updates, updateApp, showNews, reset, initialTab, page }) {
  const { t, errorText, tabLabel, monthName } = useLanguage()
  const theme = t(`settings.${data.theme || 'system'}`)
  const { vault, trusted } = session
  const [error, setError] = useState('')
  const memory = useContext(PageMemory)
  const actionsRef = useRef(null)
  const [draft, setDraft] = useState(null)
  const dirty = !!draft
  const [dateDraft, setDateDraft] = useState(false)
  const [shareDraft, setShareDraft] = useState(false)
  const hasOtherDraft = dateDraft || shareDraft
  const guard = dirty || hasOtherDraft
  const month = draft?.month ?? data.month
  const pending = useRef(null)
  const [revision, setRevision] = useState(0)
  const [leave, setLeave] = useState(null)
  const [tab, setTab] = usePageTab('settings', data.token ? 'Profile' : 'Jira', initialTab)
  async function savePreferences(original, values) {
    const request = { controller: new AbortController(), committing: false }
    const { signal } = request.controller
    pending.current = request
    try {
      const { token, address } = values
      if (token && (token !== original.token || address !== original.address)) {
        try { await checkCredentials(address, token, signal, { accountId: data.accountId, token: original.token }) }
        catch (error) {
          if (signal.aborted) return
          setQuery('')
          setTab('Jira')
          throw error
        }
      }
      if (signal.aborted) return
      request.committing = true
      await commit(current => preferencePatch(current, original.month, original, values))
      if (!signal.aborted) {
        if (hasOtherDraft) discard()
        else close()
      }
    } finally {
      pending.current = null
    }
  }
  function confirmLeave(action) {
    if (pending.current?.committing) return
    pending.current?.controller.abort()
    setLeave(() => action)
  }
  function discard() {
    setDraft(null)
    setRevision(n => n + 1)
  }
  useLayoutEffect(() => () => pending.current?.controller.abort(), [])
  useLayoutEffect(() => {
    if (!guard) return
    function warn(event) { event.preventDefault(); event.returnValue = true }
    if (memory) memory.confirmLeave = confirmLeave
    window.addEventListener('beforeunload', warn)
    return () => {
      if (memory) delete memory.confirmLeave
      window.removeEventListener('beforeunload', warn)
    }
  }, [guard, memory])
  const body = useRef(null)
  useLayoutEffect(() => { if (!page) body.current.scrollTop = 0 }, [tab, page])
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      const field = document.activeElement
      if (body.current?.contains(field)) field.scrollIntoView({ block: 'nearest' })
    })
    observer.observe(body.current.parentElement)
    return () => observer.disconnect()
  }, [])
  const [query, setQuery] = useState('')
  const words = normalize(query).trim().split(/\s+/)
  const matches = settingsIndex.filter(item => !(dirty && (item.name === 'Backup & sync' || item.name === 'Settings')) &&
    words.every(word => item.search.includes(word)))
  function reveal({ name, selector }) {
    flushSync(() => { if (name !== 'Settings') setTab(name); setQuery('') })
    const panel = document.getElementById(`panel-${name.replaceAll(' ', '-')}`)
    const target = panel
      ? panel.querySelector(selector) ?? body.current.querySelector(selector) ?? panel
      : document.querySelector(selector)
    if (!target) return
    const details = target.closest('details')
    if (details) details.open = true
    const controls = 'summary, button:enabled, input:enabled:not([type=hidden]), select:enabled, h2[tabindex], small[tabindex]'
    const control = target.matches(controls) ? target : target.querySelector(controls) ??
      (target.disabled ? target.closest('section')?.querySelector(controls) : null) ?? target
    control.focus({ preventScroll: true })
    control.scrollIntoView({ block: 'center' })
  }
  async function password({ current, password, repeat }) {
    checkRepeat(password, repeat, 'settings.mismatch')
    await stop()
    await changePassword(vault, current, password)
    reset()
  }
  return <Dialog view="settings" page={page} title={t('settings.title')} close={guard ? () => confirmLeave(close) : close} tabs={[tab, setTab]} tools={
    <Input className="settingsSearch" aria-label={t('settings.search')} type="search" placeholder={t('common.search')} value={query}
      onChange={e => setQuery(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter' && matches.length) { e.preventDefault(); reveal(matches[0]) }
        if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') }
      }} />
  }>
    {query.trim() && <div className="settingResults">
      {!matches.length && <small>{t('settings.noMatches')}</small>}
      {matches.map(item => <Button key={item.key} className="command plain" onClick={() => reveal(item)}>{t(item.key)}<small>{t(item.section)}</small></Button>)}
    </div>}
    <div className="settingsLayout" hidden={!!query.trim()}>
    <Sidebar label={t('settings.title')} names={sections} active={tab} select={setTab}>
      <Tabs label={t('settings.title')} names={sections} />
    </Sidebar>
    <div className="settingsBody" ref={body}>
    <h2>{tabLabel(tab)}</h2>
    <Preferences key={`${month}:${revision}`} {...{ data, tab, dirty, commit, close, stop, setError, actionsRef, savePreferences, setDraft }}
      setTab={name => { setQuery(''); setTab(name) }}>
      {dirty && <>
        {month !== data.month
          ? <small role="alert">{t('settings.monthChanged', { month: monthName(month) })}</small>
          : <small role="status">{t('settings.unsaved', { sections: draft.sections.map(tabLabel).join(', ') })}</small>}
        <Button type="button" className="plain" onClick={discard}>{t('settings.discardDraft')}</Button>
      </>}
    </Preferences>
    <Display data={data} tab={tab} save={commit} onError={setError} onDateDraft={setDateDraft} />
    <Panel name="Reminders" active={tab}>
      <ReminderSettings data={data} contract={contract} commit={commit} />
      <label className="issued"><Checkbox checked={!!data.backupReminder}
         onCheckedChange={checked => commit({ backupReminder: checked }).catch(setError)} />{t('settings.backupReminder')}</label>
      <small>{t('settings.reminderHint')}</small>
    </Panel>
    <Panel name="Backup & sync" active={tab}>
      <ShareBackup data={data} cloud={cloud} onDraft={setShareDraft} hidden={dirty} />
      {dirty ? <small>{t('settings.saveFirst')}</small> : <>
        <DeviceSetup data={data} vault={session.vault} cloud={cloud} />
        <Backup data={data} commit={commit} close={close} />
        <small>{t('settings.backupHint')}</small>
      </>}
    </Panel>
    <section hidden={tab !== 'Profile'} className="profileOptions" aria-label={t('settings.preferences')}>
      <small>{t('settings.profileSaved')}</small>
      <div className="theme row"><b>{t('settings.theme')}</b>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button id="theme" aria-label={t('settings.activeTheme', { theme })}>{theme}<ChevronDown /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup value={data.theme || 'system'} onValueChange={theme => commit({ theme }).catch(setError)}>
              {['system', 'light', 'dark'].map(name => <DropdownMenuRadioItem value={name} key={name}>{t(`settings.${name}`)}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <details id="security">
        <summary>{t('settings.security')} <Icon name="right" /></summary>
        <label className="theme">{t('settings.lock')}
          <NativeSelect value={data.lockMinutes || 0} onChange={e => commit({ lockMinutes: Number(e.target.value) }).catch(setError)}>
            <option value="0">{t('settings.off')}</option>
            {[5, 15, 30, 60].map(n => <option key={n} value={n}>{t('settings.minutes', { count: n })}</option>)}
          </NativeSelect>
        </label>
        <small>{t('settings.lockHint')}</small>
        <Biometrics vault={vault} update={updatePasskey} />
        {dirty ? <small>{t('settings.saveFirst')}</small> : <Form id="passwordChange" submit={password} action={t('settings.changePassword')}>
          <label>{t('settings.currentPassword')}<Input name="current" type="password" required autoComplete="current-password" /></label>
          <label>{t('settings.newPassword')}<Input name="password" type="password" required minLength="10" autoComplete="new-password" /></label>
          <label>{t('settings.repeat')}<Input name="repeat" type="password" required autoComplete="new-password" /></label>
        </Form>}
        <div className="preference">
          <small>{t('settings.profile', { number: vault.number, detail: trusted ? t('settings.trusted') : t('settings.thisTab') })}</small>
          <DeleteProfile record={vault} reset={reset} setError={setError} />
        </div>
      </details>
    </section>
    <Panel name="Help" active={tab}>
      <h2 tabIndex={-1}>{t('settings.shortcuts')}</h2>
      <small>{t('settings.shortcutsHint')}</small>
      <dl className="shortcuts">
        <div><dt>{t('settings.quickActions')}</dt><dd><kbd>⌘ K</kbd> / <kbd>Ctrl K</kbd></dd></div>
        <div><dt>{t('settings.find')}</dt><dd><kbd>/</kbd></dd></div>
        <div><dt>{t('settings.yearSearch')}</dt><dd><kbd>Y</kbd></dd></div>
        <div><dt>{t('settings.today')}</dt><dd><kbd>T</kbd></dd></div>
        <div><dt>{t('settings.fullscreen')}</dt><dd><kbd>F</kbd></dd></div>
        <div><dt>{t('settings.planLeave')}</dt><dd><kbd>P</kbd></dd></div>
        <div><dt>{t('settings.touchMonth')}</dt><dd>{t('settings.swipe')}</dd></div>
        <div><dt>{t('settings.refresh')}</dt><dd><kbd>R</kbd></dd></div>
        <div><dt>{t('settings.moveDay')}</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div>
        <div><dt>{t('settings.moveWeek')}</dt><dd><kbd>↑</kbd> <kbd>↓</kbd></dd></div>
        <div><dt>{t('settings.range')}</dt><dd><kbd>Shift</kbd> + {t('settings.click')}</dd></div>
      </dl>
      <h3>{t('settings.dialogs')}</h3>
      <dl className="shortcuts">
        <div><dt>{t('settings.firstMatch')}</dt><dd><kbd>Enter</kbd></dd></div>
        <div><dt>{t('settings.expanded')}</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div>
        <div><dt>{t('settings.tabs')}</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div>
        <div><dt>{t('settings.sidebar')}</dt><dd><kbd>↑</kbd> <kbd>↓</kbd></dd></div>
        <div><dt>{t('settings.firstLast')}</dt><dd><kbd>Home</kbd> <kbd>End</kbd></dd></div>
        <div><dt>{t('settings.closeDialog')}</dt><dd><kbd>Esc</kbd></dd></div>
      </dl>
      <details id="sources">
        <summary>{t('settings.sources')} <Icon name="right" /></summary>
        <small>{t('settings.weather')}: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>, <a href="https://atmosphere.copernicus.eu/" target="_blank" rel="noreferrer">CAMS ENSEMBLE</a>. {t('settings.cities')}: <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>. {t('settings.sky')}: <a href="https://github.com/mourner/suncalc" target="_blank" rel="noreferrer">SunCalc</a>.</small>
        <small>{t('settings.names')}: <a href="https://github.com/peterknezek/name-day-calendar" target="_blank" rel="noreferrer">Name Day Calendar</a>. {t('settings.funDays')}: <a href="https://adayisaholiday.com/" target="_blank" rel="noreferrer">A Day Is a Holiday (CC0)</a>.</small>
        <small>{t('settings.wikipedia')} <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>.</small>
        <small>{t('settings.breaks')}: <a href="https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego" target="_blank" rel="noreferrer">MEN</a>, <a href="https://www.openholidaysapi.org/" target="_blank" rel="noreferrer">OpenHolidays (ODbL)</a>.</small>
      </details>
    </Panel>
    </div>
    <AppUpdates updates={updates} updateApp={updateApp} trusted={trusted} dirty={guard} showNews={showNews} />
    </div>
    <div className="settingsActions" ref={actionsRef} />
    {leave && <Confirm action={t('settings.discard')} message={t('settings.discardHint')}
      onCancel={() => setLeave(null)} onConfirm={() => { discard(); leave() }} />}
    {error && <p role="alert">{errorText(error)}</p>}
  </Dialog>
}
