import { differences, versionLimit } from './share.js'
import { Form, Icon, timestamp } from './ui.jsx'

function Connect({ cloud }) {
  function connect({ project, apiKey, password, repeat }) {
    if (password !== repeat) throw new Error('The Share backup passwords do not match.')
    return cloud.run({ config: { project: project.trim(), apiKey: apiKey.trim(), password } })
  }
  return <details>
    <summary>Set up Share sync <Icon name="right" /></summary>
    <Form id="connectShare" submit={connect} action="Connect and sync">
      <small>Use your own private project on share.co3.io. Choose a separate password and keep it for other devices. Use the same password if you already have backups here.</small>
      <label>Share project ID<input name="project" autoComplete="off" required /></label>
      <label>Project API key<input name="apiKey" type="password" autoComplete="off" required /></label>
      <label>Share backup password<input name="password" type="password" autoComplete="new-password" minLength={10} placeholder="At least 10 characters" required /></label>
      <label>Confirm backup password<input name="repeat" type="password" autoComplete="new-password" minLength={10} required /></label>
      <small>The API key and password stay in your encrypted browser profile. Connecting saves the first backup or previews existing data before you choose a version.</small>
    </Form>
  </details>
}

function VersionChoice({ cloud, data }) {
  const { config, saved, version, revision, heads, conflict, busy, overlaps } = cloud
  const changes = differences(data, saved)
  function choose(useShare) {
    if (overlaps) {
      if (confirm(`Keep the ${useShare ? 'Share' : 'local'} values for conflicting changes and merge the rest?`)) {
        cloud.run({ config, choice: { revision, saved: useShare ? cloud.remoteChoice : cloud.localChoice } })
      }
      return
    }
    const message = useShare ? 'Replace settings, calendar and archived reports on this device with this version?'
      : 'Save this device as the newest Share version? Other devices will receive it.'
    if (confirm(message)) cloud.run({ config, choice: { revision, ...(useShare && { version, saved }) } })
  }
  return <section className="versionChoice">
    <h3>{!data.share ? 'Backup found' : conflict ? 'Changes on both devices' : 'Review this version'}</h3>
    <p>Share · {timestamp(version.time)} · Version {version.sequence}</p>
    {heads.length > 1 && <small>Multiple copies were saved at the same time. Review them below before choosing.</small>}
    {overlaps ? <><b>Choose which conflicting values to keep</b><ul>{overlaps.map(key => <li key={key}>{key}</li>)}</ul>
      <small>All other changes will be combined.</small></> : changes.length ? <><b>Differences from this device</b><ul>{changes.map(change => <li key={change}>{change}</li>)}</ul></>
      : <small>Settings, calendar, totals and reports match.</small>}
    <small>Your current month, selected dates, amount visibility and credentials stay on this device.</small>
    <div className="row">
      <button className="primary" disabled={busy} onClick={() => choose(true)}>{conflict ? 'Use Share version' : 'Restore this version'}</button>
      {conflict && <button disabled={busy} onClick={() => choose(false)}>Keep this device</button>}
      <button className="plain" disabled={busy} onClick={cloud.cancel}>Cancel</button>
    </div>
  </section>
}

export function ShareBackup({ data, cloud }) {
  const { share } = data
  const { busy, conflict, error, warning, versions, version, config, run } = cloud
  return <div className="shareBackup">
    <div className="row shareHeading">
      <h3>Share sync</h3>
      {share && <button disabled={busy} onClick={() => run()}>Sync now</button>}
    </div>
    <div role="status">{busy ? 'Syncing with Share…' : share ? `Last sync: ${timestamp(share.lastSync)}` : version ? 'Waiting for your choice' : 'Off · Backups stay on this device.'}</div>
    {share ? <small>Last version: {timestamp(share.lastBackup)} · Project {share.project}. New versions are downloaded and decrypted before cleanup. Missing totals for this year and last year load while the calendar is open.</small>
      : !version && <small>Sync changes automatically between devices while Worklog is open and unlocked. Offline edits wait for a connection.</small>}
    <p role="alert">{error || warning}</p>
    {version && <VersionChoice data={data} cloud={cloud} />}
    {!share && !version && <Connect cloud={cloud} />}
    {(share || conflict) && <>
      <details key={conflict ? 'review' : 'history'} open={conflict && cloud.heads?.length > 1}>
        <summary>Version history <small>{versions?.length ?? ''}</small><Icon name="right" /></summary>
        <small>Share keeps the latest {versionLimit} backups. Each includes all saved years. Restoring an older copy creates a new version.</small>
        {!versions && <button disabled={busy} onClick={() => run()}>Load versions</button>}
        <div className="versions">
          {versions?.map(v => <button key={v.id} disabled={busy || version?.id === v.id}
            onClick={() => run({ config, id: v.id })}>
            <span>{timestamp(v.time)}<small>Version {v.sequence} · {Math.ceil(v.size / 1024)} KB{cloud.heads.some(h => h.id === v.id) ? ' · Latest' : ''}</small></span>
            <span>Preview</span>
          </button>)}
        </div>
      </details>
      {share && <button className="plain danger" disabled={busy} onClick={cloud.disconnect}>Disconnect Share</button>}
    </>}
  </div>
}
