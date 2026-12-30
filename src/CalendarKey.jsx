const meanings = {
  holidayHint: ['Holiday', 'A public holiday or a day marked as a holiday.'],
  weekendHint: ['Long weekend', 'An extended weekend, including possible one-day bridges.'],
  schoolDay: ['School break', 'School is out. A violet dot marks an overlap with another color.'],
  previewLeave: ['Suggested', 'A proposed day off. Apply it to add it to your plan.'],
  plannedDay: ['Planned', 'In your plan. Hours and leave balance have not changed.'],
  confirmedOff: ['Confirmed', 'Paid leave, unpaid leave or a day off for extra work or a Saturday holiday.']
}

export function CalendarKey({ tones, breaks, className = '' }) {
  return <div className={`calendarKey ${className}`} role="group" aria-label="Calendar key">
    {Object.entries(meanings).map(([tone, [label, title]]) => {
      if (tone === 'schoolDay' && breaks?.length) return breaks.map(text =>
        <span key={text} className={tone} title={title}>{text}</span>)
      if (tones && !tones.has(tone)) return null
      return <span key={tone} className={tone} title={title}>{label}</span>
    })}
  </div>
}
