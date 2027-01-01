import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { useState } from 'react'
import { isSaturdayOff, rangePreview, saturdaySources } from './month.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { bookDates, plannedDates, planRange, yearPlans } from './planner.js'
import { Amount, Dialog, Form, Icon } from './ui.jsx'
import { LeavePlanner } from './LeavePlanner.jsx'

const validationError = key => Object.assign(new Error(), { key, params: {} })

export function CalendarHistory({ edits, undo, close }) {
  const { t, markLabel, spanLabel, timestamp } = useLanguage()
  const [count, setCount] = useState(1)
  return <Dialog view="history" title={t('calendar.history')} close={close}>
    {edits?.length ? <Form action={t('calendar.undo', { count })} submit={async () => { await undo(count); close() }}>
      <small>{t('calendar.undoHint')}</small>
      <div className="editList">
        {edits.map(({ time, changes }, index) => {
          const first = changes[0], last = changes.at(-1)
          const label = first.mark !== first.next ? markLabel(first.next || 'auto') :
            t(first.planAfter ? 'calendar.plannedLeave' : first.planBefore ? 'calendar.removed' : 'calendar.note')
          return <label key={time} className={index < count ? 'included' : ''}>
            <Input type="radio" name="undo" checked={count === index + 1} onChange={() => setCount(index + 1)} />
            <span>{spanLabel(first.date, last.date)} · {label}
              <small>{timestamp(time)}{first.mark !== first.next && first.noteChanged && ` · ${t('calendar.noteChanged')}`}</small>
            </span>
          </label>
        })}
      </div>
    </Form> : <p>{t('calendar.noChanges')}</p>}
  </Dialog>
}

export function MarkDays({ data, date, end, today, commit, close, history, confirm, confirmLeave }) {
  const { t, labels, markLabel, monthName, shortDate, spanLabel, holidayName, compact } = useLanguage()
  const [planning, setPlanning] = useState(false)
  const [from, setFrom] = useState(date)
  const [to, setTo] = useState(end || date)
  const [original] = useState(() => ({ marks: data.marks, notes: data.notes }))
  const [draftNotes, setDraftNotes] = useState({})
  const plans = yearPlans(data)
  const planned = plannedDates(plans)
  const [schedule, setSchedule] = useState(end ? 'paid' : data.marks[date] || (planned.has(date) ? 'plan' : 'auto'))
  const [only, setOnly] = useState(true)
  const hasPlan = [...planned].some(d => d >= from && d <= to)
  const leave = schedule === 'paid' || schedule === 'unpaid'
  const plannedOnly = confirm || (leave && hasPlan && only)
  const editingPlan = schedule === 'plan' || schedule === 'remove'
  const saturdays = !confirm && from === to ? saturdaySources(data.marks, from) : []
  const source = saturdays.find(d => `sat:${d.date}` === schedule)
  const checkPeriod = source && !source.date.startsWith(from.slice(0, 7)) && data.marks[from] !== schedule
  const plannedOff = source && Object.values(plans).flatMap(plan => Object.entries(plan.off ?? {}))
    .find(([date, kind]) => kind === schedule && date !== from)?.[0]
  const dates = editingPlan && from && to >= from ? planRange(data, from, to, today, schedule === 'remove') : []
  const preview = editingPlan ? null : rangePreview(data, from, to, schedule, plannedOnly ? planned : null)
  function changeStart(start) {
    if (to < start || to === from) setTo(start)
    setFrom(start)
  }
  async function apply({ note, approved }) {
    if (checkPeriod && !approved) throw validationError('calendar.confirmPeriod')
    if (!editingPlan && !preview) throw validationError('calendar.invalidRange')
    await commit(current => {
      // Broadcasts refresh the preview, but not the schedule or note being edited.
      const affected = new Set([...Object.keys(original.marks), ...Object.keys(current.marks)])
      for (const day of affected) {
        if (day >= from && day <= to && original.marks[day] !== current.marks[day])
          throw validationError('calendar.calendarChanged')
      }
      const notes = { ...current.notes }
      if (note !== undefined) {
        const previous = draftNotes[from] === undefined ? data.notes : original.notes
        if (previous?.[from] !== notes[from])
          throw validationError('calendar.calendarChanged')
        if (note.trim()) notes[from] = note.trim()
        else delete notes[from]
      }
      const noteChanged = notes[from] !== current.notes?.[from]
      if (editingPlan) {
        const fresh = planRange(current, from, to, today, schedule === 'remove')
        if (fresh.join() !== dates.join()) throw validationError('calendar.planChanged')
        if (!dates.length && !noteChanged) throw validationError('calendar.noDates')
        return bookDates(current, current.marks, notes, dates, schedule === 'plan')
      }
      if (!preview.count && (plannedOnly || !noteChanged)) throw validationError(plannedOnly ? 'calendar.choosePlan' : 'calendar.chooseWorkday')
      const fresh = rangePreview(current, from, to, schedule, plannedOnly ? plannedDates(yearPlans(current)) : null)
      if (JSON.stringify(fresh) !== JSON.stringify(preview)) throw validationError('calendar.calendarChanged')
      return bookDates(current, fresh.marks, notes)
    })
    close()
  }
  const action = plannedOnly ? (schedule === 'paid' ? 'calendar.confirmPaid' : 'calendar.confirmUnpaid')
    : schedule === 'remove' ? 'calendar.remove' : schedule === 'plan' ? 'calendar.savePlan' : 'calendar.saveDays'
  return <Dialog view="mark" title={t(confirm ? 'calendar.confirmLeave' : 'calendar.markDays')} close={close}>
    {!confirm && <Button className="planLink" onClick={() => setPlanning(true)}><Icon name="calendar" />{t('calendar.planLeave')}<Icon name="right" /></Button>}
    {!confirm && data.edits?.length > 0 && <Button className="plain historyLink" onClick={history}>{t('calendar.history')} <Icon name="right" /></Button>}
    {planning && <LeavePlanner data={data} today={today} commit={commit} close={() => setPlanning(false)} done={close} confirmLeave={confirmLeave} />}
    <Form submit={apply} action={t(action)}>
      <div className="pair">
        <label>{t('calendar.from')}<DatePicker disabled={isSaturdayOff(schedule)} value={from} onValueChange={changeStart} /></label>
        <label>{t('calendar.through')}<DatePicker min={from} disabled={isSaturdayOff(schedule)} value={to} onValueChange={setTo} /></label>
      </div>
      <label>{t('calendar.schedule')}
        <NativeSelect name="kind" value={schedule} onChange={event => setSchedule(event.target.value)}>
          {saturdays.map(({ date }) => <option key={date} value={`sat:${date}`}>{markLabel(`sat:${date}`)}</option>)}
          {!confirm && <option value="plan">{t('calendar.plannedLeave')}</option>}
          {!confirm && <option value="remove">{t('calendar.remove')}</option>}
          {Object.entries(labels).filter(([key]) => !confirm || ['paid', 'unpaid'].includes(key)).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </NativeSelect>
      </label>
      {source && <small>{t('calendar.dayInLieu', { date: shortDate(from), holiday: holidayName(source.holiday), source: spanLabel(source.date, source.date) })}
        {plannedOff && ` ${t('calendar.replaces', { date: shortDate(plannedOff) })}`}</small>}
      {checkPeriod && <label key={schedule} className="issued Short"><Checkbox name="approved" required />
        {t('calendar.periodApproved')}</label>}
      {leave && hasPlan && !confirm && <label className="issued"><Checkbox checked={only} onCheckedChange={checked => setOnly(checked)} />{t('calendar.onlyPlanned')}</label>}
      {editingPlan && <section className="impact" aria-live="polite">
        <b>{t(schedule === 'plan' ? 'calendar.addDays' : 'calendar.removeDays', { count: dates.length })}</b>
        <small>{schedule === 'plan' && `${t('calendar.availableDays')} `}{t('calendar.planImpact')}</small>
      </section>}
      {schedule === 'lieu' && <small>{t('calendar.lieuHint')}</small>}
      {from === to && <label>{t('calendar.optionalNote')}
        <Input name="note" maxLength="1000" value={draftNotes[from] ?? data.notes?.[from] ?? ''}
          onChange={event => setDraftNotes({ ...draftNotes, [from]: event.target.value })} />
      </label>}
      {preview && <section className="impact" aria-live="polite">
        <b>{t('calendar.selected', { count: preview.count })}</b>
        {plannedOnly ? <small>{t('calendar.confirmImpact')}</small> :
          ['paid','unpaid','lieu'].includes(schedule) && <small>{t('calendar.skipped', { count: preview.skipped })}</small>}
        {preview.impacts.map(({ month, hours, b2b, amount, delta }) => <p key={month}>{monthName(month)}: {hours ? t(hours < 0 ? 'calendar.less' : 'calendar.moreHours', { time: compact(Math.abs(hours) * 3600) }) : t('calendar.sameHours')}
          {b2b && <> · {t('calendar.net')} {amount == null ? '—' : <Amount cents={amount} />}{!!delta && <> ({t(delta < 0 ? 'calendar.down' : 'calendar.up')} <Amount cents={Math.abs(delta)} />)</>}</>}
          {data.closing?.[month]?.sent && <small className="Short">{t('calendar.submitted')}</small>}
        </p>)}
        {preview.allowances.map(({ year, used, left }) => <p key={year} className={left < 0 ? 'danger' : ''}>{year}: {t('calendar.used', { count: used })}
          {left != null && ` · ${t(left < 0 ? 'calendar.over' : 'calendar.left', { count: Math.abs(left) })}`}</p>)}
      </section>}
      {!editingPlan && !plannedOnly && <small>{t('calendar.resetHint', { auto: labels.auto })}</small>}
    </Form>
  </Dialog>
}
