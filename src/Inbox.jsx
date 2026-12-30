import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from './ui.jsx'
import { shift } from './month.js'

export function Inbox({ items, today, close, commit, open }) {
  const [filter, setFilter] = useState('All')
  const [error, setError] = useState('')
  async function update(item, patch, follow = false) {
    try {
      await commit(current => ({ inbox: (current.inbox ?? items).map(n => item && n.id !== item.id ? n : { ...n, ...patch }) }))
      if (follow) open(item)
    } catch (e) { setError(e.message) }
  }
  const visible = items.filter(n => filter === 'All' || (filter === 'Unread' ? !n.read : n.until))
  return <Dialog view="inbox" title="Notifications" close={close}>
    <div className="row filters">
      {['All', 'Unread', 'Snoozed'].map(f => <Button aria-pressed={filter === f} key={f} onClick={() => setFilter(f)}>{f}</Button>)}
      <Button className="plain" disabled={!items.some(n => !n.read)} onClick={() => update(null, { read: true })}>Mark all read</Button>
    </div>
    <p role="alert">{error}</p>
    {!visible.length && <p>No {filter === 'All' ? '' : filter.toLowerCase()} notifications.</p>}
    {visible.map(n => <article key={n.id} className="inboxItem" data-unread={!n.read}>
      <small>{n.created} · {n.resolved ? 'Resolved' : n.until ? `Snoozed until ${n.until}` : n.read ? 'Read' : 'Unread'}</small>
      {n.resolved ? <b>{n.title}</b> : <Button className="plain" onClick={() => update(n, { read: true }, true)}>{n.title}</Button>}
      <p>{n.detail}</p>
      {!n.resolved && <div className="row">
        {!n.until && <Button className="plain" onClick={() => update(n, { read: !n.read })}>Mark {n.read ? 'unread' : 'read'}</Button>}
        <Button className="plain" onClick={() => update(n, { until: n.until ? null : shift(today, 1), read: !n.until })}>
          {n.until ? 'Wake now' : 'Snooze until tomorrow'}</Button>
      </div>}
    </article>)}
  </Dialog>
}
