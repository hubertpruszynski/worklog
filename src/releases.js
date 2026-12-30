// Newest first. Profiles created before What's new have no seenRelease.
export const releases = [
  {
    version: 'v2.4.3',
    changes: [
      ['One calendar key', 'Holidays are amber, long weekends teal and school breaks violet. Dashed blue dates are suggestions, solid blue dates are planned and green dates are confirmed. Select a green date in Year plan to see the type of leave.'],
      ['School breaks on the calendar', 'Turn on school breaks in Settings → Calendar to see their full date ranges above the month. A violet dot marks overlaps with other highlights.']
    ]
  },
  {
    version: 'v2.4.2',
    changes: [
      ['Confirmed days off', 'Year plan highlights the day you took off in green. Select the date to see the Saturday holiday it covers.']
    ]
  },
  {
    version: 'v2.4.1',
    changes: [
      ['Saturday holidays', 'Select a working day and choose Edit day → Schedule to link it to a specific Saturday holiday, even if you already took the day off.']
    ]
  },
  {
    version: 'v2.4.0',
    changes: [
      ['Notifications', 'Open the bell to review reminders, mark them read or snooze until tomorrow. Enable leave alerts in Settings for Saturday holidays and unconfirmed trips.'],
      ['Move a break', 'Drag a planned day in Year plan to move the whole block of paid days, or choose Move and pick a new start. Booked leave stays put.'],
      ['Past weather', 'Compare daily temperatures, wet days and sunshine for the same dates over up to ten years, anywhere in the world.'],
      ['Touch ID and Face ID', 'Enable local passkey unlock in Settings → Profile → Local security on supported devices.'],
      ['On your phone', 'Hold a date for quick actions or drag after holding to select a range. Pull down to refresh the calendar or Today. Return to the tab and position you left.']
    ]
  },
  {
    version: 'v2.3.1',
    changes: [
      ['Mobile navigation', 'Leave, Summary and Settings now open as full pages. Switch sections from the bottom bar or go back to the previous page. The Summary icon is visible again.']
    ]
  },
  {
    version: 'v2.3.0',
    changes: [
      ['Today on your phone', 'See today’s worklogs, hours and notes from the bottom bar. Swipe up on Day details to expand a date or down on a panel heading to close it. Supported installed apps also offer shortcuts.'],
      ['Pair and manage devices', 'Share setup codes expire after 10 minutes and work once. Under Backup & sync, review other devices’ reported token or sync problems and request a remote disconnect.'],
      ['Restore one change', 'Preview a previous Share version and pick an individual setting, note or calendar day to bring back.']
    ]
  },
  {
    version: 'v2.2.2',
    changes: [
      ['See what changed', 'Monthly summary now shows which worklog dates, calendar marks or billing details changed since confirmation, download or submission. Jira changes between syncs are listed separately.'],
      ['Mobile header', 'The CO3 logo and Worklog name stay visible on small screens, even if the logo file is unavailable.']
    ]
  },
  {
    version: 'v2.2.1',
    changes: [
      ['Continue setup after sign-in', 'If Share drops the setup link during sign-in, scan the same QR code inside Worklog or paste the link. No need to enter your Jira credentials again.']
    ]
  },
  {
    version: 'v2.2.0',
    changes: [
      ['Plan a whole year', 'Drag across dates or use Range on your phone. Drafts stay on this device. Check work conflicts, try an extra day off and export every break in one calendar file.'],
      ['Your day at a glance', 'Open the forecast for a finish time and a seven-day average. Choose the order of the side panel in Settings → Calendar.'],
      ['Explore your year', 'Year overview → Patterns shows daily hours, streaks and overtime. Finance shows the B2B forecast, rate history and effective hourly rates.'],
      ['Share across devices', 'Scan a private setup QR code, see which devices sync, review changes by device and check backup integrity in Backup & sync.']
    ]
  },
  {
    version: 'v2.1.1',
    changes: [
      ['School holidays come first', 'Year plan now looks for the full minimum break within both your winter and summer dates before maximizing total time off. Choose No preference to leave a season open.']
    ]
  },
  {
    version: 'v2.1.0',
    changes: [
      ['One plan per year', 'Open Year plan and choose a year to view or edit saved dates. The calendar marks holidays, long weekends and school breaks.'],
      ['Suggestions that keep your dates', 'Select Suggest to explore breaks within your remaining budget. Hover, focus or tap a break to preview it. Apply adds dates to your draft without booking leave.'],
      ['One date picker', 'Click or tap anywhere in a date field to choose a day. Use the month and year menus to jump to a different date.']
    ]
  },
  {
    version: 'v2.0.0',
    changes: [
      ['Consistent controls', 'Forms, dialogs and settings now share shadcn/ui controls and the CO3 light and dark themes.'],
      ['Quick actions', 'Press Ctrl K or ⌘ K to search. Use the arrow keys to pick an action and Enter to run it. On phones, the actions open in a bottom sheet.'],
      ['Date fields', 'Added a calendar button for selecting dates on desktop.']
    ]
  },
  {
    version: 'v1.15.0',
    changes: [
      ['One leave plan per year', 'Add dates from any planner tab or choose Planned leave in Mark days. Dashed dates on the calendar are tentative. They do not affect your hours, allowance or pay.'],
      ['Confirm only the dates you need', 'Choose Confirm leave on a planned day or in the planner. Adjust the range and select paid or unpaid leave. Undo returns those dates to the plan.'],
      ['Private mode', 'Use the eye in the top bar to hide amounts everywhere. Turn it off to edit your monthly net directly in Settings → Invoicing.'],
      ['Reorganized settings', 'Invoicing holds the contract, rate and invoicing app. Profile has the theme and local security. Version and updates are at the bottom of the sidebar. Find data sources under Help.']
    ]
  },
  {
    version: 'v1.14.0',
    changes: [
      ['Make the year plan yours', 'In Plan leave → Year plan, pick a summer month or use school holidays. Suggestions favor Christmas and school breaks. Select dates to change them, then choose Save plan to keep the year without booking leave.'],
      ['Find settings faster', 'Use the sidebar or the section menu on your phone. Calendar and Day card now have their own sections.'],
      ['A quieter day card', 'Switch between Day, Weather and Explore without losing the date. Set your city, private dates and visible sections in Settings → Day card.']
    ]
  },
  {
    version: 'v1.13.0',
    changes: [
      ['Set up another device', 'In Settings → Backup & sync, create a private setup link. Open it on your phone with your local password to connect Jira and Share.'],
      ['Your year in review', 'After New Year, open Year overview → Recap for highlights, comparisons, a PDF printout and leave carryover.'],
      ['Plan your next break', 'See the countdown to booked leave and explore a full year of long weekends on one timeline.'],
      ['More on the day card', 'See the week, day of year, daylight, moon and famous birthdays. Add personal dates under Settings → Day card and enable alerts in Reminders.'],
      ['Correct Jira entries', 'When writing is enabled, open your worklog with the pencil to edit or delete it. Review the original before confirming deletion.']
    ]
  },
  {
    version: 'v1.12.0',
    changes: [
      ['Just for fun', 'The day card now picks an unusual celebration for the selected date. Open it for more, or hide Fun holidays under Settings → Day card.'],
      ['On this day', 'Open the day card for a random event from Wikipedia. Choose Another event to explore the date without repeats, even offline.']
    ]
  },
  {
    version: 'v1.11.0',
    changes: [
      ['A page from the calendar', 'Select a day to see Polish name days. Open Settings → Day card to add a city for weather and air quality or hide the card.']
    ]
  },
  {
    version: 'v1.10.0',
    changes: [
      ['See school breaks', 'Turn on Settings → Calendar → School breaks & holidays. Choose a province for winter break and see the dates in the calendar and leave planner.'],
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
      ['Make the calendar yours', 'Search Settings or open Calendar to change density, hide unused controls and choose which totals you see.']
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
      ['Invoice details', 'Copy the amount, month and dates from the Invoice step. Add your invoicing app in Settings → Invoicing or choose Use iFirma. Confirm after issuing the invoice yourself.'],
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
      ['What’s new', 'Catch up on every release since your last update. Revisit the history in Settings → What’s new.']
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
