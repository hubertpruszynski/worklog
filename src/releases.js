// Newest first. Profiles created before What's new have no seenRelease.
export const releases = [
  {
    version: 'v1.12.0',
    changes: [
      ['Just for fun', 'The day card now picks an unusual celebration for the selected date. Open it for more, or hide Fun holidays under Settings → App → Calendar & side panel.'],
      ['On this day', 'Open the day card for a random event from Wikipedia. Choose Another event to explore the date without repeats, even offline.']
    ]
  },
  {
    version: 'v1.11.0',
    changes: [
      ['A page from the calendar', 'Select a day to see Polish name days. Open the day card to add a city for weather and air quality. Hide the card under Settings → App → Calendar & side panel.']
    ]
  },
  {
    version: 'v1.10.0',
    changes: [
      ['See school breaks', 'Turn on Settings → App → School breaks & holidays. Choose a province for winter break and see underlined dates in the calendar and leave planner.'],
      ['Check holiday dates', 'Review and correct school breaks by year. OpenHolidays fills gaps in published MEN dates and checks Polish public holidays without changing required hours or invoices.']
    ]
  },
  {
    version: 'v1.9.0',
    changes: [
      ['Plan a year of breaks', 'Choose Plan leave → Year plan to distribute paid days, keep a reserve and favour school winter breaks. Set carried leave and its deadline in Settings → Profile.'],
      ['Take a day off for a Saturday holiday', 'Plan leave → Saturdays shows booked and available days for both B2B and UoP. Pick a date in the same month first, or confirm that next month is in the same settlement period.'],
      ['Find worklogs across a year', 'Press Y to search issue keys, summaries and comments. Load missing entries for the full year, see frequent issues or compare months under Projects.'],
      ['Optional Jira editing', 'Enable Add and edit my worklogs in Settings → Jira with write:jira-work on your token. Select a day, choose Log time and search by issue key or title. Review each change before saving.'],
      ['Smarter Share sync', 'Linked devices merge independent edits. Worklog checks uploaded backups by decrypting them and fills missing monthly totals for this year and last year while the calendar is open.'],
      ['Make the calendar yours', 'Search Settings or open App → Calendar & side panel to change density, hide unused controls and choose which totals you see.']
    ]
  },
  {
    version: 'v1.8.0',
    changes: [
      ['Backup & sync', 'Open Settings → Backup & sync to export a password-protected file or connect your own private Share project. Backups now include original TSV reports.'],
      ['Version history', 'Sync across devices, preview an earlier backup or compare conflicting edits before choosing a version. Share keeps the latest five backups, each with all saved years.']
    ]
  },
  {
    version: 'v1.7.0',
    changes: [
      ['Plan leave', 'Press P or choose Plan leave. Explore long weekends, compare saved breaks and add dates to your calendar with an .ics file.'],
      ['Monthly plan', 'See how much to log each day and when you could reach your target. Only the previous month’s submitted balance counts, and only while that month is closed.'],
      ['Month archive', 'Review the submitted hours, leave and invoice in a closed month. Compare changes with Jira and download the original report for new submissions on this device.'],
      ['Unpaid leave', 'Select Unpaid leave in Month totals to estimate the impact on your B2B invoice before changing the calendar.'],
      ['Calendar', 'Press F to hide the side panel, swipe to change months on mobile or open History in Mark days to undo recent edits.']
    ]
  },
  {
    version: 'v1.6.0',
    changes: [
      ['Month closing', 'Confirm your hours and any B2B net amount, download the timesheet, then prepare your email. Worklog remembers the next step for each month.'],
      ['Invoice details', 'Copy the amount, month and dates from the Invoice step. Add your invoicing app in Settings → Profile or choose Use iFirma. Confirm after issuing the invoice yourself.'],
      ['Calendar navigation', 'Month and year controls now place both arrows to the right of the date.']
    ]
  },
  {
    version: 'v1.5.1',
    changes: [
      ['Calendar', 'Larger hours and quieter grid lines make it easier to spot short days, missing hours and leave. Select a holiday to see its full name.'],
      ['Year overview', 'Compare all 12 months at once on a laptop screen.'],
      ['Keyboard shortcuts', 'Open Settings → Help for shortcuts to navigate the calendar, find worklogs and use Quick actions.']
    ]
  },
  {
    version: 'v1.5.0',
    changes: [
      ['Plan leave', 'Open Mark days → Plan leave to find the longest break for your leave budget or the fewest leave days for a trip. Compare dates and add only the days you need.'],
      ['Year overview', 'Switch between Overview, Months, Leave and Projects. Open the Leave tab to plan a break or check your remaining days.'],
      ['Monthly summary', 'Select Net invoice to see the calculation. The closing checklist now shows the next step before you can confirm your email.'],
      ['What’s new', 'Expand a release or a feature to read its details. The previous section closes automatically.'],
      ['Calendar search', 'The day filter now lines up with the search field.']
    ]
  },
  {
    version: 'v1.4.0',
    changes: [
      ['Month closing', 'Review unusual worklogs in Monthly summary, confirm your email and close the month. Later changes are flagged against the submitted report.'],
      ['Find worklogs', 'Press / to search issues and comments or filter days. Use the arrow keys to browse days and ⌘ K or Ctrl K for quick actions.'],
      ['Leave planning', 'Shift-click a second date or enter a range across months. Preview hours, allowance and pay before saving. Leave skips weekends and holidays.'],
      ['Year overview', 'See your balance, weekends, invoices and time by Jira space. Sync missing months and download a yearly TSV.'],
      ['Faster navigation', 'Revisit six cached months while Jira refreshes. Follow progress or cancel a sync.'],
      ['Privacy', 'Add private day notes, change your password, set an idle lock and get backup and token expiry reminders in Settings.']
    ]
  },
  {
    version: 'v1.3.0',
    changes: [
      ['Expand day', 'Open a day’s entries and comments in a larger view using the expand icon next to Edit day.'],
      ['Settings', 'Find your profile, Jira connection, reminders and app preferences in separate tabs.'],
      ['Monthly summary', 'Review your timesheet and invoice under Summary. Open Breakdown for weekly balances, projects and sync changes.'],
      ['What’s new', 'Catch up on every release since your last update. Revisit the history in Settings → App.']
    ]
  },
  {
    version: 'v1.2.0',
    changes: [
      ['Weekly balance', 'Only completed days count. Look for OK or Short in the calendar.'],
      ['Jira spaces', 'Select a space to see issues, times and worklog comments.'],
      ['Theme', 'Choose Light, Dark or System in Settings.'],
      ['Time off for extra work', 'Mark a day off without using paid leave, like a Monday off after working Saturday.']
    ]
  },
  {
    version: 'v1.1.0',
    changes: [
      ['Year overview', 'Select the month name for yearly totals, leave and invoice status.'],
      ['Hours forecast', 'See the time left to log and the daily average needed to reach your monthly target.'],
      ['Backups', 'Download and restore an encrypted copy of your preferences and monthly history.']
    ]
  }
]

export function since(seen = 'v1.1.0') {
  const end = releases.findIndex(release => release.version === seen)
  return end < 0 ? releases : releases.slice(0, end)
}
