import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useEffect, useState } from 'react'
import { changedSettings, deviceWarning, differences, listDevices, revokeDevice, versionLimit } from './share.js'
import { localDay } from './month.js'
import { NativeSelect } from '@/components/ui/native-select'
import { checkRepeat, Confirm, Form, Icon } from './ui.jsx'
import { useLanguage } from './i18n/LanguageProvider.jsx'

function Connect({ cloud, onDraft }) {
  const { t } = useLanguage()
  useEffect(() => () => onDraft(false), [onDraft])
  function connect({ project, apiKey, password, repeat }) {
    checkRepeat(password, repeat, 'backup.shareMismatch')
    return cloud.run({ config: { project: project.trim(), apiKey: apiKey.trim(), password } })
  }
  return <details onInput={({ target }) => onDraft([...target.form.elements].some(field => field.value))}>
    <summary>{t('backup.setupShare')} <Icon name="right" /></summary>
    <Form id="connectShare" submit={connect} action={t('backup.connect')}>
      <small>{t('backup.connectHelp')}</small>
      <label>{t('backup.project')}<Input name="project" autoComplete="off" required /></label>
      <label>{t('backup.apiKey')}<Input name="apiKey" type="password" autoComplete="off" required /></label>
      <label>{t('backup.sharePassword')}<Input name="password" type="password" autoComplete="new-password" minLength={10} placeholder={t('backup.minimum')} required /></label>
      <label>{t('backup.confirmPassword')}<Input name="repeat" type="password" autoComplete="new-password" minLength={10} required /></label>
      <small>{t('backup.connectPrivacy')}</small>
    </Form>
  </details>
}

function VersionChoice({ cloud, data }) {
  const { t, timestamp, shareChange } = useLanguage()
  const { config, saved, version, revision, localHash, heads, conflict, busy, overlaps } = cloud
  const changes = differences(data, saved)
  const options = !conflict && data.share ? changedSettings(data, saved) : []
  const [field, setField] = useState('')
  const setting = options.find(o => o.key === field)
  function choice(useShare, action) {
    const message = overlaps ? t(useShare ? 'backup.mergeShare' : 'backup.mergeLocal')
      : t(useShare ? 'backup.replaceVersion' : 'backup.publishVersion')
    const values = overlaps ? { saved: useShare ? cloud.remoteChoice : cloud.localChoice } : useShare && { version, saved }
    return <Confirm action={action} message={message} onConfirm={() => cloud.run({ config, choice: { revision, localHash, ...values } })}>
      <Button className={useShare ? 'primary' : ''} disabled={busy}>{action}</Button>
    </Confirm>
  }
  return <section className="versionChoice">
    <h3>{t(!data.share ? 'backup.found' : conflict ? 'backup.conflict' : 'backup.review')}</h3>
    <p>{t('backup.version', { time: timestamp(version.time), sequence: version.sequence })}</p>
    {heads.length > 1 && <small>{t('backup.multiple')}</small>}
    {overlaps || changes.length ? <>
      <b>{t(overlaps ? 'backup.resolve' : 'backup.differences')}</b>
      <ul>{(overlaps || changes).map(key => <li key={key}>{shareChange(key)}</li>)}</ul>
      {overlaps && <small>{t('backup.mergeOthers')}</small>}
    </> : <small>{t('backup.match')}</small>}
    <small>{t('backup.localOnly')}</small>
    {options.length > 0 && <div className="restoreOne">
      <label>{t('backup.oneSetting')}
        <NativeSelect value={field} onChange={event => setField(event.target.value)}>
          <option value="">{t('backup.choose')}</option>
          {options.map(o => <option key={o.key} value={o.key}>{o.value === undefined ? t('backup.remove', { field: shareChange(o.key) }) : shareChange(o.key)}</option>)}
        </NativeSelect>
      </label>
      {setting && <Confirm action={t('backup.restoreSetting')}
        message={t('backup.confirmSetting', { field: shareChange(setting.key), sequence: version.sequence })}
        onConfirm={() => cloud.run({ config, choice: { revision, localHash, saved, setting: field } })}>
        <Button disabled={busy}>{t('backup.restoreSetting')}</Button>
      </Confirm>}
    </div>}
    <div className="row">
      {choice(true, t(conflict ? 'backup.useShare' : 'backup.restoreVersion'))}
      {conflict && choice(false, t('backup.keepLocal'))}
      <Button className="plain" disabled={busy} onClick={cloud.cancel}>{t('common.cancel')}</Button>
    </div>
  </section>
}

function Devices({ data }) {
  const { t, timestamp, deviceName, warningText, errorText } = useLanguage()
  const [status, setStatus] = useState('backup.loading')
  const [devices, setDevices] = useState([])
  async function revoke(id) {
    try {
      await revokeDevice(data.share, data.accountId, id, AbortSignal.timeout(15000))
      setDevices(current => current.map(d => d.id === id ? { ...d, revoked: true } : d))
      setStatus('backup.requestSent')
    } catch (e) { setStatus(e) }
  }
  useEffect(() => {
    const controller = new AbortController()
    listDevices(data.share, data.accountId, controller.signal).then(result => {
      setDevices(result)
      setStatus(result.length ? '' : 'backup.noDevices')
    }).catch(() => { if (!controller.signal.aborted) setStatus('backup.loadFailed') })
    return () => controller.abort()
  }, [data.share, data.accountId])
  return <>
    <small>{t('backup.deviceHelp')}</small>
    <div role="status">{typeof status === 'string' ? status && t(status) : errorText(status)}</div>
    <dl className="checklist">{devices.map(d => <div key={d.id}>
      <dt>{d.id === data.share.deviceId ? t('backup.current', { name: deviceName(d.name) }) : deviceName(d.name)}<small>{timestamp(d.time)}</small>
        <small className="Short">{warningText(deviceWarning(d, localDay()), localDay())}</small></dt>
      <dd>{d.revoked ? t('backup.requested') : d.id !== data.share.deviceId &&
        <Confirm action={t('backup.revoke')} message={t('backup.confirmRevoke', { name: deviceName(d.name) })} onConfirm={() => revoke(d.id)}>
          <Button className="danger">{t('backup.revoke')}</Button>
        </Confirm>}</dd>
    </div>)}</dl>
  </>
}

export function ShareBackup({ data, cloud, onDraft, hidden }) {
  const { t, timestamp, errorText, shareChange, deviceName } = useLanguage()
  const [showDevices, setShowDevices] = useState(false)
  const { share } = data
  const { busy, conflict, error, warning, versions, version, config, run } = cloud
  return <div className="shareBackup" hidden={hidden}>
    <div className="row shareHeading">
      <h3>{t('backup.shareSync')}</h3>
      {share && <Button disabled={busy} onClick={() => run()}>{t('backup.syncNow')}</Button>}
    </div>
    <div role="status">{busy ? t('backup.syncing') : share ? t('backup.lastSync', { time: timestamp(share.lastSync) }) : t(version ? 'backup.waiting' : 'backup.off')}</div>
    {share ? <small>{t('backup.lastVersion', { time: timestamp(share.lastBackup), project: share.project })}</small>
      : !version && <small>{t('backup.autoSync')}</small>}
    <p role="alert">{errorText(error || warning)}</p>
    {share?.checks?.[share.head] && <small>{t('backup.verified', { time: timestamp(share.checks[share.head].checked) })}</small>}
    {share && <details onToggle={e => setShowDevices(e.currentTarget.open)}>
      <summary>{t('backup.devices')} <Icon name="right" /></summary>
      {showDevices && <Devices data={data} />}
    </details>}
    {version && <VersionChoice key={version.id} data={data} cloud={cloud} />}
    {!share && !version && <Connect cloud={cloud} onDraft={onDraft} />}
    {(share || conflict) && <>
      <details key={conflict ? 'review' : 'history'} open={conflict && cloud.heads?.length > 1}>
        <summary>{t('backup.history')} <small>{versions?.length ?? ''}</small><Icon name="right" /></summary>
        <small>{t('backup.retention', { count: versionLimit })}</small>
        {!versions && <Button disabled={busy} onClick={() => run()}>{t('backup.loadVersions')}</Button>}
        <div className="versions">
          {versions?.map(v => <Button key={v.id} disabled={busy || version?.id === v.id}
            onClick={() => run({ config, id: v.id })}>
            <span>{timestamp(v.time)}<small>{t('backup.versionSize', { sequence: v.sequence, size: Math.ceil(v.size / 1024) })}{cloud.heads.some(h => h.id === v.id) && ` · ${t('backup.latest')}`}</small>
              {share?.checks?.[v.id]?.device && <small>{deviceName(share.checks[v.id].device)} · {share.checks[v.id].changes.map(shareChange).join(', ')}</small>}
            </span>
            <span>{t('backup.preview')}</span>
          </Button>)}
        </div>
      </details>
      {share && <Confirm action={t('backup.disconnect')} message={t('backup.confirmDisconnect')} onConfirm={cloud.disconnect}>
        <Button className="plain danger" disabled={busy}>{t('backup.disconnect')}</Button>
      </Confirm>}
    </>}
  </div>
}
