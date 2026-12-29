import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'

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

export function Tabs({ label, names, active, select }) {
  function navigate(event) {
    const index = names.indexOf(active)
    const next = {
      ArrowLeft: (index + names.length - 1) % names.length,
      ArrowRight: (index + 1) % names.length, Home: 0, End: names.length - 1
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    select(names[next])
    event.currentTarget.children[next].focus()
  }
  return <div role="tablist" aria-label={label} onKeyDown={navigate}>
    {names.map(name => <button type="button" className="plain" key={name} id={`tab-${name.replaceAll(' ', '-')}`} role="tab"
      tabIndex={active === name ? 0 : -1} aria-selected={active === name}
      aria-controls={`panel-${name.replaceAll(' ', '-')}`} onClick={() => select(name)}>{name}</button>)}
  </div>
}

export function Panel({ name, active, children }) {
  const id = name.replaceAll(' ', '-')
  return <section role="tabpanel" hidden={name !== active} id={`panel-${id}`} aria-labelledby={`tab-${id}`}>
    {children}
  </section>
}

function expandFrom(dialog, origin) {
  const options = { easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return dialog.animate({ opacity: [0, 1] }, { ...options, duration: 110 })
  }
  const from = origin.getBoundingClientRect()
  const to = dialog.getBoundingClientRect()
  const x = from.left - to.left + (from.width - to.width) / 2
  const y = from.top - to.top + (from.height - to.height) / 2
  const scale = Math.min(1, from.width / to.width, from.height / to.height)
  return dialog.animate([
    { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${scale})` },
    { opacity: 1, transform: 'none' }
  ], { ...options, duration: 320 })
}

export function Dialog({ view, title, close, children, origin, tools }) {
  const ref = useRef(null)
  const motion = useRef(null)
  const prefix = ['news', 'day', 'planner'].includes(view) ? `${view}-` : ''
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    dialog.querySelector('[data-focus]')?.focus()
    if (origin) motion.current = expandFrom(dialog, origin.current)
    return () => dialog.close()
  }, [origin])
  function dismiss(event) {
    event.preventDefault()
    const animation = motion.current
    if (!animation) return close()
    if (animation.playbackRate < 0) return
    ref.current.classList.add('closing')
    animation.playbackRate = -1.6
    animation.play()
    animation.onfinish = close
  }
  return <dialog id={`${prefix}modal`} ref={ref} data-view={view} aria-labelledby={`${prefix}modalTitle`} onCancel={dismiss}>
    <div className="row heading">
      <h2 id={`${prefix}modalTitle`}>{title}</h2>
      {tools}
      <button className="plain" aria-label="Close" id={`${prefix}close`} onClick={dismiss}><Icon name="cross" /></button>
    </div>
    <div id={`${prefix}content`}>{children}</div>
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
    {action && <button className="primary" disabled={busy}>{busy ? 'Please wait…' : action}</button>}
    {!busy && secondary}
  </form>
}

export const timestamp = time => new Date(time).toLocaleString('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Warsaw'
})
