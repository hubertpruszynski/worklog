import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { useState } from 'react'
import { localDay, monthName } from './month.js'
import { QRCodeSVG } from 'qrcode.react'
import { Form, Icon, timestamp, downloadFile } from './ui.jsx'
import { backup, restore } from './backup.js'
import { deviceLink } from './device.js'

// Keep each QR module a whole number of pixels wide for camera readers.
function fitCode(svg) {
  if (!svg) return
  const modules = svg.viewBox.baseVal.width
  svg.setAttribute('width', modules * Math.floor(480 / modules))
}

export function DeviceSetup({ data, vault, cloud }) {
  const [link, setLink] = useState('')
  const [status, setStatus] = useState('')
  async function copy() {
    try { await navigator.clipboard.writeText(link); setStatus('Link copied.') }
    catch { setStatus('Select the link and copy it manually.') }
  }
  return <details onToggle={e => { if (!e.currentTarget.open) { setLink(''); setStatus('') } }}>
    <summary id="deviceSetup">Set up another device <Icon name="right" /></summary>
    <small>Open this link on your own device and unlock with your current local password. It contains encrypted credentials, including Jira and any Share connection. Keep the link private. It stays valid with this password.</small>
    <small>{data.share ? 'The new device downloads the latest Share backup.' : 'History, month closing and archived reports require Share or an encrypted backup file.'}</small>
    {link ? <>
      {link.length <= 2953 ? <div className="setupCode">
        <QRCodeSVG ref={fitCode} value={link} level="L" marginSize={4} title="Scan on your other device to start setup" />
        <small>Scan with your camera, then enter your local password. If Share asks you to sign in, scan again inside Worklog.</small>
      </div> : <small>This profile is too large for a QR code. Copy the encrypted link instead.</small>}
      <label>Encrypted setup link<Input readOnly value={link} onFocus={e => e.target.select()} /></label>
      <Button onClick={copy}>Copy setup link</Button><small role="status">{status}</small>
    </> : cloud.conflict || cloud.busy ? <small>Finish syncing Share first.</small> :
      <Form action="Create setup link" submit={async () => setLink(await deviceLink(vault, data))} />}
  </details>
}

export function Backup({ data, commit, close }) {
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
    <label className="issued"><Checkbox checked={importing} onCheckedChange={checked => { setImporting(checked); setPreview(null) }} />Restore from a file instead</label>
      {preview ? <Form id="restore" submit={replace} action="Replace local data" secondary={<Button type="button" onClick={() => setPreview(null)}>Cancel</Button>}>
        <p><b>{preview.name}</b> · {monthName(preview.month)}</p>
        <p>{Object.keys(preview.history).length} months of totals · {Object.keys(preview.marks).length} marked days · {Object.keys(preview.notes).length} notes · {Object.values(preview.issued).filter(Boolean).length} invoices</p>
        <small>{preview.reports ? `Archived reports: ${Object.keys(preview.reports).length}.` : 'Older backup. Existing reports stay on this device.'} Replaces settings, notes, calendar and history. Jira credentials stay local. {data.share && 'Changes will sync to Share.'}</small>
      </Form> : <Form key={String(importing)} id="backup" submit={submit} action={importing ? 'Preview backup' : 'Download backup'}>
        {importing && <label>Backup for this Jira account<Input type="file" name="file" required /></label>}
        <label>{importing ? 'Backup password' : 'New backup password'}<Input type="password" name="password" minLength={10} required autoComplete="off" placeholder="At least 10 characters" /></label>
        {!importing && <label>Confirm backup password<Input type="password" name="repeat" required autoComplete="off" /></label>}
      </Form>}
  </details>
}
