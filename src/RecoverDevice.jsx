import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { setupCode } from './device.js'
import { Form } from './ui.jsx'

function Camera({ receive, stop }) {
  const video = useRef(null)
  const [message, setMessage] = useState('Starting camera…')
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
        setMessage('Fit the entire QR code in the frame.')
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
              setMessage('Use the QR code from this Worklog’s Backup & sync settings.')
            }
          }
          timer = setTimeout(scan, 250)
        }
        scan()
      } catch {
        if (active) stop('Camera unavailable. Allow camera access or paste the setup link below.')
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
    <video ref={video} playsInline muted aria-label="Setup QR scanner" />
    <small role="status">{message}</small>
    <Button type="button" onClick={() => stop('')}>Stop camera</Button>
  </>
}

export function RecoverDevice({ receive, cancel }) {
  const [camera, setCamera] = useState('')
  function paste({ link }) {
    const code = setupCode(link)
    if (!code) throw new Error('Paste the complete setup link from this Worklog’s Backup & sync settings.')
    receive(code)
  }
  return <section id="gate">
    <div className="intro">
      <h1>Set up this device</h1>
      <p>If Share asked you to sign in, scan the same QR code again here. You only need the local password from your other device.</p>
    </div>
    <div className="paper">
      <Form id="pairDevice" submit={paste} action="Use setup link"
        secondary={<Button type="button" className="plain" onClick={cancel}>Cancel setup</Button>}>
        {camera === true ? <Camera receive={receive} stop={setCamera} /> : <>
          <Button type="button" onClick={() => setCamera(true)}>Scan QR code</Button>
          {camera && <small role="alert">{camera}</small>}
        </>}
        <label>Or paste the encrypted setup link
          <Input name="link" type="url" required autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://…" />
        </label>
      </Form>
    </div>
  </section>
}
