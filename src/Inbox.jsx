import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from './ui.jsx'
import { shift } from './month.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { noticeText } from './notices.js'

export function Inbox({ items, today, close, commit, open }) {
  const language = useLanguage()
  const { t, shortDate, errorText } = language
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState('')
  async function update(item, patch, follow = false) {
    try {
      await commit(current => ({ inbox: (current.inbox ?? items).map(n => item && n.id !== item.id ? n : { ...n, ...patch }) }))
      if (follow) open(item)
    } catch (e) { setError(e) }
  }
  const visible = items.filter(n => filter === 'all' || (filter === 'unread' ? !n.read : n.until))
  return <Dialog view="inbox" title={t('notifications.title')} close={close}>
    <div className="row filters">
      {['all', 'unread', 'snoozed'].map(f => <Button aria-pressed={filter === f} key={f} onClick={() => setFilter(f)}>{t(`notifications.${f}`)}</Button>)}
      <Button className="plain" disabled={!items.some(n => !n.read)} onClick={() => update(null, { read: true })}>{t('notifications.readAll')}</Button>
    </div>
    <p role="alert">{errorText(error)}</p>
    {!visible.length && <p>{t(`notifications.${filter}Empty`)}</p>}
    {visible.map(n => {
      const { title, detail } = noticeText(n, language)
      const status = n.resolved ? t('notifications.resolved') : n.until ? t('notifications.until', { date: shortDate(n.until) })
        : t(n.read ? 'notifications.read' : 'notifications.unread')
      return <article key={n.id} className="inboxItem" data-unread={!n.read}>
        <small>{shortDate(n.created)} · {status}</small>
        {n.resolved ? <b>{title}</b> : <Button className="plain" onClick={() => update(n, { read: true }, true)}>{title}</Button>}
        <p>{detail}</p>
        {!n.resolved && <div className="row">
          {!n.until && <Button className="plain" onClick={() => update(n, { read: !n.read })}>{t(n.read ? 'notifications.markUnread' : 'notifications.markRead')}</Button>}
          <Button className="plain" onClick={() => update(n, { until: n.until ? null : shift(today, 1), read: !n.until })}>
            {t(n.until ? 'notifications.wake' : 'notifications.snooze')}</Button>
        </div>}
      </article>
    })}
  </Dialog>
}
