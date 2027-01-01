import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { Icon } from './ui.jsx'
import { health, weeks, weekStatus } from './insights.js'

function ReportChanges({ changes, go }) {
  const { t, shortDate } = useLanguage()
  const { since, worklogs, fields, calendar } = changes
  return <section className="notice reportChanges">
    <b>{t(`billing.${since}`)}</b>
    {fields.length > 0 && <div>{fields.map(field => t(`billing.${field}`)).join(' · ')}</div>}
    {[['worklogs', worklogs], ['calendar', calendar]].map(([label, dates]) =>
      dates.length > 0 && <div key={label}>{t(`billing.${label}`)}:
        {dates.map(date => <Button key={date} className="plain" onClick={() => go(date)}>{shortDate(date)}</Button>)}
      </div>)}
  </section>
}

export function Insights({ result, projects, changes, reportChanges, go }) {
  const { t, timestamp, compact, balance, spanLabel } = useLanguage()
  const describe = e => `${timestamp(e.time)} · ${e.key} · ${compact(e.seconds)}`
  const weekly = weeks(result.days, result.today)
  return <>
    {reportChanges && <ReportChanges changes={reportChanges} go={go} />}
    <details open={weekly.length > 0}>
      <summary>{t('billing.weekly')} <Icon name="right" /></summary>
      <small>{t(weekly.length ? 'billing.completedDays' : 'billing.noCompletedDays')}</small>
      {weekly.length > 0 && <table className="ledger">
        <thead><tr><th>{t('billing.dates')}</th><th>{t('billing.logged')}</th><th>{t('billing.target')}</th><th>{t('billing.balance')}</th></tr></thead>
        <tbody>{weekly.map(w => {
          const status = weekStatus(w, result.total >= result.plan)
          return <tr key={w.from}>
            <th scope="row">{spanLabel(w.from, w.to, false)}</th>
            <td>{compact(w.total)}</td><td>{compact(w.required)}</td>
            <td className={status === 'short' ? 'Missing' : status === 'met' ? 'met' : 'muted'}>
              {status === 'off' ? t('calendar.noTarget') : w.balance === 0 ? t('billing.met') : balance(w.balance)}
            </td>
          </tr>
        })}</tbody>
      </table>}
    </details>
    {projects.length > 0 && <details>
      <summary>{t('billing.projects')} <small>{projects.length}</small><Icon name="right" /></summary>
      {projects.map(({ name, total, issues }) => <details className="project" key={name}>
        <summary>{name} <small>{compact(total)}</small><Icon name="right" /></summary>
        {[...issues].map(([key, seconds]) => <div className="row" key={key}>
          <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(key)}`}>{key}</a>
          <div className="spacer" />{compact(seconds)}
        </div>)}
      </details>)}
    </details>}
    <details className="changes">
      <summary>{t('billing.changes')} <small>{changes?.length ?? t('billing.noComparison')}</small><Icon name="right" /></summary>
      {!changes ? <small>{t('billing.syncAgain')}</small> : !changes.length ? <small>{t('billing.noChanges')}</small>
        : changes.map(({ kind, entry, before }) => <p key={entry.id}>
          <b>{t(`billing.change${kind}`)}</b> {before && <del>{describe(before)}{before.summary !== entry.summary && ` · ${before.summary}`}</del>} {describe(entry)} · {entry.summary}
          {before?.comment !== undefined && before.comment !== entry.comment && ` · ${t('billing.commentChanged')}`}
        </p>)}
    </details>
  </>
}

export function Warnings({ result, go }) {
  const { t, shortDate } = useLanguage()
  const groups = [['billing.missing', result.missing], ['billing.short', result.short]]
  return groups.filter(([, dates]) => dates.length).map(([text, dates]) =>
    <div key={text}><b>{t(text)}</b><div className="dates">
      {dates.map(date => <Button key={date} className="plain" onClick={() => go(date)}>{shortDate(date)}</Button>)}
    </div></div>)
}

export function Health({ result, duplicates, update, go, record, hashes }) {
  const { t, shortDate, compact } = useLanguage()
  const { reviewed = [] } = record
  const flags = health(result, duplicates, hashes, record.sent && record.baseline)
  const pending = flags.filter(f => !reviewed.includes(f.id))
  return flags.length > 0 && <details className={pending.length ? 'review' : ''}>
      <summary>{t('billing.health')} <small>{pending.length ? t('billing.pending', { count: pending.length }) : t('billing.reviewed')}</small><Icon name="right" /></summary>
      {flags.map(({ date, type, seconds, count, key, id }) => <div key={id} className="row flag">
        <Button className="plain" onClick={() => go(date)}>{shortDate(date)}</Button>
        <span>{t(`billing.${type}`, { count, time: seconds && compact(seconds) })} {key && <a target="_blank" rel="noopener" href={`https://cococo.atlassian.net/browse/${encodeURIComponent(key)}`}>{key}</a>}</span>
        <label className="issued"><Checkbox checked={reviewed.includes(id)}
          onCheckedChange={checked => update({ reviewed: checked ? [...reviewed, id] : reviewed.filter(value => value !== id) })} />{t('billing.reviewed')}</label>
      </div>)}
      <small>{t('billing.healthHelp')}</small>
    </details>
}
