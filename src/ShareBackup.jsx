import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useEffect, useState } from 'react'
import { changedSettings, deviceWarning, differences, listDevices, revokeDevice, versionLimit } from './share.js'
import { localDay } from './month.js'
import { NativeSelect } from '@/components/ui/native-select'
import { Confirm, Form, Icon, timestamp } from './ui.jsx'

function Connect({ cloud }) {
  function connect({ project, apiKey, password, repeat }) {
    if (password !== repeat) throw new Error('The Share backup passwords do not match.')
    return cloud.run({ config: { project: project.trim(), apiKey: apiKey.trim(), password } })
  }
  return <details>
    <summary>Set up Share sync <Icon name="right" /></summary>
    <Form id="connectShare" submit={connect} action="Connect and sync">
      <small>Use your own private project on share.co3.io. Choose a separate password and keep it for other devices. Use the same password if you already have backups here.</small>
      <label>Share project ID<Input name="project" autoComplete="off" required /></label>
      <label>Project API key<Input name="apiKey" type="password" autoComplete="off" required /></label>
      <label>Share backup password<Input name="password" type="password" autoComplete="new-password" minLength={10} placeholder="At least 10 characters" required /></label>
      <label>Confirm backup password<Input name="repeat" type="password" autoComplete="new-password" minLength={10} required /></label>
      <small>The API key and password stay in your encrypted browser profile. Connecting saves the first backup or previews existing data before you choose a version.</small>
    </Form>
  </details>
}

function VersionChoice({ cloud, data }) {
  const { config, saved, version, revision, heads, conflict, busy, overlaps } = cloud
  const changes = differences(data, saved)
  const options = !conflict && data.share && changedSettings(data, saved)
  const [field, setField] = useState('')
  const setting = options && options.find(o => o.key === field)
  function choice(useShare, action) {
    const message = overlaps ? `Keep the ${useShare ? 'Share' : 'local'} values for conflicting changes and merge the rest?`
      : useShare ? 'Replace settings, calendar and archived reports on this device with this version?'
      : 'Save this device as the newest Share version? Other devices will receive it.'
    const values = overlaps ? { saved: useShare ? cloud.remoteChoice : cloud.localChoice } : useShare && { version, saved }
    return <Confirm action={action} message={message} onConfirm={() => cloud.run({ config, choice: { revision, ...values } })}>
      <Button className={useShare ? 'primary' : ''} disabled={busy}>{action}</Button>
    </Confirm>
  }
  return <section className="versionChoice">
    <h3>{!data.share ? 'Backup found' : conflict ? 'Changes on both devices' : 'Review this version'}</h3>
    <p>Share · {timestamp(version.time)} · Version {version.sequence}</p>
    {heads.length > 1 && <small>Multiple copies were saved at the same time. Review them below before choosing.</small>}
    {overlaps ? <><b>Choose which conflicting values to keep</b><ul>{overlaps.map(key => <li key={key}>{key}</li>)}</ul>
      <small>All other changes will be combined.</small></> : changes.length ? <><b>Differences from this device</b><ul>{changes.map(change => <li key={change}>{change}</li>)}</ul></>
      : <small>Settings, calendar, totals and reports match.</small>}
    <small>Your current month, selected dates, amount visibility and credentials stay on this device.</small>
    {options.length > 0 && <div className="restoreOne">
      <label>Restore one setting
        <NativeSelect value={field} onChange={event => setField(event.target.value)}>
          <option value="">Choose a change…</option>
          {options.map(o => <option key={o.key} value={o.key}>{o.label}{o.value === undefined ? ' (remove)' : ''}</option>)}
        </NativeSelect>
      </label>
      {setting && <Confirm action="Restore setting"
        message={`Restore ${setting.label} from version ${version.sequence}? All other settings stay as they are. This creates a new Share version.`}
        onConfirm={() => cloud.run({ config, choice: { revision, saved, setting: field } })}>
        <Button disabled={busy}>Restore setting</Button>
      </Confirm>}
    </div>}
    <div className="row">
      {choice(true, conflict ? 'Use Share version' : 'Restore this version')}
      {conflict && choice(false, 'Keep this device')}
      <Button className="plain" disabled={busy} onClick={cloud.cancel}>Cancel</Button>
    </div>
  </section>
}

function Devices({ data }) {
  const [status, setStatus] = useState('Loading devices…')
  const [devices, setDevices] = useState([])
  async function revoke(id) {
    try {
      await revokeDevice(data.share, data.accountId, id, AbortSignal.timeout(15000))
      setDevices(current => current.map(d => d.id === id ? { ...d, revoked: true } : d))
      setStatus('Disconnect requested. Offline devices receive it when they reconnect.')
    } catch (e) { setStatus(e.message) }
  }
  useEffect(() => {
    const controller = new AbortController()
    listDevices(data.share, data.accountId, controller.signal).then(result => {
      setDevices(result)
      setStatus(result.length ? '' : 'No devices registered yet.')
    }).catch(() => { if (!controller.signal.aborted) setStatus('Could not load devices. Sync and try again.') })
    return () => controller.abort()
  }, [data.share, data.accountId])
  return <>
    <small>Last reported status. An offline device can’t send updates. Remote disconnect requires Worklog 2.3 or later.</small>
    <div role="status">{status}</div>
    <dl className="checklist">{devices.map(d => <div key={d.id}>
      <dt>{d.name}{d.id === data.share.deviceId && ' (this device)'}<small>{timestamp(d.time)}</small>
        <small className="Short">{deviceWarning(d, localDay())}</small></dt>
      <dd>{d.revoked ? 'Disconnect requested' : d.id !== data.share.deviceId &&
        <Confirm action="Disconnect device" message={`When ${d.name} next checks Share, Worklog will sign it out and remove its saved Jira and Share credentials. Local settings and archives stay. This does not revoke the API keys at their providers.`} onConfirm={() => revoke(d.id)}>
          <Button className="danger">Disconnect device</Button>
        </Confirm>}</dd>
    </div>)}</dl>
  </>
}

export function ShareBackup({ data, cloud }) {
  const [showDevices, setShowDevices] = useState(false)
  const { share } = data
  const { busy, conflict, error, warning, versions, version, config, run } = cloud
  return <div className="shareBackup">
    <div className="row shareHeading">
      <h3>Share sync</h3>
      {share && <Button disabled={busy} onClick={() => run()}>Sync now</Button>}
    </div>
    <div role="status">{busy ? 'Syncing with Share…' : share ? `Last sync: ${timestamp(share.lastSync)}` : version ? 'Waiting for your choice' : 'Off · Backups stay on this device.'}</div>
    {share ? <small>Last version: {timestamp(share.lastBackup)} · Project {share.project}. New versions are downloaded and decrypted before cleanup. Missing totals for this year and last year load while the calendar is open.</small>
      : !version && <small>Sync changes automatically between devices while Worklog is open and unlocked. Offline edits wait for a connection.</small>}
    <p role="alert">{error || warning}</p>
    {share?.checks?.[share.head] && <small>Latest backup verified: {timestamp(share.checks[share.head].checked)}</small>}
    {share && <details onToggle={e => setShowDevices(e.currentTarget.open)}>
      <summary>Synced devices <Icon name="right" /></summary>
      {showDevices && <Devices data={data} />}
    </details>}
    {version && <VersionChoice key={version.id} data={data} cloud={cloud} />}
    {!share && !version && <Connect cloud={cloud} />}
    {(share || conflict) && <>
      <details key={conflict ? 'review' : 'history'} open={conflict && cloud.heads?.length > 1}>
        <summary>Version history <small>{versions?.length ?? ''}</small><Icon name="right" /></summary>
        <small>Share keeps the latest {versionLimit} backups. Each includes all saved years. Restoring an older copy creates a new version.</small>
        {!versions && <Button disabled={busy} onClick={() => run()}>Load versions</Button>}
        <div className="versions">
          {versions?.map(v => <Button key={v.id} disabled={busy || version?.id === v.id}
            onClick={() => run({ config, id: v.id })}>
            <span>{timestamp(v.time)}<small>Version {v.sequence} · {Math.ceil(v.size / 1024)} KB{cloud.heads.some(h => h.id === v.id) ? ' · Latest' : ''}</small>
              {share?.checks?.[v.id]?.device && <small>{share.checks[v.id].device} · {share.checks[v.id].changes.join(', ')}</small>}
            </span>
            <span>Preview</span>
          </Button>)}
        </div>
      </details>
      {share && <Confirm action="Disconnect Share" message="Stop syncing on this device? Your backups and local data will stay in place." onConfirm={cloud.disconnect}>
        <Button className="plain danger" disabled={busy}>Disconnect Share</Button>
      </Confirm>}
    </>}
  </div>
}
