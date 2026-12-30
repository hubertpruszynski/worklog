import { Button } from '@/components/ui/button'
import { usePageTab } from './Mobile.jsx'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { localDay, monthName, shift } from './month.js'
import { jira, identity } from './jira.js'
import { createVault, unlock, save, change, remember, locks, changePassword, enrollPasskey, unlockPasskey } from './vault.js'
import { Confirm, Form, Dialog, Icon, Panel, Tabs, timestamp } from './ui.jsx'
import { Sidebar } from '@/components/ui/sidebar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ChevronDown } from 'lucide-react'
import { ShareBackup } from './ShareBackup.jsx'
import { ReminderSettings } from './Invoices.jsx'
import { invoiceLink } from './insights.js'
import { Holidays } from './Holidays.jsx'
import { CitySearch, PersonalDates } from './DayCard.jsx'
import { importDevice } from './device.js'
import { RecoverDevice } from './RecoverDevice.jsx'
import { DeviceSetup, Backup } from './BackupSettings.jsx'

const tokens = 'https://id.atlassian.com/manage-profile/security/api-tokens'

function Credentials({ data, onExpiryChange }) {
  const estimate = shift(localDay(), 365)
  const [expires, setExpires] = useState(data?.expires ?? (data?.token ? '' : estimate))
  const label = !data ? 'Jira API token' : data.token ? 'Replace Jira token (optional)' : 'Reconnect with a Jira token'
  return <>
    <label>Atlassian email<Input name="address" type="email" required autoComplete="username" maxLength="254" defaultValue={data?.address} /></label>
    <label>{label}<Input name="token" type="password" required={!data} autoComplete="off" maxLength="4096"
      onChange={e => setExpires(e.target.value.trim() ? estimate : data?.expires ?? '')} /></label>
    <label>Token expiry date<DatePicker name="expires" value={expires} clearable
      onValueChange={date => { setExpires(date); onExpiryChange?.() }} /></label>
    <small>New tokens default to 365 days from today. Check the date in Atlassian. Worklog warns you 14 days before expiry.</small>
  </>
}

function Contract({ current, month, privateMode }) {
  const [type, setType] = useState(current?.type ?? '')
  return <><div className="pair">
    <label>Contract
      <NativeSelect name="type" required value={type} onChange={event => setType(event.target.value)}>
        <option value="">Select type</option><option disabled={privateMode && current?.type !== 'B2B'}>B2B</option><option>UoP</option>
      </NativeSelect>
    </label>
    {type === 'B2B' && <label>Monthly net (PLN)
      {privateMode ? <Input disabled value="Hidden" /> :
      <Input name="base" inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?" placeholder="0.00"
        required title="Enter a PLN amount with up to two decimal places."
        defaultValue={current?.base ? (current.base / 100).toFixed(2) : ''} />
      }
    </label>}
  </div>
    {privateMode && <small>Turn off Private mode in the top bar to edit the B2B amount.</small>}
    {current && <small>Changes apply from {monthName(month)} until the next contract change.</small>}
  </>
}

function parseContract({ type, base }) {
  if (type === 'UoP') return { type }
  const cents = Math.round(Number(base.replace(',', '.')) * 100)
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error('Enter a positive monthly amount in PLN.')
  return { type, base: cents }
}

function DeleteProfile({ record, reset, setError }) {
  async function forget() {
    try {
      await change(record)
      locks?.postMessage(record.id)
      reset()
    } catch (e) { setError(e.message) }
  }
  return <Confirm action="Delete local profile" onConfirm={forget}
    message={`Profile ${record.number}, its token, rates, leave and saved worklogs will be deleted from this browser. This cannot be undone.`}>
    <Button type="button" className="plain danger" id="delete">Delete local profile</Button>
  </Confirm>
}

function KeepSignedIn() {
  return <div>
    <label className="issued"><Checkbox name="trusted" aria-describedby="trust" />Keep me signed in</label>
    <small id="trust">Only on a trusted browser. Anyone using it can open this profile without a password until you click Lock.</small>
  </div>
}

export function Gate({ records, open, reset, link, receive, discard }) {
  const [setup, setSetup] = useState(!records.length && !link)
  const [index, setIndex] = useState(link ? -1 : 0)
  const [error, setError] = useState('')
  const [verifying, setVerifying] = useState(false)
  async function verify() {
    setVerifying(true)
    setError('')
    try { await enter(await unlockPasskey(records[index]), false) }
    catch { setError('Could not verify this passkey. Try again or use your local password.') }
    finally { setVerifying(false) }
  }
  async function enter(session, trusted) {
    if (trusted) {
      try { await remember(session.vault) }
      catch {
        return open({ ...session, trusted: false, rememberFailed: true })
      }
    }
    open({ ...session, trusted: !!trusted })
  }
  async function connect(fields) {
    const { address, password, repeat } = fields
    if (password !== repeat) throw new Error('The local passwords do not match.')
    const contract = parseContract(fields)
    const token = fields.token.trim()
    if (!token) throw new Error('Enter your Jira API token.')
    const me = await identity(jira({ address, token }, new AbortController().signal))
    const vault = await createVault(me.accountId, password, 1 + Math.max(0, ...records.map(r => r.number)))
    const month = localDay().slice(0, 7)
    const data = {
      accountId: me.accountId, address, token, name: me.displayName, month, invoiceStart: month,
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
      <h1>{setup ? 'Connect to Jira' : 'Unlock worklog'}</h1>
      <p>Review your hours, record leave and prepare your monthly timesheet for CO3 Accounting.</p>
      {!link && <Button id="recoverDevice" onClick={() => receive('')}>Use a setup QR code or link</Button>}
      {setup && <div id="guide">
        <h2>Get a scoped token</h2>
        <p>In Atlassian, choose <b>Create API token with scopes</b>. Select Jira and add both scopes:</p>
        <p><code>read:jira-user</code> <code>read:jira-work</code></p>
        <p>Optional: add <code>write:jira-work</code> to the same token if you plan to log time. Editing is off by default.</p>
        <a target="_blank" rel="noopener" href={tokens}>Open Atlassian tokens <Icon name="external" /></a>
      </div>}
    </div>
    <div className="paper">
      {setup ? <Form key="setup" id="setup" submit={connect} action="Connect to Jira"
        secondary={records.length > 0 && <Button type="button" className="plain" onClick={() => setSetup(false)}>Back to unlock</Button>}>
        <Credentials />
        <Contract />
        <label>New local password<Input type="password" name="password" required minLength="10" autoComplete="new-password" placeholder="At least 10 characters" /></label>
        <label>Confirm local password<Input type="password" name="repeat" required autoComplete="new-password" /></label>
        <small>This password encrypts your data in this browser. It can’t be recovered.</small>
        <KeepSignedIn />
      </Form> : <Form key="unlock" id="unlock" submit={login} action="Unlock worklog" secondary={<>
        {link ? <Button type="button" onClick={() => { discard(); setIndex(0); setSetup(!records.length) }}>Cancel setup</Button> :
          <Button type="button" onClick={() => setSetup(true)}>Connect another account</Button>}
        {index >= 0 && <DeleteProfile record={records[index]} reset={reset} setError={setError} />}
      </>}>
        <label>Local profile
          <NativeSelect value={index} disabled={verifying} onChange={event => setIndex(Number(event.target.value))}>
            {link && <option value="-1">New profile from setup link</option>}
            {records.map((record, i) => <option key={record.id} value={i}>Profile {record.number} · {timestamp(record.updated)}</option>)}
          </NativeSelect>
        </label>
        {index === -1 && <small>Use the local password from your other device. If Share is connected, Worklog will download the latest encrypted backup.</small>}
        {records[index]?.passkey && <Button type="button" disabled={verifying} onClick={verify}>
          {verifying ? 'Verifying…' : 'Unlock with Touch ID or Face ID'}
        </Button>}
        <label>Local password<Input type="password" required name="password" autoComplete="current-password" autoFocus /></label>
        <KeepSignedIn />
      </Form>}
      {error && <p role="alert">{error}</p>}
    </div>
  </section>
}

function AppUpdates({ updates, updateApp, trusted, dirty, showNews }) {
  if (!import.meta.env.PROD) return null
  const { status, check } = updates
  const messages = {
    checking: 'Checking for updates…', current: 'Worklog is up to date.',
    ready: dirty ? 'Save settings before updating.' : trusted ? 'You’ll stay signed in.' : 'You’ll need your password after updating.',
    offline: 'Reconnect to check for updates.', failed: 'Check failed. Try again.',
    unavailable: 'Updates unavailable. Check site permissions.'
  }
  return <section className="settingsUpdates" aria-label="App updates">
    <div><span title={`Build ${__BUILD__}`}>{__RELEASE__}</span>
      <Button className="plain newsLink" type="button" onClick={showNews}>What’s new</Button></div>
    <Button id="checkUpdates" type="button" className={updateApp ? 'primary' : ''} disabled={['checking', 'idle', 'unavailable'].includes(status) || (!!updateApp && dirty)}
      onClick={updateApp || check}>{status === 'checking' && <span className="spinner" />}
      {updateApp ? 'Update to new version' : 'Check for updates'}</Button>
    <small role="status">{messages[status]}</small>
  </section>
}

const sections = ['Profile', 'Jira', 'Invoicing', 'Calendar', 'Day card', 'Reminders', 'Backup & sync', 'Help']
const settingsIndex = [
  ['Profile', 'Name for timesheets and email', '[name=name]'],
  ['Invoicing', 'Contract & monthly net amount', '[name=type]', 'b2b uop salary rate pln private mode'],
  ['Invoicing', 'Invoicing app URL', '[name=invoiceUrl]', 'invoice ifirma shortcut'],
  ['Profile', 'Paid leave allowance', '[name=allowance]', 'days vacation holiday'],
  ['Profile', 'Carried leave & deadline', '[name=carried]', 'carryover days vacation holiday expiry'],
  ['Jira', 'Email, API token & expiry', '[name=address]', 'atlassian credentials disconnect'],
  ['Jira', 'Extra issue keys', '[name=keys]', 'worklogs'],
  ['Jira', 'Add, edit and delete worklogs', '[data-field=writeWorklogs]', 'write permissions log time remove'],
  ['Reminders', 'Invoices, hours, leave, private dates & backups', '.preference', 'notifications alerts saturday holidays planned leave'],
  ['Backup & sync', 'Share sync & version history', '.shareBackup', 'cloud project'],
  ['Backup & sync', 'Encrypted file', '.shareBackup + details', 'restore export import password'],
  ['Profile', 'Theme', '#theme', 'dark light system'],
  ['Calendar', 'Calendar & side panel', '#appearance', 'compact comfortable forecast weekly invoice leave comments hide planner density sidebar order sections'],
  ['Day card', 'Weather & air quality', '.citySettings', 'city location Poland sunset sunrise'],
  ['Day card', 'Private dates', '.personal', 'birthdays anniversaries annual'],
  ['Day card', 'Show day card', '#showDayCard', 'name days calendar hide famous birthdays moon daylight sunrise sunset history'],
  ['Backup & sync', 'Set up another device', '#deviceSetup', 'phone encrypted link transfer'],
  ['Day card', 'Fun holidays', '#showFunDays', 'unusual funny celebrations'],
  ['Calendar', 'School breaks & holidays', '#region', 'winter region province leave summer calendar public OpenHolidays MEN'],
  ['Settings', 'Updates & what’s new', '#checkUpdates', 'version'],
  ['Profile', 'Local security', '#security', 'password idle lock inactivity passkey touch id face id biometrics'],
  ['Profile', 'Delete local profile', '#delete'],
  ['Help', 'Keyboard shortcuts', 'h2', 'keys navigation'],
  ['Help', 'Data sources', '#sources', 'credits licenses Wikipedia Open-Meteo CAMS GeoNames SunCalc OpenHolidays MEN']
]

function Display({ data, tab, save, onError }) {
  const display = data.display ?? {}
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
      <label className="theme" id="appearance">Calendar density
        <NativeSelect value={display.compact ? 'compact' : 'comfortable'} onChange={e => set('compact', e.target.value === 'compact')}>
          <option value="comfortable">Comfortable</option><option value="compact">Compact</option>
        </NativeSelect>
      </label>
      <h3>Calendar & side panel</h3>
      <label>Section order
        <NativeSelect id="panelOrder" value={display.order ?? ''} onChange={e => set('order', e.target.value)}>
          <option value="">Automatic for screen size</option>
          {['tcd','tdc','ctd','cdt','dtc','dct'].map(order => <option key={order} value={order}>
            {[...order].map(k => ({t:'Totals', c:'Day card', d:'Details'})[k]).join(' → ')}
          </option>)}
        </NativeSelect>
      </label>
      {options({ hideWeekly: 'Weekly balances', hidePlanner: 'Plan leave button', hideComments: 'Day comments',
        hideForecast: 'Hours forecast', hideLeave: 'Leave totals', hideInvoice: 'Net invoice' })}
      <Holidays data={data} commit={save} onError={onError} />
    </Panel>
    <Panel name="Day card" active={tab}>
      <label className="issued"><Checkbox id="showDayCard" checked={!display.hideDayCard}
        onCheckedChange={checked => set('hideDayCard', !checked)} />Show day card</label>
      {options({ hideNames: 'Name days', hideFunDays: 'Fun holidays', hideWeather: 'Weather & air', hideSky: 'Sun & moon',
        hideBirthdays: 'Famous birthdays', hideHistory: 'On this day' }, !!display.hideDayCard)}
      <div className="citySettings">
        <h3>Weather & air quality</h3>
        <CitySearch city={data.city} save={save} />
      </div>
      <PersonalDates dates={data.personalDates} date={data.selected?.[data.month] || localDay()} save={save} />
    </Panel>
  </>
}

function Biometrics({ vault, update }) {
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
      if (e.name === 'NotAllowedError') throw new Error('Verification cancelled or unavailable. You can still use your password.')
      throw e
    }
  }
  return <section className="biometric">
    <b>Touch ID or Face ID</b>
    <small>{enabled ? 'Enabled in this browser. Lock Worklog to try it. Changing your local password turns it off.' :
      supported === false ? 'This browser needs a platform passkey with PRF support.' :
        'Use a passkey for this profile. Your device may offer its passcode instead. Your local password still works.'}</small>
    {(enabled || supported) && <Form key={String(enabled)} id="passkey" submit={change} action={enabled ? 'Disable passkey unlock' : 'Enable passkey unlock'}>
      {!enabled && <label>Local password<Input name="password" type="password" autoComplete="current-password" required /></label>}
    </Form>}
  </section>
}

export function Settings({ data, cloud, contract, session, commit, updatePasskey, stop, close, updates, updateApp, showNews, reset, initialTab, page }) {
  const { vault, trusted } = session
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [tab, setTab] = usePageTab('settings', data.token ? 'Profile' : 'Jira', initialTab)
  const body = useRef(null)
  useLayoutEffect(() => { if (!page) body.current.scrollTop = 0 }, [tab, page])
  const [query, setQuery] = useState('')
  const year = data.month.slice(0, 4)
  const matches = settingsIndex.filter(item => query.toLowerCase().trim().split(/\s+/).every(word => item.join(' ').toLowerCase().includes(word)))
  function reveal([name, , selector]) {
    flushSync(() => { if (name !== 'Settings') setTab(name); setQuery('') })
    const panel = document.getElementById(`panel-${name.replaceAll(' ', '-')}`)
    const target = panel?.querySelector(selector) ?? document.querySelector(selector) ?? panel
    if (!target) return
    const details = target.closest('details')
    if (details) details.open = true
    const control = target.matches('button,input,select') ? target : target.querySelector('summary, button, input, select')
    control?.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'center' })
  }
  async function password({ current, password, repeat }) {
    if (password !== repeat) throw new Error('The local passwords do not match.')
    await stop()
    await changePassword(vault, current, password)
    reset()
  }
  function showInvalid(event) {
    const first = event.target.form.querySelector(':invalid')
    if (first === event.target) flushSync(() => setTab(first.closest('[role=tabpanel]').id.slice(6)))
  }
  async function update(fields) {
    const name = fields.name.trim()
    const invoiceUrl = fields.invoiceUrl?.trim()
    if (invoiceUrl && !invoiceLink(invoiceUrl)) {
      setTab('Invoicing')
      throw new Error('Use an HTTPS address without a username or password.')
    }
    if (!name) {
      setTab('Profile')
      throw new Error('Enter your name.')
    }
    const extra = [...new Set(fields.keys.toUpperCase().split(/[\s,]+/).filter(Boolean))]
    if (extra.some(key => !/^[A-Z][A-Z0-9_]*-\d+$/.test(key))) {
      setTab('Jira')
      throw new Error('Use Jira keys such as ABC-12, separated by commas.')
    }
    let next
    try { next = fields.type === 'B2B' && fields.base === undefined ? contract : parseContract(fields) }
    catch (error) {
      setTab('Invoicing')
      throw error
    }
    const contracts = { ...data.contracts }
    const allowances = { ...data.allowances }
    const carryover = { ...data.carryover }
    if (fields.allowance === '') delete allowances[year]
    else allowances[year] = Number(fields.allowance)
    if (+fields.carried > 0) {
      if (!fields.deadline || +fields.carried > +fields.allowance) {
        setTab('Profile')
        throw new Error('Include carried days in your total allowance and set their deadline.')
      }
      carryover[year] = { days: +fields.carried, deadline: fields.deadline }
    } else delete carryover[year]
    if (next.base !== contract.base || next.type !== contract.type) contracts[data.month] = next
    const address = fields.address
    const token = fields.token.trim() || data.token
    if ((token !== data.token || address !== data.address) && token) {
      try { await identity(jira({ address, token }, new AbortController().signal), data.accountId) }
      catch (e) { setTab('Jira'); throw e }
    }
    const changedKeys = extra.join() !== data.extra.join()
    await commit(current => ({
      name, contracts, allowances, carryover, address, token, writeWorklogs: !!fields.writeWorklogs,
      ...(token && { remoteDisconnected: false }),
      expires: fields.expires, invoiceUrl: invoiceUrl ?? current.invoiceUrl,
      ...(changedKeys && { extra, history: Object.fromEntries(Object.entries(current.history ?? {})
        .map(([month, saved]) => [month, { ...saved, stale: true }])) })
    }))
    close()
  }
  async function disconnect() {
    await stop()
    await commit({ token: '', expires: '', writeWorklogs: false, snapshot: null, cache: [] })
    close()
  }
  return <Dialog view="settings" page={page} title="Settings" close={close} tabs={[tab, setTab]} tools={
    <Input className="settingsSearch" aria-label="Search settings" type="search" placeholder="Search settings" value={query}
      onChange={e => setQuery(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter' && matches.length) { e.preventDefault(); reveal(matches[0]) }
        if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') }
      }} />
  }>
    {query.trim() && <div className="settingResults">
      {!matches.length && <small>No matching settings.</small>}
      {matches.map(item => <Button key={item[1]} className="command plain" onClick={() => reveal(item)}>{item[1]}<small>{item[0]}</small></Button>)}
    </div>}
    <div className="settingsLayout" hidden={!!query.trim()}>
    <Sidebar label="Settings" names={sections} active={tab} select={setTab}>
      <Tabs label="Settings" names={sections} />
    </Sidebar>
    <div className="settingsBody" ref={body}>
    <h2>{tab}</h2>
    <div hidden={!['Profile', 'Jira', 'Invoicing'].includes(tab)} onChange={() => setDirty(true)} onInvalidCapture={showInvalid}>
      <Form key={data.share?.head} id="preferences" submit={update} action={dirty ? 'Save settings' : null}>
        <Panel name="Profile" active={tab}>
          <label>Name for timesheets and email<Input name="name" required maxLength="120" defaultValue={data.name} /></label>
          <label>Paid leave allowance for {year} (days)
            <Input type="number" min="0" max="366" step="1" name="allowance" placeholder="Not set"
              defaultValue={data.allowances?.[year]} />
          </label>
          <details className="carrySettings">
            <summary>Carried leave{data.carryover?.[year] ? ` · ${data.carryover[year].days} days` : ''}<Icon name="right" /></summary>
            <small>Include these days in your allowance above. Paid leave before or on the deadline uses them first.</small>
            <div className="pair">
              <label>Carried days<Input type="number" min="0" max="366" name="carried" placeholder="0" defaultValue={data.carryover?.[year]?.days} /></label>
              <label>Use by<DatePicker name="deadline" min={`${year}-01-01`} max={`${year}-12-31`}
                defaultValue={data.carryover?.[year]?.deadline ?? `${year}-09-30`} onValueChange={() => setDirty(true)} /></label>
            </div>
          </details>
        </Panel>
        <Panel name="Invoicing" active={tab}>
          <div><Contract current={contract} month={data.month} privateMode={data.hideAmounts} /></div>
          <div className="invoiceLink">
            <label>Invoicing app URL (optional)
              <Input type="url" name="invoiceUrl" maxLength={2048} defaultValue={data.invoiceUrl ?? ''} placeholder="https://" />
            </label>
            <div className="row"><small>Opens in a new tab at the Invoice step.</small>
              <Button type="button" className="plain" onClick={event => {
                const field = event.currentTarget.form.elements.invoiceUrl
                field.value = 'https://www.ifirma.pl/app'
                setDirty(true)
                field.focus()
              }}>Use iFirma</Button>
            </div>
          </div>
        </Panel>
        <Panel name="Jira" active={tab}>
          <Credentials data={data} onExpiryChange={() => setDirty(true)} />
          <small><a target="_blank" rel="noopener" href={tokens}>Create a scoped Jira token</a> with read:jira-user and read:jira-work.</small>
          <div>
            <label className="issued"><Checkbox name="writeWorklogs" defaultChecked={data.writeWorklogs} />Add, edit and delete my worklogs</label>
            <small>Requires write:jira-work on the same token. Worklog checks issue permissions and asks you to confirm each change. Setup links copy this preference.</small>
          </div>
          <label>Extra Jira issue keys<Input name="keys" placeholder="ABC-12, DEF-34" defaultValue={data.extra.join(', ')} /></label>
          <small>Add issues with over 1,000 worklogs to include entries Jira search may miss.</small>
          {data.token && <Confirm action="Disconnect Jira" message="Remove this Jira token and cached worklogs? Archived reports, preferences and leave stay in this browser."
            onConfirm={() => disconnect().catch(e => setError(e.message))}>
            <Button type="button" id="disconnect" disabled={dirty}>Disconnect Jira</Button>
          </Confirm>}
        </Panel>
      </Form>
    </div>
    <Display data={data} tab={tab} save={commit} onError={e => setError(e.message)} />
    <Panel name="Reminders" active={tab}>
      {(contract.type === 'B2B' || data.reminders) && <ReminderSettings enabled={data.reminders} commit={commit} />}
      <ReminderSettings hours enabled={data.hoursReminders} commit={commit} />
      <ReminderSettings leave enabled={data.leaveReminders} commit={commit} />
      <ReminderSettings personal enabled={data.personalReminders} commit={commit} />
      <label className="issued"><Checkbox checked={!!data.backupReminder}
        onCheckedChange={checked => commit({ backupReminder: checked }).catch(e => setError(e.message))} />Remind me in Worklog to back up every 30 days</label>
      <small>Reminders use Warsaw time. Keep Worklog open and unlocked. Changes apply immediately.</small>
    </Panel>
    <Panel name="Backup & sync" active={tab}>
      {dirty ? <small>Save your settings first.</small> : <>
        <ShareBackup data={data} cloud={cloud} />
        <DeviceSetup data={data} vault={session.vault} cloud={cloud} />
        <Backup data={data} commit={commit} close={close} />
        <small>Share and file backups exclude credentials. Only the encrypted setup link transfers your Jira and Share access. Saved sessions stay on this device.</small>
      </>}
    </Panel>
    <section hidden={tab !== 'Profile'} className="profileOptions" aria-label="Profile preferences">
      <div className="theme row"><b>Theme</b>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button id="theme" aria-label={`Theme: ${data.theme || 'system'}`}>{data.theme || 'system'}<ChevronDown /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup value={data.theme || 'system'} onValueChange={theme => commit({ theme }).catch(e => setError(e.message))}>
              {['System', 'Light', 'Dark'].map(name => <DropdownMenuRadioItem value={name.toLowerCase()} key={name}>{name}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <details id="security">
        <summary>Local security <Icon name="right" /></summary>
        <label className="theme">Lock after inactivity
          <NativeSelect value={data.lockMinutes || 0} onChange={e => commit({ lockMinutes: Number(e.target.value) }).catch(e => setError(e.message))}>
            <option value="0">Off</option>
            {[5, 15, 30, 60].map(n => <option key={n} value={n}>{n} minutes</option>)}
          </NativeSelect>
        </label>
        <small>Auto-lock also ends Keep me signed in. Changing your password locks all tabs.</small>
        <Biometrics vault={vault} update={updatePasskey} />
        {dirty ? <small>Save settings first.</small> : <Form id="passwordChange" submit={password} action="Change password and lock">
          <label>Current password<Input name="current" type="password" required autoComplete="current-password" /></label>
          <label>New local password<Input name="password" type="password" required minLength="10" autoComplete="new-password" /></label>
          <label>Confirm new password<Input name="repeat" type="password" required autoComplete="new-password" /></label>
        </Form>}
        <div className="preference">
          <small>Profile {vault.number} · {trusted ? 'Signed in until you click Lock' : 'This tab only'}</small>
          <DeleteProfile record={vault} reset={reset} setError={setError} />
        </div>
      </details>
    </section>
    <Panel name="Help" active={tab}>
      <h2>Keyboard shortcuts</h2>
      <small>Use these on the calendar when you’re not typing in a field.</small>
      <dl className="shortcuts">
        <div><dt>Open Quick actions</dt><dd><kbd>⌘ K</kbd> or <kbd>Ctrl K</kbd></dd></div>
        <div><dt>Find worklogs and filter days</dt><dd><kbd>/</kbd></dd></div>
        <div><dt>Search worklogs across the year</dt><dd><kbd>Y</kbd></dd></div>
        <div><dt>Go to today</dt><dd><kbd>T</kbd></dd></div>
        <div><dt>Toggle full-screen calendar</dt><dd><kbd>F</kbd></dd></div>
        <div><dt>Plan leave</dt><dd><kbd>P</kbd></dd></div>
        <div><dt>Change month on touchscreens</dt><dd>Swipe left or right</dd></div>
        <div><dt>Refresh Jira</dt><dd><kbd>R</kbd></dd></div>
        <div><dt>Move one day</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div>
        <div><dt>Move one week</dt><dd><kbd>↑</kbd> <kbd>↓</kbd></dd></div>
        <div><dt>Mark a range from the selected day</dt><dd><kbd>Shift</kbd> + click</dd></div>
      </dl>
      <h3>Search and dialogs</h3>
      <dl className="shortcuts">
        <div><dt>Choose the first matching day or action</dt><dd><kbd>Enter</kbd></dd></div>
        <div><dt>Change days in expanded view</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div>
        <div><dt>Switch tabs when a tab has focus</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div>
        <div><dt>Move through the Settings sidebar</dt><dd><kbd>↑</kbd> <kbd>↓</kbd></dd></div>
        <div><dt>Go to the first or last tab</dt><dd><kbd>Home</kbd> <kbd>End</kbd></dd></div>
        <div><dt>Close search or the current dialog</dt><dd><kbd>Esc</kbd></dd></div>
      </dl>
      <details id="sources">
        <summary>Data sources <Icon name="right" /></summary>
        <small>Weather and air quality: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> and <a href="https://atmosphere.copernicus.eu/" target="_blank" rel="noreferrer">CAMS ENSEMBLE</a>. Cities: <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>. Sun and Moon: <a href="https://github.com/mourner/suncalc" target="_blank" rel="noreferrer">SunCalc</a>.</small>
        <small>Name days: <a href="https://github.com/peterknezek/name-day-calendar" target="_blank" rel="noreferrer">Name Day Calendar</a>. Fun holidays: <a href="https://adayisaholiday.com/" target="_blank" rel="noreferrer">A Day Is a Holiday</a>.</small>
        <small>Historical events and birthdays: Wikipedia contributors, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Events filtered and reformatted from <a href="https://github.com/mneedham/wikipedia-onthisday/blob/9f30eae49675c8e71453b332f83a6b6b3bb297d4/NOTICE.md" target="_blank" rel="noreferrer">Wikipedia On This Day</a>.</small>
        <small>School breaks and public holidays: <a href="https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego" target="_blank" rel="noreferrer">MEN</a> and <a href="https://www.openholidaysapi.org/" target="_blank" rel="noreferrer">OpenHolidays (ODbL)</a>.</small>
      </details>
    </Panel>
    </div>
    <AppUpdates updates={updates} updateApp={updateApp} trusted={trusted} dirty={dirty} showNews={showNews} />
    </div>
    {error && <p role="alert">{error}</p>}
  </Dialog>
}
