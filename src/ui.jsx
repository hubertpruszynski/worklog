import { Button } from '@/components/ui/button'
import { createContext, useContext, useRef, useState } from 'react'
import { Dialog as Root, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Tabs as TabRoot, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog'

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

export const AmountVisibility = createContext(false)

export function Amount({ cents }) {
  const hidden = useContext(AmountVisibility)
  const text = hidden ? 'Hidden' : (cents / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }) + ' PLN'
  return <span className="amount">{text}</span>
}

export function Tabs({ label, names }) {
  return <TabsList aria-label={label} variant="line">
    {names.map(name => <TabsTrigger value={name} className="plain" key={name} id={`tab-${name.replaceAll(' ', '-')}`}
      aria-controls={`panel-${name.replaceAll(' ', '-')}`}>{name}</TabsTrigger>)}
  </TabsList>
}

export function Panel({ name, active, children, single }) {
  const id = name.replaceAll(' ', '-')
  if (single) return <section id={`panel-${id}`} aria-label={name}>{children}</section>
  return <TabsContent value={name} forceMount hidden={name !== active} id={`panel-${id}`} aria-labelledby={`tab-${id}`} asChild>
    <section>{children}</section>
  </TabsContent>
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

export function Dialog({ view, title, close, children, origin, tools, tabs, page }) {
  const ref = useRef(null)
  const swipe = useRef(null)
  const motion = useRef(null)
  const previous = useRef(document.activeElement)
  const sheet = view === 'commands' && matchMedia('(max-width: 720px)').matches
  const Modal = sheet ? Sheet : Root
  const Content = sheet ? SheetContent : DialogContent
  const Title = sheet ? SheetTitle : DialogTitle
  const prefix = ['news', 'day', 'planner'].includes(view) ? `${view}-` : ''
  function focus(event) {
    event.preventDefault()
    const dialog = ref.current
    if (!dialog) return
    const target = dialog.querySelector('[data-focus]') ?? dialog
    target.focus({ preventScroll: true })
    if (origin?.current) motion.current = expandFrom(dialog, origin.current)
  }
  function dismiss(event) {
    event?.preventDefault()
    const animation = motion.current
    if (!animation) return close()
    if (animation.playbackRate < 0) return
    ref.current.classList.add('closing')
    animation.playbackRate = -1.6
    animation.play()
    animation.onfinish = close
  }
  const body = <div id={`${prefix}content`}>{children}</div>
  const content = tabs ? <TabRoot asChild value={tabs[0]} onValueChange={tabs[1]} orientation={view === 'settings' ? 'vertical' : 'horizontal'}>{body}</TabRoot> : body
  if (page) return <main className="mobilePage" data-view={view} aria-labelledby="pageTitle">
    <div className="row heading">
      <Button className="plain" aria-label="Back" onClick={page}><Icon name="left" /></Button>
      <h1 id="pageTitle" tabIndex={-1}>{title}</h1>
      {tools}
    </div>
    {content}
  </main>
  return <Modal open onOpenChange={open => { if (!open) dismiss() }}>
    <Content showCloseButton={false} asChild {...(sheet && { side: 'bottom' })} aria-describedby={undefined}
      onOpenAutoFocus={focus} onCloseAutoFocus={event => {
        event.preventDefault()
        if (!document.querySelector('[role=dialog]:not([aria-hidden=true])')) previous.current?.focus({ preventScroll: true })
      }}
      onEscapeKeyDown={event => {
        if (document.activeElement?.matches('.settingsSearch:not(:placeholder-shown)')) event.preventDefault()
      }}
      onPointerDownOutside={event => event.preventDefault()}>
    <dialog open tabIndex={-1} id={`${prefix}modal`} ref={ref} data-view={view}>
    <div className="row heading"
      onTouchStart={e => {
        swipe.current = e.touches.length === 1 && !e.target.closest('button,input,select,a') &&
          matchMedia('(max-width: 730px)').matches ? e.touches[0] : null
      }}
      onTouchEnd={e => {
        const from = swipe.current
        swipe.current = null
        const to = e.changedTouches[0]
        if (from && !e.touches.length && to.clientY - from.clientY > Math.max(50, Math.abs(to.clientX - from.clientX) * 2)) dismiss()
      }}>
      <Title>{title}</Title>
      {tools}
      <Button className="plain" aria-label="Close" id={`${prefix}close`} onClick={dismiss}><Icon name="cross" /></Button>
    </div>
    {content}
    </dialog>
    </Content>
  </Modal>
}

export function Confirm({ action, message, children, onConfirm }) {
  return <AlertDialog>
    <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
    <AlertDialogContent className="confirmation">
      <AlertDialogTitle>{action}?</AlertDialogTitle>
      <AlertDialogDescription>{message}</AlertDialogDescription>
      <div className="row">
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction className="primary" onClick={onConfirm}>{action}</AlertDialogAction>
      </div>
    </AlertDialogContent>
  </AlertDialog>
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
    {action && <Button className="primary" disabled={busy}>{busy ? 'Please wait…' : action}</Button>}
    {!busy && secondary}
  </form>
}

export const timestamp = time => new Date(time).toLocaleString('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Warsaw'
})
