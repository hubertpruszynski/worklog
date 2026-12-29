import { createContext, useContext, useEffect, useRef, useState } from 'react'

export function downloadFile(name, blob) {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

export function Icon({ name }) {
  return <svg aria-hidden="true"><use href={`#${name}`} /></svg>
}

export const AmountVisibility = createContext(null)

export function Amount({ cents }) {
  const { hidden, toggle } = useContext(AmountVisibility)
  const action = hidden ? 'Show all amounts' : 'Hide all amounts'
  const text = hidden ? 'Hidden' : (cents / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }) + ' PLN'
  return <button type="button" className="plain amount" onClick={toggle} title={action} aria-label={`${text}. ${action}`}>
    <Icon name={hidden ? 'eye-off' : 'eye'} /><span>{text}</span>
  </button>
}

export function Dialog({ view, title, close, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog id="modal" ref={ref} data-view={view} aria-labelledby="modalTitle" onCancel={close}>
    <div className="row heading">
      <h2 id="modalTitle">{title}</h2>
      <button className="plain" aria-label="Close" id="close" onClick={close}><Icon name="cross" /></button>
    </div>
    <div id="content">{children}</div>
  </dialog>
}

export function Form({ id, submit, action, children, secondary }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function send(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await submit(Object.fromEntries(new FormData(event.currentTarget)))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return <form id={id} onSubmit={send}>
    {children}
    <p role="alert">{error}</p>
    <button className="primary" disabled={busy}>{busy ? 'Please wait…' : action}</button>
    {!busy && secondary}
  </form>
}

export const timestamp = time => new Date(time).toLocaleString('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Warsaw'
})
