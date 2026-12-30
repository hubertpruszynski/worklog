import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DatePicker } from '@/components/ui/date-picker'
import { useEffect, useRef, useState } from 'react'
import { jira, reviewWorklog, saveWorklog, searchIssues, warsawTime } from './jira.js'
import { duration, shift } from './month.js'
import { compact } from './insights.js'
import { Dialog, Form } from './ui.jsx'

function IssuePicker({ data, ready }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(-1)
  const [result, setResult] = useState(null)
  const [chosen, setChosen] = useState('')
  const query = text.trim()
  const search = ready && open && query.length >= 2
  useEffect(() => {
    if (!search) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const issues = await searchIssues(jira(data, controller.signal), query)
        if (!controller.signal.aborted) setResult({ issues })
      } catch {
        if (!controller.signal.aborted) setResult({ error: 'Search unavailable. Enter the full Jira key.' })
      }
    }, 300)
    return () => { clearTimeout(timer); controller.abort() }
  }, [search, query, data.token, data.address])
  const matches = new Map()
  if (open) {
    const entries = data.snapshot?.entries ?? []
    for (let i = entries.length - 1; i >= 0 && matches.size < 5; i--) {
      const { key, summary } = entries[i]
      if (`${key} ${summary}`.toLowerCase().includes(query.toLowerCase())) matches.set(key, summary)
    }
    for (const [key, summary] of result?.issues ?? []) matches.set(key, summary)
  }
  const items = [...matches].slice(0, 12)
  function choose([key, summary]) {
    setText(key)
    setChosen(summary)
    setIndex(-1)
    setOpen(false)
  }
  function navigate(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      setOpen(false)
      setIndex(-1)
    } else if (e.key === 'Enter' && items[index]) {
      e.preventDefault()
      choose(items[index])
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, index + 1) : index <= 0 ? items.length - 1 : index - 1
      setIndex(next)
      document.getElementById(`issue-${next}`)?.scrollIntoView({ block: 'nearest' })
    }
  }
  return <div className="issuePicker">
    <label>Jira issue<Input data-focus required name="issue" placeholder="Search title or issue key" autoComplete="off"
      role="combobox" aria-autocomplete="list" aria-controls="issueOptions" aria-expanded={!!items.length}
      aria-activedescendant={items[index] ? `issue-${index}` : undefined} value={text} maxLength="100"
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => { setOpen(false); setIndex(-1) }}
      onKeyDown={navigate} onChange={e => {
        setText(e.target.value); setChosen(''); setOpen(true); setIndex(-1)
        if (e.target.value.trim() !== query) setResult(null)
      }} /></label>
    <div className="issueOptions" hidden={!items.length} id="issueOptions" role="listbox" aria-label="Matching Jira issues">
      {items.map(([key, summary], i) => <div key={key} role="option" aria-selected={i === index} id={`issue-${i}`}
        onMouseDown={e => e.preventDefault()} onClick={() => choose([key, summary])}>
        <b>{key}</b><span>{summary}</span>
      </div>)}
    </div>
    <small role="status">{!open ? chosen : !search ? items.length ? 'Recent issues' : 'Type at least two characters to search Jira.'
      : !result ? 'Searching Jira…' : result.error || (items.length ? '' : 'No matches. Try another title or enter the full key.')}</small>
  </div>
}

export function WorklogEditor({ data, date, log, available, close, done }) {
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const controller = useRef(null)
  const ready = available && data.writeWorklogs && date.startsWith(data.month)
  useEffect(() => () => controller.current?.abort(), [data.token, ready])
  const first = `${data.month}-01`
  const initial = log ? duration(log.seconds) + (log.seconds % 60 ? `:${String(log.seconds % 60).padStart(2, '0')}` : '') : ''
  async function review(fields) {
    controller.current = new AbortController()
    const { signal } = controller.current
    const change = await reviewWorklog(data, fields, log, signal)
    if (!signal.aborted) setDraft(change)
  }
  async function confirm() {
    if (!ready || !navigator.onLine) throw new Error('Refresh Jira before saving.')
    setSaving(true)
    controller.current = new AbortController()
    try {
      const id = await saveWorklog(data, draft, controller.current.signal)
      done(draft, id)
    } finally { setSaving(false) }
  }
  const duplicate = draft && !draft.remove && data.snapshot?.entries.some(e => e.id !== log?.id && e.key === draft.key &&
    e.time === draft.time && e.seconds === draft.seconds)
  return <Dialog view="worklog" title={draft?.remove ? 'Delete this worklog?' : draft ? 'Review Jira change' : log ? 'Edit worklog' : 'Log time'}
    close={() => { if (!saving) close() }}>
    {!ready && <p role="alert">Editing is unavailable. Check Settings → Jira and refresh.</p>}
    <div hidden={!!draft}>
      <Form id="editLog" submit={review} action={ready && 'Review change'}
        secondary={ready && log && <Button className="danger" type="button" onClick={() => setDraft({ ...log, log, remove: true })}>Delete worklog</Button>}>
        {log ? <p><b>{log.key}</b> · {log.summary}</p> :
          <IssuePicker data={data} ready={ready && !draft} />}
        <div className="pair">
          <label>Date<DatePicker name="date" min={first} max={shift(first, -1, 1)} defaultValue={date} /></label>
          <label>Start · Warsaw<Input type="time" name="start" required step={log ? 1 : 60} defaultValue={log ? warsawTime(log.time) : ''} /></label>
        </div>
        <label>Duration (hours:minutes)<Input name="duration" required data-focus={log ? '' : undefined}
          defaultValue={initial} placeholder="1:30" maxLength="11" /></label>
        <label>Jira comment (optional)<Textarea name="comment" rows="3" maxLength="32767" defaultValue={log?.comment} /></label>
        <small>Jira comments are visible to other users with access to this worklog.</small>
      </Form>
    </div>
    {draft && <Form id="confirmLog" submit={confirm} action={ready && (draft.remove ? 'Delete from Jira' : log ? 'Update in Jira' : 'Add to Jira')}
      secondary={<Button type="button" onClick={() => setDraft(null)}>Back to edit</Button>}>
      <p><b>{draft.key}</b> · {draft.summary}</p>
      {draft.remove ? <b className="Missing">This permanently deletes the original entry. You cannot undo it.</b> :
        log && <small>Before: {log.date} · {warsawTime(log.time)} · {compact(log.seconds)}</small>}
      <p><b>{draft.date} · {warsawTime(draft.time)} Warsaw · {compact(draft.seconds)}</b></p>
      <p className="logComment" dir="auto">{draft.comment || 'No comment'}</p>
      {log && log.comment !== draft.comment && <small>Replaces the previous comment and its formatting.</small>}
      {duplicate && <b className="Short">A worklog already has this issue, start and duration.</b>}
      {data.closing?.[data.month]?.sent && <b className="Short">This month was submitted. Check your report after saving.</b>}
      <small>This changes Jira directly. The remaining estimate stays the same.</small>
    </Form>}
  </Dialog>
}
