import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DatePicker } from '@/components/ui/date-picker'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { leaveBalance } from './month.js'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { highlights, transferLeave } from './recap.js'
import { Form, Icon } from './ui.jsx'

function Transfer({ data, year, commit }) {
  const { t, spanLabel } = useLanguage()
  const next = year + 1
  const { left } = leaveBalance(data.marks, data.allowances, year)
  const existing = data.carryover?.[next]
  const [draft, setDraft] = useState()
  const [saved, setSaved] = useState(false)
  if (left == null) return <small>{t('year.checkLimit', { year })}</small>
  if (left <= 0) return <p>{t('year.nothingToCarry')}</p>
  if (saved) return <p role="status">{t('year.transferred', { next, count: existing?.days ?? draft.days })}</p>
  function preview({ days, base, deadline }) {
    transferLeave(data, year, +days, +base, deadline)
    setDraft({ days: +days, base: +base, deadline })
  }
  async function apply() {
    await commit(current => {
      if (current.allowances?.[next] !== data.allowances?.[next] || current.carryover?.[next]?.days !== existing?.days ||
          current.carryover?.[next]?.deadline !== existing?.deadline)
        throw Object.assign(new Error(), { key: 'year.limitChanged', params: {} })
      return transferLeave(current, year, draft.days, draft.base, draft.deadline)
    })
    setSaved(true)
  }
  return <details className="transfer">
    <summary>{t('year.transfer', { count: left, next })}<Icon name="right" /></summary>
    {!draft ? <Form submit={preview} action={t('year.reviewTransfer')}>
      <small>{t('year.transferHelp')}</small>
      <div className="pair">
        <label>{t('year.carry')}<Input required type="number" min="1" max={left} name="days" defaultValue={left} /></label>
        <label>{t('year.newDays', { next })}<Input required type="number" min="0" max="366" name="base"
          defaultValue={data.allowances?.[next] == null ? '' : data.allowances[next] - (existing?.days ?? 0)} /></label>
      </div>
      <label>{t('year.deadline')}<DatePicker name="deadline" min={`${next}-01-01`} max={`${next}-12-31`}
        defaultValue={existing?.deadline ?? `${next}-09-30`} /></label>
    </Form> : <Form submit={apply} action={t('year.saveLimit', { next })} secondary={<Button type="button" onClick={() => setDraft(null)}>{t('common.back')}</Button>}>
      <p>{t('year.transferSum', draft)} = <b>{t('year.days', { count: draft.base + draft.days })}</b>. {t('year.useBy', { date: spanLabel(draft.deadline, draft.deadline) })}</p>
      {data.allowances?.[next] != null && <small>{t('year.replaces', { total: data.allowances[next], count: existing?.days ?? 0 })}</small>}
    </Form>}
  </details>
}

export function Recap({ year, data, annual, previous, snapshots, commit, disabled, syncHistory, printReady, print, months }) {
  const { t, monthName, compact, balance, spanLabel, tabLabel } = useLanguage()
  const [step, setStep] = useState(0)
  const { totals, rows, weekends, projects } = annual
  const complete = totals.complete === 12 && rows.every(r => !r.saved?.stale)
  const compared = complete && previous?.totals.complete === 12 && previous.rows.every(r => !r.saved?.stale)
  const detailed = snapshots.every(Boolean)
  const { busiest, longest, frequent, mostTime, pending } = highlights(year, data.marks, rows, snapshots.flatMap(s => s?.entries ?? []))
  const stories = [
    [t('year.inHours'), totals.complete ? compact(totals.logged) : t('year.noHours'),
      <>{t('year.daysLogged', { count: totals.worked })}{busiest && <> · {t('year.busiest', { month: monthName(busiest.month), time: compact(busiest.saved.total) })}</>}</>,
      compared ? t('year.compared', { difference: balance(totals.logged - previous.totals.logged), year: year - 1, time: compact(previous.totals.logged) }) : t('year.syncBoth')],
    [t('year.jira'), t('year.spaces', { count: projects.length }),
      projects.length ? t('year.topSpace', { space: projects[0][0], time: compact(projects[0][1]) }) : t('year.noProjectHours'),
      !detailed ? t('year.loadIssues') : frequent && t('year.topIssues', { issue: frequent.key, count: frequent.count, longest: mostTime.key, time: compact(mostTime.seconds) })],
    [t('year.away'), longest ? t('year.leaveDays', { count: longest.count }) : t('year.noLeave'),
      longest && t('year.longest', { dates: spanLabel(longest.first, longest.last, false) }),
      <>{t('year.weekendsLogged', { count: weekends })}{compared && <> · {t('year.priorWeekends', { count: previous.weekends, year: year - 1 })}</>}</>],
    [t('year.yearEnd'), t('year.closedCount', { count: 12 - pending.length }),
      pending.length ? t('year.checkMonths', { months: pending.map(r => monthName(r.month).slice(0, 3)).join(', '), tab: tabLabel('Months') }) : t('year.allClosed'),
      t('year.checkHelp')]
  ]
  const [title, value, line, note] = stories[step]
  return <>
    <div className="story" aria-live="polite">
      <div key={step}>
        <b>{year} / {title}</b>
        <div className="storyValue">
          <strong>{value}</strong>
          {step === 0 && complete && busiest && <svg viewBox="0 0 142 44" role="img" aria-label={t('year.chart')}>
            {rows.map(({ month, saved }, i) => {
              const height = Math.max(1, saved.total / busiest.saved.total * 44)
              return <rect key={month} x={12 * i} y={44 - height} width="9" height={height} rx="2"
                opacity={month === busiest.month ? 1 : .45}><title>{monthName(month)}: {compact(saved.total)}</title></rect>
            })}
          </svg>}
        </div>
        {line && <p>{line}</p>}{note && <p>{note}</p>}
        {!complete && <p>{t('year.partial', { count: totals.complete })}</p>}
      </div>
      <nav className="row" aria-label={t('year.review')}>
        <Button aria-label={t('year.previousHighlight')} disabled={!step} onClick={() => setStep(step - 1)}><Icon name="left" /></Button>
        <span>{step + 1} / {stories.length}</span>
        {step < 3 ? <Button onClick={() => setStep(step + 1)}>{t('year.nextHighlight')} <Icon name="right" /></Button> :
          <Button onClick={months}>{t('year.reviewMonths')}</Button>}
      </nav>
    </div>
    <div className="row recapTools">
      <Button onClick={syncHistory} disabled={disabled || (printReady && detailed && compared)}>{t('year.syncRecap')}</Button>
      <Button onClick={print} disabled={!printReady || !detailed}>{t('year.print')}</Button>
      <small>{t('year.syncHelp', { year, previous: year - 1 })}</small>
    </div>
    <Transfer {...{ year, data, commit }} />
    {printReady && detailed && createPortal(<article className="printRecap">
      <h1>{t('year.printTitle', { year, name: data.name })}</h1>
      {stories.map(([title, value, line, note]) => <section key={title}>
        <h2>{title}: {value}</h2><p>{line}</p><p>{note}</p>
      </section>)}
      <table><thead><tr>{['month', 'logged', 'required', 'invoice', 'status'].map(key => <th key={key}>{t(`year.${key}`)}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.month}><td>{monthName(r.month)}</td><td>{compact(r.saved.total)}</td>
          <td>{compact(r.required * 3600)}</td><td>{t(`year.${r.invoice}`)}</td><td>{t(`year.${r.status}`)}{r.changed && <> · {t('year.changed')}</>}</td></tr>)}</tbody>
      </table>
    </article>, document.body)}
  </>
}
