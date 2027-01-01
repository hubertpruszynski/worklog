import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { useState, useEffect } from 'react'
import { localDay } from './month.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { QRCodeSVG } from 'qrcode.react'
import { checkRepeat, Form, Icon, downloadFile } from './ui.jsx'
import { backup, restore } from './backup.js'
import { profileState, totalsState } from './share.js'
import { problem } from './problem.js'
import { deviceLink, setupLifetime } from './device.js'

// Keep each QR module a whole number of pixels wide for camera readers.
function fitCode(svg) {
  if (!svg) return
  const modules = svg.viewBox.baseVal.width
  svg.setAttribute('width', modules * Math.floor(480 / modules))
}

export function DeviceSetup({ data, vault, cloud }) {
  const { t, timestamp } = useLanguage()
  const [link, setLink] = useState('')
  const [status, setStatus] = useState('')
  const [expires, setExpires] = useState(0)
  useEffect(() => {
    if (!link) return
    const timer = setTimeout(() => { setLink(''); setStatus('backup.expired') }, expires - Date.now())
    return () => clearTimeout(timer)
  }, [link, expires])
  async function copy() {
    try { await navigator.clipboard.writeText(link); setStatus('backup.copied') }
    catch { setStatus('backup.copyManually') }
  }
  return <details onToggle={e => { if (!e.currentTarget.open) { setLink(''); setStatus('') } }}>
    <summary id="deviceSetup">{t('backup.otherDevice')} <Icon name="right" /></summary>
    <small>{t('backup.privateTransfer')}</small>
    <small>{t(data.share ? 'backup.singleUse' : 'backup.reusable')}</small>
    {link ? <>
      <strong>{t(data.share ? 'backup.singleExpiry' : 'backup.expiry', { time: timestamp(expires) })}</strong>
      {data.share && (link.length <= 2953 ? <div className="setupCode">
        <QRCodeSVG ref={fitCode} value={link} level="L" marginSize={4} title={t('backup.qrTitle')} />
        <small>{t('backup.scanHelp')}</small>
      </div> : <small>{t('backup.tooLarge')}</small>)}
      <label>{t('backup.setupLink')}<Input readOnly value={link} onFocus={e => e.target.select()} /></label>
      <Button onClick={copy}>{t('backup.copyLink')}</Button><small role="status">{status && t(status)}</small>
    </> : cloud.conflict || cloud.busy ? <small>{t('backup.finishSync')}</small> :
      <Form action={t('backup.createLink')} submit={async () => {
        const end = Date.now() + setupLifetime
        const url = await deviceLink(vault, data, end)
        setStatus(''); setExpires(end); setLink(url)
      }}>{status && <small role="status">{t(status)}</small>}</Form>}
  </details>
}

export function Backup({ data, commit, close }) {
  const { t, timestamp, monthName } = useLanguage()
  const [importing, setImporting] = useState(false)
  const [review, setReview] = useState(null)
  const preview = review?.saved
  async function submit({ file, password, repeat }) {
    if (!importing) {
      checkRepeat(password, repeat, 'backup.passwordMismatch')
      downloadFile(`worklog-${localDay()}.backup`, await backup(data, password))
      await commit({ lastBackup: Date.now() })
      return
    }
    const saved = await restore(file, password, data.accountId)
    setReview({ saved, profile: profileState(data), totals: totalsState(data.history), hideAmounts: !!data.hideAmounts })
  }
  async function replace() {
    await commit(current => {
      if (profileState(current) !== review.profile || totalsState(current.history) !== review.totals ||
          !!current.hideAmounts !== review.hideAmounts) {
        throw problem('restoreChanged')
      }
      return { ...preview, snapshot: null, cache: [], undo: null, edits: [] }
    })
    close()
  }
  return <details>
    <summary>{t('backup.file')} <Icon name="right" /></summary>
    <small>{t('backup.fileHelp', { time: data.lastBackup ? timestamp(data.lastBackup) : t('backup.never') })}</small>
    <label className="issued"><Checkbox checked={importing} onCheckedChange={checked => { setImporting(checked); setReview(null) }} />{t('backup.import')}</label>
      {preview ? <Form id="restore" submit={replace} action={t('backup.replace')} secondary={<Button type="button" onClick={() => setReview(null)}>{t('common.cancel')}</Button>}>
        <p><b>{preview.name}</b> · {monthName(preview.month)}</p>
        <p>{[
          t('backup.months', { count: Object.keys(preview.history).length }),
          t('backup.markedDays', { count: Object.keys(preview.marks).length }),
          t('backup.notes', { count: Object.keys(preview.notes).length }),
          t('backup.invoices', { count: Object.values(preview.issued).filter(Boolean).length })
        ].join(' · ')}</p>
        <small>{preview.reports ? t('backup.archived', { count: Object.keys(preview.reports).length }) : t('backup.legacy')} {t('backup.replaceHelp')} {data.share && t('backup.syncChanges')}</small>
      </Form> : <Form key={String(importing)} id="backup" submit={submit} action={t(importing ? 'backup.previewFile' : 'backup.download')}>
        {importing && <label>{t('backup.accountFile')}<Input type="file" name="file" required /></label>}
        <label>{t(importing ? 'backup.password' : 'backup.newPassword')}<Input type="password" name="password" minLength={10} required autoComplete="off" placeholder={t('backup.minimum')} /></label>
        {!importing && <label>{t('backup.confirmPassword')}<Input type="password" name="repeat" required autoComplete="off" /></label>}
      </Form>}
  </details>
}
