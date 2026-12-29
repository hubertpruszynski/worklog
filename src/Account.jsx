import { useContext, useState } from 'react'
import { flushSync } from 'react-dom'
import { localDay, monthName, shift } from './month.js'
import { jira, identity } from './jira.js'
import { createVault, unlock, save, change, remember, locks, changePassword } from './vault.js'
import { Amount, AmountVisibility, Form, Dialog, Icon, Panel, Tabs, timestamp, downloadFile } from './ui.jsx'
import { backup, restore } from './backup.js'
import { ShareBackup } from './ShareBackup.jsx'
import { ReminderSettings } from './Invoices.jsx'
import { invoiceLink } from './insights.js'
import { Holidays } from './Holidays.jsx'

const tokens = 'https://id.atlassian.com/manage-profile/security/api-tokens'

function Credentials({ data }) {
  const estimate = shift(localDay(), 365)
  const [expires, setExpires] = useState(data?.expires ?? (data?.token ? '' : estimate))
  const label = !data ? 'Jira API token' : data.token ? 'Replace Jira token (optional)' : 'Reconnect with a Jira token'
  return <>
    <label>Atlassian email<input name="address" type="email" required autoComplete="username" maxLength="254" defaultValue={data?.address} /></label>
    <label>{label}<input name="token" type="password" required={!data} autoComplete="off" maxLength="4096"
      onChange={e => setExpires(e.target.value.trim() ? estimate : data?.expires ?? '')} /></label>
    <label>Token expiry date<input type="date" name="expires" value={expires} onChange={e => setExpires(e.target.value)} /></label>
    <small>New tokens default to 365 days from today. Check the date in Atlassian. Worklog warns you 14 days before expiry.</small>
  </>
}

function Contract({ current, month, invoiceUrl, onPreset }) {
  const [type, setType] = useState(current?.type ?? '')
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState(invoiceUrl ?? '')
  const visibility = useContext(AmountVisibility)
  return <><div className="pair">
    <label>Contract
      <select name="type" required value={type} onChange={event => setType(event.target.value)}>
        <option value="">Select type</option><option>B2B</option><option>UoP</option>
      </select>
    </label>
    {type === 'B2B' && (current?.base && !editing ? <div className="rate">
      Monthly net (PLN)
      <div>
        <Amount cents={current.base} />
        {!visibility.hidden && <button type="button" aria-label="Edit monthly net" title="Edit monthly net" onClick={() => setEditing(true)}><Icon name="edit" /></button>}
      </div>
    </div> : <label>Monthly net (PLN)
      <input name="base" inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?" placeholder="0.00"
        required autoFocus={editing} title="Enter a PLN amount with up to two decimal places."
        defaultValue={current?.base ? (current.base / 100).toFixed(2) : ''} />
    </label>)}
  </div>
    {current && <small>Changes apply from {monthName(month)} until the next contract change.</small>}
    {current && type === 'B2B' && <div className="invoiceLink">
      <label>Invoicing app URL (optional)
        <input type="url" name="invoiceUrl" maxLength={2048} value={url} placeholder="https://"
          onChange={event => setUrl(event.target.value)} />
      </label>
      <div className="row"><small>Opens in a new tab during month closing.</small>
        <button type="button" className="plain" onClick={event => {
          setUrl('https://www.ifirma.pl/app')
          onPreset()
          event.currentTarget.form.elements.invoiceUrl.focus()
        }}>Use iFirma</button>
      </div>
    </div>}
  </>
}

function parseContract({ type, base }) {
  if (type === 'UoP') return { type }
  const cents = Math.round(Number(base.replace(',', '.')) * 100)
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error('Enter a positive monthly amount in PLN.')
  return { type, base: cents }
}

async function forget(record, reset) {
  if (!confirm(`Delete profile ${record.number}, including its token, rates, leave and saved worklogs from this browser? This cannot be undone.`)) return
  await change(record)
  locks?.postMessage(record.id)
  reset()
}

function KeepSignedIn() {
  return <div>
    <label className="issued"><input name="trusted" type="checkbox" aria-describedby="trust" />Keep me signed in</label>
    <small id="trust">Only on a trusted browser. Anyone using it can open this profile without a password until you click Lock.</small>
  </div>
}

export function Gate({ records, open, reset }) {
  const [setup, setSetup] = useState(!records.length)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState('')
  async function enter(session, trusted) {
    if (trusted) {
      try { await remember(session.vault) }
      catch {
        alert('This browser could not save your session. You’ll need your password next time.')
        trusted = false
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
    const session = await unlock(records[index], password)
    if (!session.data.invoiceStart) {
      session.data.invoiceStart = localDay().slice(0, 7)
      await save(session.vault, session.data)
    }
    await enter(session, trusted)
  }
  return <section id="gate">
    <div className="intro">
      <h1>{setup ? 'Connect to Jira' : 'Unlock worklog'}</h1>
      <p>Review your hours, record leave and prepare your monthly timesheet for CO3 Accounting.</p>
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
        secondary={records.length > 0 && <button type="button" className="plain" onClick={() => setSetup(false)}>Back to unlock</button>}>
        <Credentials />
        <Contract />
        <label>New local password<input type="password" name="password" required minLength="10" autoComplete="new-password" placeholder="At least 10 characters" /></label>
        <label>Confirm local password<input type="password" name="repeat" required autoComplete="new-password" /></label>
        <small>This password encrypts your data in this browser. It can’t be recovered.</small>
        <KeepSignedIn />
      </Form> : <Form key="unlock" id="unlock" submit={login} action="Unlock worklog" secondary={<>
        <button type="button" onClick={() => setSetup(true)}>Connect another account</button>
        <button type="button" className="plain danger" onClick={() => forget(records[index], reset).catch(e => setError(e.message))}>Delete local profile</button>
      </>}>
        <label>Local profile
          <select value={index} onChange={event => setIndex(Number(event.target.value))}>
            {records.map((record, i) => <option key={record.id} value={i}>Profile {record.number} · {timestamp(record.updated)}</option>)}
          </select>
        </label>
        <label>Local password<input type="password" required name="password" autoComplete="current-password" autoFocus /></label>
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
    idle: 'Starting…', checking: 'Checking for updates…',
    automatic: 'Checks every 4 hours while open.', current: 'Worklog is up to date.',
    ready: dirty ? 'Save changes in Profile or Jira before updating.' : trusted ? 'Ready to install. You’ll stay signed in.' : 'You’ll need your password after updating.',
    offline: 'Reconnect to check for updates.', failed: 'Check failed. Try again.',
    unavailable: 'Updates unavailable. Check site permissions.'
  }
  return <section className="preference">
    <div><b>App updates</b><small>{__RELEASE__} · {__BUILD__}</small>
      <button className="plain newsLink" type="button" onClick={showNews}>What’s new</button>
      <small role="status">{messages[status]}</small></div>
    <button id="checkUpdates" type="button" disabled={['checking', 'idle', 'unavailable'].includes(status) || (!!updateApp && dirty)}
      onClick={updateApp || check}>{status === 'checking' && <span className="spinner" />}
      {updateApp ? 'Update to new version' : 'Check for updates'}</button>
  </section>
}

function Backup({ data, commit, close }) {
  const [importing, setImporting] = useState(false)
  const [preview, setPreview] = useState(null)
  async function submit({ file, password, repeat }) {
    if (!importing) {
      if (password !== repeat) throw new Error('The backup passwords do not match.')
      downloadFile(`worklog-${localDay()}.backup`, await backup(data, password))
      await commit({ lastBackup: Date.now() })
      return
    }
    const saved = await restore(file, password, data.accountId)
    setPreview(saved)
  }
  async function replace() {
    await commit({ ...preview, snapshot: null, cache: [], undo: null, edits: [] })
    close()
  }
  return <details>
    <summary>Encrypted file <Icon name="right" /></summary>
    <small>Last download: {data.lastBackup ? timestamp(data.lastBackup) : 'Never'}. Use a separate password to export or restore a .backup file.</small>
    <label className="issued"><input type="checkbox" checked={importing} onChange={e => { setImporting(e.target.checked); setPreview(null) }} />Restore from a file instead</label>
      {preview ? <Form id="restore" submit={replace} action="Replace local data" secondary={<button type="button" onClick={() => setPreview(null)}>Cancel</button>}>
        <p><b>{preview.name}</b> · {monthName(preview.month)}</p>
        <p>{Object.keys(preview.history).length} months of totals · {Object.keys(preview.marks).length} marked days · {Object.keys(preview.notes).length} notes · {Object.values(preview.issued).filter(Boolean).length} invoices</p>
        <small>{preview.reports ? `Archived reports: ${Object.keys(preview.reports).length}.` : 'Older backup. Existing reports stay on this device.'} Replaces settings, notes, calendar and history. Jira credentials stay local. {data.share && 'Changes will sync to Share.'}</small>
      </Form> : <Form key={String(importing)} id="backup" submit={submit} action={importing ? 'Preview backup' : 'Download backup'}>
        {importing && <label>Backup for this Jira account<input type="file" name="file" required /></label>}
        <label>{importing ? 'Backup password' : 'New backup password'}<input type="password" name="password" minLength={10} required autoComplete="off" placeholder="At least 10 characters" /></label>
        {!importing && <label>Confirm backup password<input type="password" name="repeat" required autoComplete="off" /></label>}
      </Form>}
  </details>
}

const settingsIndex = [
  ['Profile', 'Name, contract & invoice app', '[name=type]', 'timesheet b2b uop salary net ifirma'],
  ['Profile', 'Paid leave allowance', '[name=allowance]', 'days vacation holiday'],
  ['Profile', 'Carried leave & deadline', '[name=carried]', 'carryover days vacation holiday expiry'],
  ['Jira', 'Email, API token & expiry', '[name=address]', 'atlassian credentials disconnect'],
  ['Jira', 'Extra issue keys', '[name=keys]', 'worklogs'],
  ['Jira', 'Add and edit worklogs', '[name=writeWorklogs]', 'write permissions log time'],
  ['Reminders', 'Invoice, hours & backup reminders', '.preference', 'notifications'],
  ['Backup & sync', 'Share sync & version history', '.shareBackup', 'cloud project'],
  ['Backup & sync', 'Encrypted file', '.shareBackup + details', 'restore export import password'],
  ['App', 'Theme', 'select', 'dark light system'],
  ['App', 'Calendar & side panel', '#appearance', 'compact comfortable forecast weekly invoice leave comments hide planner density sidebar'],
  ['App', 'Day card', '#showDayCard', 'city weather air quality name days calendar hide'],
  ['App', 'Fun holidays', '#showFunDays', 'day card unusual funny celebrations'],
  ['App', 'School breaks & holidays', '#region', 'winter region province leave summer calendar public OpenHolidays MEN'],
  ['App', 'Updates & what’s new', '#checkUpdates', 'version'],
  ['App', 'Local security', '#security', 'password idle lock inactivity'],
  ['App', 'Delete local profile', '#delete'],
  ['Help', 'Keyboard shortcuts', 'h2', 'keys navigation']
]

function Display({ data, change }) {
  const display = data.display ?? {}
  function set(key, value) {
    change(current => ({ display: { ...current.display, [key]: value } }))
  }
  return <details id="appearance">
    <summary>Calendar & side panel <Icon name="right" /></summary>
    <small>Changes apply immediately on this device.</small>
    <label className="theme">Calendar density
      <select value={display.compact ? 'compact' : 'comfortable'} onChange={e => set('compact', e.target.value === 'compact')}>
        <option value="comfortable">Comfortable</option><option value="compact">Compact</option>
      </select>
    </label>
    <div className="displayOptions">
      <label className="issued"><input id="showDayCard" type="checkbox" checked={!display.hideDayCard}
          onChange={e => set('hideDayCard', !e.target.checked)} />Day card</label>
      <label className="issued"><input id="showFunDays" type="checkbox" checked={!display.hideFunDays && !display.hideDayCard}
        disabled={!!display.hideDayCard} onChange={e => set('hideFunDays', !e.target.checked)} />Fun holidays</label>
      {Object.entries({ hideWeekly: 'Weekly balances', hidePlanner: 'Plan leave button', hideComments: 'Day comments',
        hideForecast: 'Hours forecast', hideLeave: 'Leave totals', hideInvoice: 'Net invoice' }).map(([key, text]) =>
        <label key={key} className="issued"><input type="checkbox" checked={!display[key]}
          onChange={e => set(key, !e.target.checked)} />{text}</label>)}
    </div>
  </details>
}

export function Settings({ data, cloud, contract, session, commit, stop, close, updates, updateApp, showNews, reset, initialTab }) {
  const { vault, trusted } = session
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [tab, setTab] = useState(initialTab || (data.token ? 'Profile' : 'Jira'))
  const [query, setQuery] = useState('')
  const year = data.month.slice(0, 4)
  const matches = settingsIndex.filter(item => query.toLowerCase().trim().split(/\s+/).every(word => item.join(' ').toLowerCase().includes(word)))
  function reveal([name, , selector]) {
    flushSync(() => { setTab(name); setQuery('') })
    const panel = document.getElementById(`panel-${name.replaceAll(' ', '-')}`)
    const target = panel.querySelector(selector) ?? panel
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
      setTab('Profile')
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
    const next = fields.type === 'B2B' && fields.base === undefined ? contract : parseContract(fields)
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
      expires: fields.expires, invoiceUrl: invoiceUrl ?? current.invoiceUrl,
      ...(changedKeys && { extra, history: Object.fromEntries(Object.entries(current.history ?? {})
        .map(([month, saved]) => [month, { ...saved, stale: true }])) })
    }))
    close()
  }
  async function disconnect() {
    if (!confirm('Remove this Jira token and cached worklogs? Archived reports, preferences and leave stay in this browser.')) return
    await stop()
    await commit({ token: '', expires: '', writeWorklogs: false, snapshot: null, cache: [] })
    close()
  }
  return <Dialog view="settings" title="Settings" close={close} tools={
    <input className="settingsSearch" aria-label="Search settings" type="search" placeholder="Search settings" value={query}
      onChange={e => setQuery(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter' && matches.length) { e.preventDefault(); reveal(matches[0]) }
        if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') }
      }} />
  }>
    {query.trim() && <div className="settingResults">
      {!matches.length && <small>No matching settings.</small>}
      {matches.map(item => <button key={item[1]} className="command plain" onClick={() => reveal(item)}>{item[1]}<small>{item[0]}</small></button>)}
    </div>}
    <div hidden={!!query.trim()}>
    <Tabs label="Settings" names={['Profile', 'Jira', 'Reminders', 'Backup & sync', 'App', 'Help']} active={tab} select={setTab} />
    <div hidden={tab !== 'Profile' && tab !== 'Jira'} onChange={() => setDirty(true)} onInvalidCapture={showInvalid}>
      <Form key={data.share?.head} id="preferences" submit={update} action={dirty ? 'Save settings' : null}>
        <Panel name="Profile" active={tab}>
          <label>Name for timesheets and email<input name="name" required maxLength="120" defaultValue={data.name} /></label>
          <div>
            <Contract current={contract} month={data.month} invoiceUrl={data.invoiceUrl} onPreset={() => setDirty(true)} />
          </div>
          <label>Paid leave allowance for {year} (days)
            <input type="number" min="0" max="366" step="1" name="allowance" placeholder="Not set"
              defaultValue={data.allowances?.[year]} />
          </label>
          <details className="carrySettings">
            <summary>Carried leave{data.carryover?.[year] ? ` · ${data.carryover[year].days} days` : ''}<Icon name="right" /></summary>
            <small>Include these days in your allowance above. Paid leave before or on the deadline uses them first.</small>
            <div className="pair">
              <label>Carried days<input type="number" min="0" max="366" name="carried" placeholder="0" defaultValue={data.carryover?.[year]?.days} /></label>
              <label>Use by<input type="date" name="deadline" min={`${year}-01-01`} max={`${year}-12-31`} defaultValue={data.carryover?.[year]?.deadline ?? `${year}-09-30`} /></label>
            </div>
          </details>
        </Panel>
        <Panel name="Jira" active={tab}>
          <Credentials data={data} />
          <small><a target="_blank" rel="noopener" href={tokens}>Create a scoped Jira token</a> with read:jira-user and read:jira-work.</small>
          <div>
            <label className="issued"><input name="writeWorklogs" type="checkbox" defaultChecked={data.writeWorklogs} />Add and edit my worklogs</label>
            <small>Requires write:jira-work on the same token. Worklog checks issue permissions and asks you to confirm each change. Only enabled on this device.</small>
          </div>
          <label>Extra Jira issue keys<input name="keys" placeholder="ABC-12, DEF-34" defaultValue={data.extra.join(', ')} /></label>
          <small>Add issues with over 1,000 worklogs to include entries Jira search may miss.</small>
          {data.token && <button type="button" id="disconnect" disabled={dirty} onClick={() => disconnect().catch(e => setError(e.message))}>Disconnect Jira</button>}
        </Panel>
      </Form>
    </div>
    <Panel name="Reminders" active={tab}>
      {(contract.type === 'B2B' || data.reminders) && <ReminderSettings enabled={data.reminders} commit={commit} />}
      <ReminderSettings hours enabled={data.hoursReminders} commit={commit} />
      <label className="issued"><input type="checkbox" checked={!!data.backupReminder}
        onChange={e => commit({ backupReminder: e.target.checked }).catch(e => setError(e.message))} />Remind me in Worklog to back up every 30 days</label>
      <small>Reminders use Warsaw time. Keep Worklog open and unlocked. Changes apply immediately.</small>
    </Panel>
    <Panel name="Backup & sync" active={tab}>
      {dirty ? <small>Save changes in Profile or Jira first.</small> : <>
        <ShareBackup data={data} cloud={cloud} />
        <Backup data={data} commit={commit} close={close} />
        <small>Both options encrypt your settings, leave, notes, monthly totals and original TSV reports before saving. Jira credentials, session keys and cached worklogs stay local.</small>
      </>}
    </Panel>
    <Panel name="App" active={tab}>
      <label className="theme">Theme
        <select value={data.theme ?? 'system'} onChange={event => commit({ theme: event.target.value }).catch(e => setError(e.message))}>
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <Display data={data} change={patch => commit(patch).catch(e => setError(e.message))} />
      <Holidays data={data} commit={commit} onError={e => setError(e.message)} />
      <AppUpdates updates={updates} updateApp={updateApp} trusted={trusted} dirty={dirty} showNews={showNews} />
      <details id="security">
        <summary>Local security <Icon name="right" /></summary>
        <label className="theme">Lock after inactivity
          <select value={data.lockMinutes || 0} onChange={e => commit({ lockMinutes: Number(e.target.value) }).catch(e => setError(e.message))}>
            <option value="0">Off</option>
            {[5, 15, 30, 60].map(n => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </label>
        <small>Auto-lock also ends Keep me signed in. Changing your password locks all tabs.</small>
        {dirty ? <small>Save settings first.</small> : <Form id="passwordChange" submit={password} action="Change password and lock">
          <label>Current password<input name="current" type="password" required autoComplete="current-password" /></label>
          <label>New local password<input name="password" type="password" required minLength="10" autoComplete="new-password" /></label>
          <label>Confirm new password<input name="repeat" type="password" required autoComplete="new-password" /></label>
        </Form>}
      </details>
      <div className="preference">
        <small>Profile {vault.number} · {trusted ? 'Signed in until you click Lock' : 'This tab only'}</small>
        <button type="button" className="plain danger" id="delete" onClick={() => forget(vault, reset).catch(e => setError(e.message))}>Delete local profile</button>
      </div>
    </Panel>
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
        <div><dt>Go to the first or last tab</dt><dd><kbd>Home</kbd> <kbd>End</kbd></dd></div>
        <div><dt>Close search or the current dialog</dt><dd><kbd>Esc</kbd></dd></div>
      </dl>
    </Panel>
    </div>
    {error && <p role="alert">{error}</p>}
  </Dialog>
}
