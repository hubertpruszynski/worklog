import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { useState, useEffect } from 'react'
import { localDay, monthName } from './month.js'
import { QRCodeSVG } from 'qrcode.react'
import { Form, Icon, timestamp, downloadFile } from './ui.jsx'
import { backup, restore } from './backup.js'
import { deviceLink, setupLifetime } from './device.js'

// Keep each QR module a whole number of pixels wide for camera readers.
function fitCode(svg) {
  if (!svg) return
  const modules = svg.viewBox.baseVal.width
  svg.setAttribute('width', modules * Math.floor(480 / modules))
}

export function DeviceSetup({ data, vault, cloud }) {
  const [link, setLink] = useState('')
  const [status, setStatus] = useState('')
  const [expires, setExpires] = useState(0)
  useEffect(() => {
    if (!link) return
    const timer = setTimeout(() => { setLink(''); setStatus('This code has expired.') }, expires - Date.now())
    return () => clearTimeout(timer)
  }, [link, expires])
  async function copy() {
    try { await navigator.clipboard.writeText(link); setStatus('Link copied.') }
    catch { setStatus('Select the link and copy it manually.') }
  }
  return <details onToggle={e => { if (!e.currentTarget.open) { setLink(''); setStatus('') } }}>
    <summary id="deviceSetup">Set up another device <Icon name="right" /></summary>
    <small>Use your current local password on the other device. Keep this transfer private. It includes encrypted Jira credentials.</small>
    <small>{data.share ? 'Single-use QR and link · valid for 10 minutes. The new device downloads the latest Share backup.' :
      'Connect Share for a single-use QR. Without Share, links can be reused for 10 minutes and exclude history, closing and reports.'}</small>
    {link ? <>
      <strong>{data.share ? 'One use · ' : ''}Expires {timestamp(expires)}</strong>
      {data.share && (link.length <= 2953 ? <div className="setupCode">
        <QRCodeSVG ref={fitCode} value={link} level="L" marginSize={4} title="Scan on your other device to start setup" />
        <small>Scan with your camera, then enter your local password. If Share asks you to sign in, scan again inside Worklog.</small>
      </div> : <small>This profile is too large for a QR code. Copy the encrypted link instead.</small>)}
      <label>Encrypted setup link<Input readOnly value={link} onFocus={e => e.target.select()} /></label>
      <Button onClick={copy}>Copy setup link</Button><small role="status">{status}</small>
    </> : cloud.conflict || cloud.busy ? <small>Finish syncing Share first.</small> :
      <Form action="Create setup link" submit={async () => {
        const end = Date.now() + setupLifetime
        const url = await deviceLink(vault, data, end)
        setStatus(''); setExpires(end); setLink(url)
      }}>{status && <small role="status">{status}</small>}</Form>}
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
