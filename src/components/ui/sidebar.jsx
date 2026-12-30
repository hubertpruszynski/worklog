import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select'

// Keep the panel tree mounted when the sidebar collapses so form drafts survive.
export function Sidebar({ children, label, active, select, names }) {
  return <>
    {children}
    <div className="settingsPicker" data-slot="sidebar-mobile">
      <Select value={active} onValueChange={select}>
        <SelectTrigger aria-label={`${label} section`}><SelectValue /></SelectTrigger>
        <SelectContent position="popper" sideOffset={4}>
          {names.map(name => <SelectItem value={name} key={name}>{name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  </>
}
