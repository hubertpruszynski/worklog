import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DatePicker } from '@/components/ui/date-picker'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { leaveBalance, monthName, shortDate } from './month.js'
import { compact, balance } from './insights.js'
import { highlights, transferLeave } from './recap.js'
import { Form, Icon } from './ui.jsx'

function Transfer({ data, year, commit }) {
  const next = year + 1
  const { left } = leaveBalance(data.marks, data.allowances, year)
  const existing = data.carryover?.[next]
  const [draft, setDraft] = useState()
  const [saved, setSaved] = useState(false)
  if (left == null) return <small>Set the {year} allowance in Profile to check unused leave.</small>
  if (left <= 0) return <p>No unused paid leave to carry over.</p>
  if (saved) return <p role="status">Saved. The {next} allowance includes {existing?.days} carried days.</p>
  function preview({ days, base, deadline }) {
    transferLeave(data, year, +days, +base, deadline)
    setDraft({ days: +days, base: +base, deadline })
  }
  async function apply() {
    await commit(current => {
      if (current.allowances?.[next] !== data.allowances?.[next] || current.carryover?.[next]?.days !== existing?.days ||
          current.carryover?.[next]?.deadline !== existing?.deadline)
        throw new Error('Your allowance changed. Check it before continuing.')
      return transferLeave(current, year, draft.days, draft.base, draft.deadline)
    })
    setSaved(true)
  }
  return <details className="transfer">
    <summary>{left} unused · Carry leave into {next}<Icon name="right" /></summary>
    {!draft ? <Form submit={preview} action="Review transfer">
      <small>Check your entitlement first. Use the new year’s allowance without carried days.</small>
      <div className="pair">
        <label>Carry over<Input required type="number" min="1" max={left} name="days" defaultValue={left} /></label>
        <label>New days in {next}<Input required type="number" min="0" max="366" name="base"
          defaultValue={data.allowances?.[next] == null ? '' : data.allowances[next] - (existing?.days ?? 0)} /></label>
      </div>
      <label>Use carried days by<DatePicker name="deadline" min={`${next}-01-01`} max={`${next}-12-31`}
        defaultValue={existing?.deadline ?? `${next}-09-30`} /></label>
    </Form> : <Form submit={apply} action={`Save ${next} allowance`} secondary={<Button type="button" onClick={() => setDraft(null)}>Back</Button>}>
      <p>{draft.base} new + {draft.days} carried = <b>{draft.base + draft.days} days</b>. Use carried days by {draft.deadline}.</p>
      {data.allowances?.[next] != null && <small>Replaces the current total of {data.allowances[next]}, including {existing?.days ?? 0} carried days.</small>}
    </Form>}
  </details>
}

export function Recap({ year, data, annual, previous, snapshots, commit, disabled, syncHistory, printReady, print, months }) {
  const [step, setStep] = useState(0)
  const { totals, rows, weekends, projects } = annual
  const complete = totals.complete === 12 && rows.every(r => !r.saved?.stale)
  const compared = complete && previous?.totals.complete === 12 && previous.rows.every(r => !r.saved?.stale)
  const detailed = snapshots.every(Boolean)
  const { busiest, longest, frequent, mostTime, pending } = highlights(year, data.marks, rows, snapshots.flatMap(s => s?.entries ?? []))
  const stories = [
    ['Your year in hours', totals.complete ? compact(totals.logged) : 'No hours loaded',
      `${totals.worked} ${totals.worked === 1 ? 'day' : 'days'} with worklogs${busiest ? ` · Busiest month: ${monthName(busiest.month)} (${compact(busiest.saved.total)})` : ''}`,
      compared ? `${balance(totals.logged - previous.totals.logged)} vs ${year - 1} (${compact(previous.totals.logged)})` : 'Sync both years for a comparison.'],
    ['Your Jira footprint', `${projects.length} ${projects.length === 1 ? 'space' : 'spaces'}`,
      projects.length ? `Most time in ${projects[0][0]} · ${compact(projects[0][1])}` : 'No project hours recorded.',
      !detailed ? 'Load all entries to see your top issues.' : frequent &&
        `Most entries: ${frequent.key} (${frequent.count}) · Most time: ${mostTime.key} (${compact(mostTime.seconds)})`],
    ['Away from work', longest ? `${longest.count} leave ${longest.count === 1 ? 'day' : 'days'}` : 'No leave marked',
      longest && `Longest stretch: ${shortDate(longest.first)}${longest.last === longest.first ? '' : ` – ${shortDate(longest.last)}`}`,
      `${weekends} ${weekends === 1 ? 'weekend' : 'weekends'} with worklogs${compared ? ` · ${previous.weekends} in ${year - 1}` : ''}`],
    ['Year-end check', `${12 - pending.length} of 12`,
      pending.length ? `Check ${pending.map(r => monthName(r.month).slice(0, 3)).join(', ')} in Months.` : 'Every month is closed.',
      'Checks for open months, changed reports and pending invoices.']
  ]
  const [title, value, line, note] = stories[step]
  return <>
    <div className="story" aria-live="polite">
      <div key={step}>
        <b>{year} / {title}</b>
        <div className="storyValue">
          <strong>{value}</strong>
          {step === 0 && complete && busiest && <svg viewBox="0 0 142 44" role="img" aria-label="Monthly hours from January to December">
            {rows.map(({ month, saved }, i) => {
              const height = Math.max(1, saved.total / busiest.saved.total * 44)
              return <rect key={month} x={12 * i} y={44 - height} width="9" height={height} rx="2"
                opacity={month === busiest.month ? 1 : .45}><title>{monthName(month)}: {compact(saved.total)}</title></rect>
            })}
          </svg>}
        </div>
        {line && <p>{line}</p>}{note && <p>{note}</p>}
        {!complete && <p>Partial results · {totals.complete}/12 saved months</p>}
      </div>
      <nav className="row" aria-label="Year in review">
        <Button aria-label="Previous highlight" disabled={!step} onClick={() => setStep(step - 1)}><Icon name="left" /></Button>
        <span>{step + 1} / {stories.length}</span>
        {step < 3 ? <Button onClick={() => setStep(step + 1)}>Next <Icon name="right" /></Button> :
          <Button onClick={months}>Review months</Button>}
      </nav>
    </div>
    <div className="row recapTools">
      <Button onClick={syncHistory} disabled={disabled || (printReady && detailed && compared)}>Sync recap</Button>
      <Button onClick={print} disabled={!printReady || !detailed}>Print / Save PDF</Button>
      <small>Sync loads {year} entries and {year - 1} totals.</small>
    </div>
    <Transfer {...{ year, data, commit }} />
    {printReady && detailed && createPortal(<article className="printRecap">
      <h1>{year} in review · {data.name}</h1>
      {stories.map(([title, value, line, note]) => <section key={title}>
        <h2>{title}: {value}</h2><p>{line}</p><p>{note}</p>
      </section>)}
      <table><thead><tr><th>Month</th><th>Logged</th><th>Required</th><th>Invoice</th><th>Status</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.month}><td>{monthName(r.month)}</td><td>{compact(r.saved.total)}</td>
          <td>{r.required} h</td><td>{r.invoice}</td><td>{r.status}{r.changed ? ' · Changed' : ''}</td></tr>)}</tbody>
      </table>
    </article>, document.body)}
  </>
}
