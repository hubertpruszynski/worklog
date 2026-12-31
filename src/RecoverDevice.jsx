import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { setupCode } from './device.js'
import { Form } from './ui.jsx'
import { useLanguage } from './i18n/LanguageProvider.jsx'

function Camera({ receive, stop }) {
  const { t } = useLanguage()
  const video = useRef(null)
  const [message, setMessage] = useState('backup.cameraStarting')
  useEffect(() => {
    let active = true, timer, camera
    async function start() {
      try {
        camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!active) return camera.getTracks().forEach(t => t.stop())
        const view = video.current
        view.srcObject = camera
        await view.play()
        const { default: decode } = await import('jsqr')
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        setMessage('backup.frame')
        function scan() {
          if (!active) return
          const side = Math.min(view.videoWidth, view.videoHeight)
          if (side && view.readyState >= 2) {
            const size = Math.min(side, 1200)
            canvas.width = canvas.height = size
            ctx.drawImage(view, (view.videoWidth - side) / 2, (view.videoHeight - side) / 2, side, side, 0, 0, size, size)
            const result = decode(ctx.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' })
            if (result) {
              const code = setupCode(result.data)
              if (code) return receive(code)
              setMessage('backup.invalidCode')
            }
          }
          timer = setTimeout(scan, 250)
        }
        scan()
      } catch {
        if (active) stop('backup.noCamera')
      }
    }
    start()
    return () => {
      active = false
      clearTimeout(timer)
      camera?.getTracks().forEach(t => t.stop())
    }
  }, [receive, stop])
  return <>
    <video ref={video} playsInline muted aria-label={t('backup.scanner')} />
    <small role="status">{t(message)}</small>
    <Button type="button" onClick={() => stop('')}>{t('backup.stopCamera')}</Button>
  </>
}

export function RecoverDevice({ receive, cancel }) {
  const { t } = useLanguage()
  const [camera, setCamera] = useState('')
  function paste({ link }) {
    const code = setupCode(link)
    if (!code) throw Object.assign(new Error(), { key: 'backup.invalidLink', params: {} })
    receive(code)
  }
  return <section id="gate">
    <div className="intro">
      <h1>{t('backup.thisDevice')}</h1>
      <p>{t('backup.recoveryHelp')}</p>
    </div>
    <div className="paper">
      <Form id="pairDevice" submit={paste} action={t('backup.useLink')}
        secondary={<Button type="button" className="plain" onClick={cancel}>{t('backup.cancelSetup')}</Button>}>
        {camera === true ? <Camera receive={receive} stop={setCamera} /> : <>
          <Button type="button" onClick={() => setCamera(true)}>{t('backup.scan')}</Button>
          {camera && <small role="alert">{t(camera)}</small>}
        </>}
        <label>{t('backup.paste')}
          <Input name="link" type="url" required autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://…" />
        </label>
      </Form>
    </div>
  </section>
}
