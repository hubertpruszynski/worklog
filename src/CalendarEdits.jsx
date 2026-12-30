import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { useState } from 'react'
import { isSaturdayOff, labels, markLabel, monthName, rangePreview, saturdaySources, shortDate } from './month.js'
import { bookDates, plannedDates, planRange, yearPlans } from './planner.js'
import { Amount, Dialog, Form, Icon, timestamp } from './ui.jsx'
import { LeavePlanner } from './LeavePlanner.jsx'

export function CalendarHistory({ edits, undo, close }) {
  const [count, setCount] = useState(1)
  return <Dialog view="history" title="Calendar history" close={close}>
    {edits?.length ? <Form action={`Undo ${count} change${count > 1 ? 's' : ''}`} submit={async () => { await undo(count); close() }}>
      <small>Select the oldest change to undo. All newer changes will also be undone.</small>
      <div className="editList">
        {edits.map(({ time, changes }, index) => {
          const first = changes[0], last = changes.at(-1)
          const label = first.mark !== first.next ? markLabel(first.next || 'auto') :
            first.planAfter ? 'Planned leave' : first.planBefore ? 'Removed from plan' : 'Private note'
          return <label key={time} className={index < count ? 'included' : ''}>
            <Input type="radio" name="undo" checked={count === index + 1} onChange={() => setCount(index + 1)} />
            <span>{first.date}{changes.length > 1 && ` – ${last.date}`} · {label}
              <small>{timestamp(time)}{first.mark !== first.next && first.noteChanged ? ' · Note changed' : ''}</small>
            </span>
          </label>
        })}
      </div>
    </Form> : <p>No recent calendar changes.</p>}
  </Dialog>
}

export function MarkDays({ data, date, end, today, commit, close, history, confirm, confirmLeave }) {
  const [planning, setPlanning] = useState(false)
  const [from, setFrom] = useState(date)
  const [to, setTo] = useState(end || date)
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
    if (checkPeriod && !approved) throw new Error('Confirm the settlement period first.')
    if (!editingPlan && !preview) throw new Error('Select a valid date range.')
    await commit(current => {
      const notes = { ...current.notes }
      if (note !== undefined) {
        if (note.trim()) notes[from] = note.trim()
        else delete notes[from]
      }
      const noteChanged = notes[from] !== current.notes?.[from]
      if (editingPlan) {
        const fresh = planRange(current, from, to, today, schedule === 'remove')
        if (fresh.join() !== dates.join()) throw new Error('The plan changed. Review these dates again.')
        if (!dates.length && !noteChanged) throw new Error('No matching dates to change.')
        return bookDates(current, current.marks, notes, dates, schedule === 'plan')
      }
      if (!preview.count && (plannedOnly || !noteChanged)) throw new Error(plannedOnly ? 'Choose dates with planned leave.' : 'Choose a working day.')
      const fresh = rangePreview(current, from, to, schedule, plannedOnly ? plannedDates(yearPlans(current)) : null)
      if (JSON.stringify(fresh) !== JSON.stringify(preview)) throw new Error('The calendar changed. Review these dates again.')
      return bookDates(current, fresh.marks, notes)
    })
    close()
  }
  return <Dialog view="mark" title={confirm ? 'Confirm leave' : 'Mark days'} close={close}>
    {!confirm && <Button className="planLink" onClick={() => setPlanning(true)}><Icon name="calendar" />Plan leave<Icon name="right" /></Button>}
    {!confirm && data.edits?.length > 0 && <Button className="plain historyLink" onClick={history}>Calendar history <Icon name="right" /></Button>}
    {planning && <LeavePlanner data={data} today={today} commit={commit} close={() => setPlanning(false)} done={close} confirmLeave={confirmLeave} />}
    <Form submit={apply} action={plannedOnly ? `Confirm ${labels[schedule].toLowerCase()}` : schedule === 'remove' ? 'Remove from plan' : schedule === 'plan' ? 'Save plan' : 'Save days'}>
      <div className="pair">
        <label>From<DatePicker disabled={isSaturdayOff(schedule)} value={from} onValueChange={changeStart} /></label>
        <label>Through<DatePicker min={from} disabled={isSaturdayOff(schedule)} value={to} onValueChange={setTo} /></label>
      </div>
      <label>Schedule
        <NativeSelect name="kind" value={schedule} onChange={event => setSchedule(event.target.value)}>
          {saturdays.map(({ date }) => <option key={date} value={`sat:${date}`}>{markLabel(`sat:${date}`)}</option>)}
          {!confirm && <option value="plan">Planned leave</option>}
          {!confirm && <option value="remove">Remove from plan</option>}
          {Object.entries(labels).filter(([key]) => !confirm || ['paid', 'unpaid'].includes(key)).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </NativeSelect>
      </label>
      {source && <small>{shortDate(from)} off for {source.holiday} · {shortDate(source.date)}, {source.date.slice(0, 4)}.
        {plannedOff && ` Replaces the planned day off on ${shortDate(plannedOff)}.`}</small>}
      {checkPeriod && <label key={schedule} className="issued Short"><Checkbox name="approved" required />
        I confirmed both dates are in the same settlement period.</label>}
      {leave && hasPlan && !confirm && <label className="issued"><Checkbox checked={only} onCheckedChange={checked => setOnly(checked)} />Only confirm planned leave in this range</label>}
      {editingPlan && <section className="impact" aria-live="polite">
        <b>{dates.length} {dates.length === 1 ? 'day' : 'days'} to {schedule === 'plan' ? 'add to' : 'remove from'} the year plan</b>
        <small>{schedule === 'plan' && 'Only new, available working days from today onward. '}Hours, leave balance and pay stay the same.</small>
      </section>}
      {schedule === 'lieu' && <small>For example, take Monday off after working Saturday. This reduces required hours without using paid leave or reducing B2B pay.</small>}
      {from === to && <label>Private note (optional)<Input key={from} name="note" maxLength="1000" defaultValue={data.notes?.[from]} /></label>}
      {preview && <section className="impact" aria-live="polite">
        <b>{preview.count} day{preview.count === 1 ? '' : 's'} selected</b>
        {plannedOnly ? <small>Only planned leave will be confirmed. Other dates stay unchanged.</small> :
          ['paid','unpaid','lieu'].includes(schedule) && <small>Leave skips weekends and public holidays ({preview.skipped} skipped).</small>}
        {preview.impacts.map(({ month, hours, b2b, amount, delta }) => <p key={month}>{monthName(month)}: {hours ? `${Math.abs(hours)} h ${hours < 0 ? 'less' : 'more'} required` : 'No change to hours'}
          {b2b && <> · Net {amount == null ? '—' : <Amount cents={amount} />}{!!delta && <> ({delta < 0 ? 'down' : 'up'} <Amount cents={Math.abs(delta)} />)</>}</>}
          {data.closing?.[month]?.sent && <small className="Short">This month was submitted. Check the impact on your report.</small>}
        </p>)}
        {preview.allowances.map(({ year, used, left }) => <p key={year} className={left < 0 ? 'danger' : ''}>{year}: {used} paid days used or planned
          {left != null && (left < 0 ? ` · ${-left} over allowance` : ` · ${left} left`)}</p>)}
      </section>}
      {!editingPlan && !plannedOnly && <small>Replaces existing marks. Choose “Use calendar” to reset. For a note only, keep the current schedule or choose “Use calendar” on an unmarked day.</small>}
    </Form>
  </Dialog>
}
