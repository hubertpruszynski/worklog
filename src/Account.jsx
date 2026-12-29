import { useContext, useState } from 'react'
import { flushSync } from 'react-dom'
import { localDay, monthName } from './month.js'
import { jira, identity } from './jira.js'
import { createVault, unlock, save, change, remember, locks } from './vault.js'
import { Amount, AmountVisibility, Form, Dialog, Icon, Panel, Tabs, timestamp, downloadFile } from './ui.jsx'
import { backup, restore } from './backup.js'
import { ReminderSettings } from './Invoices.jsx'

const tokens = 'https://id.atlassian.com/manage-profile/security/api-tokens'

function Credentials({ data }) {
  const label = !data ? 'Jira API token' : data.token ? 'Replace Jira token (optional)' : 'Reconnect with a Jira token'
  return <>
    <label>Atlassian email<input name="address" type="email" required autoComplete="username" maxLength="254" defaultValue={data?.address} /></label>
    <label>{label}<input name="token" type="password" required={!data} autoComplete="off" maxLength="4096" /></label>
  </>
}

function Contract({ current }) {
  const [type, setType] = useState(current?.type ?? '')
  const [editing, setEditing] = useState(false)
  const visibility = useContext(AmountVisibility)
  return <div className="pair">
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
      contracts: { initial: contract }, marks: {}, extra: [], snapshot: null, seenRelease: __RELEASE__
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
        <h2>Get a read-only token</h2>
        <p>In Atlassian, choose <b>Create API token with scopes</b>. Select Jira and add both scopes:</p>
        <p><code>read:jira-user</code> <code>read:jira-work</code></p>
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

function Backup({ data, commit, dirty, close }) {
  const [importing, setImporting] = useState(false)
  async function submit({ file, password, repeat }) {
    if (!importing) {
      if (password !== repeat) throw new Error('The backup passwords do not match.')
      downloadFile(`worklog-${localDay()}.backup`, await backup(data, password))
      return
    }
    const saved = await restore(file, password, data.accountId)
    if (!confirm('Replace your saved settings, leave, invoices and monthly history with this backup?')) return
    await commit(saved)
    close()
  }
  return <details>
    <summary>Encrypted backup <Icon name="right" /></summary>
    <small>Includes settings, leave, invoices and monthly totals. Excludes the Jira token, individual entries and browser permissions.</small>
    {dirty ? <small>Save changes in Profile or Jira first.</small> : <>
      <label className="issued"><input type="checkbox" checked={importing} onChange={e => setImporting(e.target.checked)} />Restore from a file instead</label>
      <Form key={String(importing)} id="backup" submit={submit} action={importing ? 'Restore backup' : 'Download backup'}>
        {importing && <label>Backup for this Jira account<input type="file" name="file" required /></label>}
        <label>{importing ? 'Backup password' : 'New backup password'}<input type="password" name="password" minLength={10} required autoComplete="off" placeholder="At least 10 characters" /></label>
        {!importing && <label>Confirm backup password<input type="password" name="repeat" required autoComplete="off" /></label>}
      </Form>
    </>}
  </details>
}

export function Settings({ data, contract, session, commit, stop, close, updates, updateApp, showNews, reset }) {
  const { vault, trusted } = session
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [tab, setTab] = useState(data.token ? 'Profile' : 'Jira')
  function showInvalid(event) {
    const first = event.target.form.querySelector(':invalid')
    if (first === event.target) flushSync(() => setTab(first.closest('[role=tabpanel]').id.slice(6)))
  }
  async function update(fields) {
    const name = fields.name.trim()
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
    const year = data.month.slice(0, 4)
    if (fields.allowance === '') delete allowances[year]
    else allowances[year] = Number(fields.allowance)
    if (next.base !== contract.base || next.type !== contract.type) contracts[data.month] = next
    const address = fields.address
    const token = fields.token.trim() || data.token
    if ((token !== data.token || address !== data.address) && token) {
      try { await identity(jira({ address, token }, new AbortController().signal), data.accountId) }
      catch (e) { setTab('Jira'); throw e }
    }
    await commit({ name, contracts, allowances, extra: extra.join() === data.extra.join() ? data.extra : extra, address, token })
    close()
  }
  async function disconnect() {
    if (!confirm('Remove this Jira token and saved worklogs? Your preferences and leave will stay in this browser.')) return
    await stop()
    await commit({ token: '', snapshot: null, history: {} })
    close()
  }
  return <Dialog view="settings" title="Settings" close={close}>
    <Tabs label="Settings" names={['Profile', 'Jira', 'Reminders', 'App']} active={tab} select={setTab} />
    <div hidden={tab !== 'Profile' && tab !== 'Jira'} onChange={() => setDirty(true)} onInvalidCapture={showInvalid}>
      <Form id="preferences" submit={update} action={dirty ? 'Save settings' : null}>
        <Panel name="Profile" active={tab}>
          <label>Name for timesheets and email<input name="name" required maxLength="120" defaultValue={data.name} /></label>
          <div>
            <Contract current={contract} />
            <small>Changes apply from {monthName(data.month)} until the next contract change.</small>
          </div>
          <label>Paid leave allowance for {data.month.slice(0, 4)} (days)
            <input type="number" min="0" max="366" step="1" name="allowance" placeholder="Not set"
              defaultValue={data.allowances?.[data.month.slice(0, 4)]} />
          </label>
        </Panel>
        <Panel name="Jira" active={tab}>
          <Credentials data={data} />
          <small><a target="_blank" rel="noopener" href={tokens}>Create a scoped Jira token</a> with read:jira-user and read:jira-work.</small>
          <label>Extra Jira issue keys<input name="keys" placeholder="ABC-12, DEF-34" defaultValue={data.extra.join(', ')} /></label>
          <small>Add issues with over 1,000 worklogs to include entries Jira search may miss.</small>
          {data.token && <button type="button" id="disconnect" disabled={dirty} onClick={() => disconnect().catch(e => setError(e.message))}>Disconnect Jira</button>}
        </Panel>
      </Form>
    </div>
    <Panel name="Reminders" active={tab}>
      {(contract.type === 'B2B' || data.reminders) && <ReminderSettings enabled={data.reminders} commit={commit} />}
      <ReminderSettings hours enabled={data.hoursReminders} commit={commit} />
      <small>Reminders use Warsaw time. Keep Worklog open and unlocked. Changes apply immediately.</small>
    </Panel>
    <Panel name="App" active={tab}>
      <label className="theme">Theme
        <select value={data.theme ?? 'system'} onChange={event => commit({ theme: event.target.value }).catch(e => setError(e.message))}>
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <AppUpdates updates={updates} updateApp={updateApp} trusted={trusted} dirty={dirty} showNews={showNews} />
      <Backup data={data} commit={commit} dirty={dirty} close={close} />
      <div className="preference">
        <small>Profile {vault.number} · {trusted ? 'Signed in until you click Lock' : 'This tab only'}</small>
        <button type="button" className="plain danger" id="delete" onClick={() => forget(vault, reset).catch(e => setError(e.message))}>Delete local profile</button>
      </div>
    </Panel>
    {error && <p role="alert">{error}</p>}
  </Dialog>
}
