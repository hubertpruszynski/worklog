import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { localDay, shift } from './month.js'
import { preferences } from './preferences.js'
import { LanguageSwitch, useLanguage } from './i18n/LanguageProvider.jsx'
import { Confirm, Form, Icon, Panel } from './ui.jsx'
import { invoiceLink } from './insights.js'

export const tokens = 'https://id.atlassian.com/manage-profile/security/api-tokens'

export function Credentials({ data, onExpiryChange }) {
  const { t } = useLanguage()
  const estimate = shift(localDay(), 365)
  const [expires, setExpires] = useState(data ? data.expires ?? '' : estimate)
  const manualExpiry = useRef(false)
  const label = !data ? t('settings.token') : data.token ? t('settings.replaceToken') : t('settings.reconnect')
  return <>
    <label>{t('settings.email')}<Input name="address" type="email" required autoComplete="username" maxLength="254" defaultValue={data?.address} /></label>
    <label>{label}<Input name="token" type="password" required={!data} autoComplete="off" maxLength="4096"
      onChange={e => {
        if (!manualExpiry.current) setExpires(e.target.value.trim() ? estimate : data?.expires ?? '')
      }} /></label>
    <label>{t('settings.expiry')}<DatePicker name="expires" value={expires} clearable
      onValueChange={date => {
        manualExpiry.current = true
        setExpires(date)
        onExpiryChange?.()
      }} /></label>
    <small>{t('settings.expiryHint')}</small>
  </>
}

export function Contract({ current, month, privateMode }) {
  const { t, monthName, locale } = useLanguage()
  const decimal = new Intl.NumberFormat(locale, { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const [type, setType] = useState(current?.type ?? '')
  const [base, setBase] = useState(() => current?.base ? decimal.format(current.base / 100) : '')
  return <><div className="pair">
    <label>{t('settings.contract')}
      <NativeSelect name="type" required value={type} onChange={event => setType(event.target.value)}>
        <option value="">{t('settings.selectType')}</option><option value="B2B" disabled={privateMode && current?.type !== 'B2B'}>B2B</option><option value="UoP">UoP</option>
      </NativeSelect>
    </label>
    {type === 'B2B' && <label>{t('settings.monthlyNet')}
      {privateMode ? <Input disabled value={t('common.hidden')} /> :
      <Input name="base" inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?" placeholder={decimal.format(0)}
        required title={t('settings.amountHint')}
        value={base} onChange={e => setBase(e.target.value)} />
      }
    </label>}
  </div>
    {privateMode && <small>{t('settings.privateHint')}</small>}
    {current && <small>{t('settings.effective', { month: monthName(month) })}</small>}
  </>
}

export function parseContract({ type, base }) {
  if (type === 'UoP') return { type }
  const cents = Math.round(Number(base.replace(',', '.')) * 100)
  if (!Number.isSafeInteger(cents) || cents <= 0) throw Object.assign(new Error(), { key: 'settings.amountHint', params: {}, field: 'base' })
  return { type, base: cents }
}

function editedSections(fields, original) {
  const sections = []
  if (fields.name.trim() !== original.name || fields.allowance !== String(original.allowance ?? '') ||
      Number(fields.carried) !== (original.carried?.days ?? 0) ||
      (+fields.carried > 0 && fields.deadline !== original.carried?.deadline)) sections.push('Profile')
  if (fields.type !== original.contract.type || fields.invoiceUrl.trim() !== original.invoiceUrl ||
      (fields.base !== undefined && Math.round(Number(fields.base.replace(',', '.')) * 100) !== original.contract.base)) sections.push('Invoicing')
  if (fields.address !== original.address || fields.token.trim() || fields.expires !== original.expires ||
      !!fields.writeWorklogs !== original.writeWorklogs || issueKeys(fields.keys).join() !== original.extra.join()) sections.push('Jira')
  return sections
}

function issueKeys(value) {
  return [...new Set(value.toUpperCase().split(/[\s,]+/).filter(Boolean))]
}

function validCarry({ carried, deadline, allowance }) {
  return !+carried || (deadline && +carried <= +allowance)
}

function validInvoiceUrl({ invoiceUrl }) {
  return !invoiceUrl.trim() || invoiceLink(invoiceUrl.trim())
}

export function Preferences({ data, tab, setTab, dirty, setDraft, savePreferences, commit, close, stop, setError, actionsRef, children }) {
  const { t } = useLanguage()
  const [baseline, setBaseline] = useState(() => ({ original: preferences(data), revision: 0 }))
  const { original, revision } = baseline
  if (!dirty) {
    const latest = preferences(data)
    if (JSON.stringify(latest) !== JSON.stringify(original)) {
      setBaseline({ original: latest, revision: revision + 1 })
    }
  }
  const { contract, month } = original
  const year = month.slice(0, 4)
  const container = useRef(null)
  function markEdited() {
    // Let controlled selects and date pickers update their submitted fields first.
    queueMicrotask(() => {
      if (!container.current) return
      const form = container.current.querySelector('form')
      const sections = editedSections(Object.fromEntries(new FormData(form)), original)
      setDraft(sections.length ? { month, sections } : null)
    })
  }
  function showInvalid(event) {
    flushSync(() => setTab(event.target.closest('[role=tabpanel]').id.slice(6)))
  }
  async function update(fields) {
    const name = fields.name.trim()
    const invoiceUrl = fields.invoiceUrl?.trim()
    if (!name) {
      flushSync(() => setTab('Profile'))
      throw Object.assign(new Error(), { key: 'settings.nameRequired', params: {}, field: 'name' })
    }
    if (!validCarry(fields)) {
      flushSync(() => setTab('Profile'))
      throw Object.assign(new Error(), { key: 'settings.invalidCarry', params: {}, field: 'carried', resolved: validCarry })
    }
    let next
    try { next = fields.type === 'B2B' && fields.base === undefined ? contract : parseContract(fields) }
    catch (error) {
      flushSync(() => setTab('Invoicing'))
      throw error
    }
    if (!validInvoiceUrl(fields)) {
      flushSync(() => setTab('Invoicing'))
      throw Object.assign(new Error(), { key: 'settings.invalidUrl', params: {}, field: 'invoiceUrl', resolved: validInvoiceUrl })
    }
    const extra = issueKeys(fields.keys)
    if (extra.some(key => !/^[A-Z][A-Z0-9_]*-\d+$/.test(key))) {
      flushSync(() => setTab('Jira'))
      throw Object.assign(new Error(), { key: 'settings.invalidKeys', params: {}, field: 'keys' })
    }
    const address = fields.address
    const token = fields.token.trim() || original.token
    const draft = {
      name, invoiceUrl, contract: next, address, token, expires: fields.expires,
      extra, writeWorklogs: !!fields.writeWorklogs,
      allowance: fields.allowance === '' ? undefined : Number(fields.allowance),
      carried: +fields.carried > 0 ? { days: +fields.carried, deadline: fields.deadline } : undefined
    }
    await savePreferences(original, draft)
  }
  async function disconnect() {
    await stop()
    await commit({ token: '', expires: '', writeWorklogs: false, snapshot: null, cache: [] })
    close()
  }
  return <div ref={container} hidden={!['Profile', 'Jira', 'Invoicing'].includes(tab)} onChange={markEdited} onInvalidCapture={showInvalid}>
    <Form key={revision} id="preferences" submit={update} action={dirty && data.month === month ? t('settings.save') : null}
      actionsRef={actionsRef} secondary={children}>
      <Panel name="Profile" active={tab}>
        <LanguageSwitch />
        <label>{t('settings.name')}<Input name="name" required maxLength="120" defaultValue={original.name} /></label>
        <label>{t('settings.allowance', { year })}
          <Input type="number" min="0" max="366" step="1" name="allowance" placeholder={t('settings.unset')}
            defaultValue={original.allowance} />
        </label>
        <details className="carrySettings">
          <summary>{original.carried ? t('settings.carriedCount', { count: original.carried.days }) : t('settings.carryover')}<Icon name="right" /></summary>
          <small>{t('settings.carryHint')}</small>
          <div className="pair">
            <label>{t('settings.carried')}<Input type="number" min="0" max="366" name="carried" placeholder="0" defaultValue={original.carried?.days} /></label>
            <label>{t('settings.deadline')}<DatePicker name="deadline" min={`${year}-01-01`} max={`${year}-12-31`}
              defaultValue={original.carried?.deadline ?? `${year}-09-30`} onValueChange={markEdited} /></label>
          </div>
        </details>
      </Panel>
      <Panel name="Invoicing" active={tab}>
        <div><Contract current={contract} month={month} privateMode={data.hideAmounts} /></div>
        <div className="invoiceLink">
          <label>{t('settings.invoiceUrl')}
            <Input type="url" name="invoiceUrl" maxLength={2048} defaultValue={original.invoiceUrl ?? ''} placeholder="https://" />
          </label>
          <div className="row"><small>{t('settings.invoiceHint')}</small>
            <Button type="button" className="plain" onClick={event => {
              const field = event.currentTarget.form.elements.invoiceUrl
              field.value = 'https://www.ifirma.pl/app'
              field.dispatchEvent(new Event('input', { bubbles: true }))
              markEdited()
              field.focus()
            }}>{t('settings.ifirma')}</Button>
          </div>
        </div>
      </Panel>
      <Panel name="Jira" active={tab}>
        <Credentials data={original} onExpiryChange={markEdited} />
        <small><a target="_blank" rel="noopener" href={tokens}>{t('settings.createToken', { user: 'read:jira-user', work: 'read:jira-work' })}</a></small>
        <div>
          <label className="issued"><Checkbox name="writeWorklogs" defaultChecked={original.writeWorklogs} />{t('settings.write')}</label>
          <small>{t('settings.writeHint', { scope: 'write:jira-work' })}</small>
        </div>
        <label>{t('settings.keys')}<Input name="keys" placeholder="ABC-12, DEF-34" defaultValue={original.extra.join(', ')} /></label>
        <small>{t('settings.keysHint')}</small>
        {data.token && <Confirm action={t('settings.disconnect')} message={t('settings.disconnectConfirm')}
          onConfirm={() => disconnect().catch(setError)}>
          <Button type="button" id="disconnect" disabled={dirty}>{t('settings.disconnect')}</Button>
        </Confirm>}
      </Panel>
    </Form>
  </div>
}
