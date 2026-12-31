import { useLanguage } from '@/i18n/LanguageProvider.jsx'
import { NativeSelect } from './native-select'

// Keep the panel tree mounted when the sidebar collapses so form drafts survive.
export function Sidebar({ children, label, active, select, names }) {
  const { t, tabLabel } = useLanguage()
  return <>
    {children}
    <div className="settingsPicker" data-slot="sidebar-mobile">
      <span aria-hidden="true">{tabLabel(active)}</span>
      <NativeSelect aria-label={t('common.section', { label })} value={active} onChange={event => select(event.target.value)}>
        {names.map(name => <option value={name} key={name}>{tabLabel(name)}</option>)}
      </NativeSelect>
    </div>
  </>
}
