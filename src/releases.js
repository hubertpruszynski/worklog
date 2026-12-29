// Newest first. Profiles created before What's new have no seenRelease.
export const releases = [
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
