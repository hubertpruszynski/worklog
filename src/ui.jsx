import { Button } from '@/components/ui/button'
import { createContext, useContext, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLanguage } from './i18n/LanguageProvider.jsx'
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
  const { t, amount } = useLanguage()
  const text = hidden ? t('common.hidden') : amount(cents)
  return <span className="amount">{text}</span>
}

export function Tabs({ label, names }) {
  const { tabLabel } = useLanguage()
  return <TabsList aria-label={label} variant="line">
    {names.map(name => <TabsTrigger value={name} className="plain" key={name} id={`tab-${name.replaceAll(' ', '-')}`}
      aria-controls={`panel-${name.replaceAll(' ', '-')}`}>{tabLabel(name)}</TabsTrigger>)}
  </TabsList>
}

export function Panel({ name, active, children, single }) {
  const { tabLabel } = useLanguage()
  const id = name.replaceAll(' ', '-')
  if (single) return <section id={`panel-${id}`} aria-label={tabLabel(name)}>{children}</section>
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
  const { t, tabLabel } = useLanguage()
  const ref = useRef(null)
  const swipe = useRef(null)
  const motion = useRef(null)
  const previous = useRef(document.activeElement)
  const sheet = view === 'commands' && matchMedia('(max-width: 720px)').matches
  const Modal = sheet ? Sheet : Root
  const Content = sheet ? SheetContent : DialogContent
  const Title = sheet ? SheetTitle : DialogTitle
  const prefix = ['news', 'day', 'planner', 'commands'].includes(view) ? `${view}-` : ''
  function focus(event) {
    event.preventDefault()
    const dialog = ref.current
    if (!dialog) return
    const target = dialog.querySelector('[data-focus]') ?? dialog
    target.focus({ preventScroll: true })
    if (origin?.current) motion.current = expandFrom(dialog, origin.current)
  }
  function restoreFocus(event) {
    event.preventDefault()
    // A replacement dialog or search field may already have taken focus.
    if (document.activeElement !== document.body) return
    const parent = document.querySelector('dialog[open]:not([aria-hidden=true])')
    const opener = previous.current
    if (parent && !parent.contains(opener)) return parent.focus({ preventScroll: true })
    // Quick actions may have been replaced by the dialog that just closed.
    if (!opener?.isConnected || opener.matches('#days button.day')) {
      const active = document.querySelector('#days button[aria-pressed=true]')
      active?.focus({ preventScroll: true })
      active?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    } else if (!opener.closest('[inert]')) {
      opener.focus({ preventScroll: true })
    }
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
      <Button className="plain" aria-label={t('common.back')} onClick={page}><Icon name="left" /></Button>
      <h1 id="pageTitle" tabIndex={-1}>{title}</h1>
      {tools}
    </div>
    {tabs && view !== 'settings' && <h2 className="sr">{tabLabel(tabs[0])}</h2>}
    {content}
  </main>
  return <Modal open onOpenChange={open => { if (!open) dismiss() }}>
    <Content showCloseButton={false} asChild {...(sheet && { side: 'bottom' })} aria-describedby={undefined}
      onOpenAutoFocus={focus} onCloseAutoFocus={restoreFocus}
      onEscapeKeyDown={event => {
        if (document.activeElement?.matches('.settingsSearch:not(:placeholder-shown), input[aria-controls=issueOptions][aria-expanded=true]')) event.preventDefault()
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
      <Button className="plain" aria-label={t('common.close')} id={`${prefix}close`} onClick={dismiss}><Icon name="cross" /></Button>
    </div>
    {content}
    </dialog>
    </Content>
  </Modal>
}

export function Confirm({ action, message, children, onConfirm, onCancel }) {
  const { t } = useLanguage()
  return <AlertDialog defaultOpen={!children} onOpenChange={open => { if (!open) onCancel?.() }}>
    {children && <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>}
    <AlertDialogContent className="confirmation">
      <AlertDialogTitle>{action}?</AlertDialogTitle>
      <AlertDialogDescription>{message}</AlertDialogDescription>
      <div className="row">
        <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
        <AlertDialogAction className="primary" onClick={onConfirm}>{action}</AlertDialogAction>
      </div>
    </AlertDialogContent>
  </AlertDialog>
}
export function checkRepeat(password, repeat, key) {
  if (password !== repeat) throw Object.assign(new Error(), {
    key, params: {}, field: 'repeat', resolved: fields => fields.password === fields.repeat
  })
}

export function Form({ id, submit, action, children, secondary, actionsRef, lockFields = !!actionsRef }) {
  const { errorText, t } = useLanguage()
  const messageId = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState(null)
  const alert = useRef(null)
  useLayoutEffect(() => {
    if (!busy && error) (invalid ?? alert.current)?.focus()
  }, [busy, invalid, error])
  function clearInvalid() {
    if (!invalid) return
    invalid.removeAttribute('aria-invalid')
    invalid.removeAttribute('aria-errormessage')
    setInvalid(null)
    setError('')
  }
  function showInvalid(field, error) {
    const details = field.closest('details')
    if (details) details.open = true
    // Radix validates a hidden input, but the visible checkbox owns focus and feedback.
    if (field.type === 'checkbox') field = field.closest('label')?.querySelector('[role=checkbox]') ?? field
    setInvalid(field)
    field.setAttribute('aria-invalid', 'true')
    field.setAttribute('aria-errormessage', messageId)
    setError(error)
  }
  async function send(event) {
    event.preventDefault()
    if (busy || (actionsRef && !action)) return
    clearInvalid()
    const form = event.currentTarget
    const field = form.querySelector('input:invalid, select:invalid, textarea:invalid')
    if (field) {
      field.checkValidity() // Reveal the tab containing the first invalid control.
      const v = field.validity
      const key = field.type === 'checkbox' ? 'requiredCheckbox' : v.valueMissing ? 'required' :
        v.rangeUnderflow ? 'minimum' : v.rangeOverflow ? 'maximum' :
        v.tooShort ? 'minLength' : v.typeMismatch && ['email', 'url'].includes(field.type) ? field.type : 'invalid'
      return showInvalid(field, { key: `common.${key}`, params: { min: v.tooShort ? field.minLength : field.min, max: field.max } })
    }
    setBusy(true)
    setError('')
    try {
      await submit(Object.fromEntries(new FormData(form)))
    } catch (e) {
      const control = e.field && form.elements.namedItem(e.field)
      if (control) showInvalid(control, e)
      else setError(e)
    } finally {
      setBusy(false)
    }
  }
  const message = <span id={messageId} ref={alert} tabIndex={-1} role="alert">{errorText(error)}</span>
  const label = invalid?.closest('label')
  const actions = <>
    {!label && error && message}
    {!busy && actionsRef && secondary}
    {action && <Button form={actionsRef ? id : undefined} className="primary" disabled={busy}>{busy ? t('common.wait') : action}</Button>}
    {!busy && !actionsRef && secondary}
  </>
  return <form id={id} noValidate onInput={({ currentTarget, target }) => {
    if (!invalid) return
    if (error.resolved) {
      if (error.resolved(Object.fromEntries(new FormData(currentTarget)))) clearInvalid()
    } else if (error.clearOn?.includes(target.name) || (target === invalid && target.validity.valid)) clearInvalid()
  }} onChange={({ target }) => {
    if ((target.tagName === 'SELECT' && target === invalid && target.validity.valid) ||
      (target.type === 'checkbox' && target.checked && target.name === invalid?.dataset.field)) clearInvalid()
  }} onSubmit={send}>
    {lockFields ? <fieldset disabled={busy}>{children}</fieldset> : children}
    {label && createPortal(message, label)}
    {actionsRef?.current ? createPortal(actions, actionsRef.current) : actions}
  </form>
}
