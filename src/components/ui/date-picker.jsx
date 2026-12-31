import { enGB, pl } from 'react-day-picker/locale'
import { useLanguage } from '@/i18n/LanguageProvider.jsx'
import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { CalendarIcon } from 'lucide-react'
import { localDay } from '@/month.js'
import { Calendar } from './calendar'
import { Button } from './button'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

export function DatePicker({ name, value, defaultValue = '', onValueChange, disabled, clearable, min = '2000-01-01', max = '2099-12-31' }) {
  const { t, code } = useLanguage()
  const locale = { en: enGB, pl }[code]
  const [picked, setPicked] = useState(defaultValue)
  const [open, setOpen] = useState(false)
  const iso = value ?? picked
  const selected = iso ? parseISO(iso) : undefined
  const first = parseISO(min), last = parseISO(max)
  const today = parseISO(localDay())
  function choose(next) {
    if (value === undefined) setPicked(next)
    if (iso !== next) onValueChange?.(next)
    setOpen(false)
  }
  return <span className="datePicker">
    {name && <input type="hidden" name={name} value={iso} disabled={disabled} />}
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" disabled={disabled} aria-description={iso || t('common.chooseDate')}>
          <span>{selected ? format(selected, 'P', { locale }) : t('common.chooseDate')}</span><CalendarIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="datePopup" aria-label={t('common.chooseDate')} align="end" collisionPadding={8}
        onChange={event => event.stopPropagation()}>
        <Calendar locale={locale} mode="single" required weekStartsOn={1} autoFocus today={today} selected={selected}
          captionLayout="dropdown" defaultMonth={selected ?? today} startMonth={first} endMonth={last}
          disabled={[{ before: first }, { after: last }]} onSelect={date => choose(format(date, 'yyyy-MM-dd'))} />
        {clearable && selected && <Button className="clearDate" type="button" onClick={() => choose('')}>{t('common.clearDate')}</Button>}
      </PopoverContent>
    </Popover>
  </span>
}
