# CO3 Worklog

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

CO3 staff on B2B and UoP contracts review their own Jira worklogs and plan leave. CO3 Accounting receives the submitted timesheet and, for B2B, the invoice.

## Product Purpose

Help each person find missing time, check the effect of leave and send an accurate monthly report. After submission, they can see what changed in Jira without losing the original report.

## Positioning

Worklog reconciles personal Jira entries with the Polish work calendar and the user's contract. It explains why a day can be short even when the month balances, and why time off can reduce required hours without reducing an invoice.

## Operating Context

People check individual days throughout the month, plan leave across the year and close each month after a fresh sync. They can review saved data offline. They attach the documents and send the accounting email themselves.

## Capabilities and Constraints

Vite builds the React app as static files under a dedicated HTTPS path. The browser talks directly to Jira. Core workflows require no application server or shared database.

The EN/PL release must localize all app-controlled text, including help and notifications. Use the browser language once for a profile without a preference, then use the saved profile language. Keep Jira and user content as entered. The accounting email and both TSV reports must remain in English in either interface.

## Brand Commitments

Use the official CO3 identity and the name CO3 Worklog. In Polish, address the user directly without assuming their gender.

## Evidence on Hand

The [invoice example](README.md#contracts-and-invoice-amounts) shows how leave affects pay. [Worklog tests](test/worklog.test.js) and [annual report tests](test/insights.test.js) exercise the calculations. The local CO3 logo is in `public/co3.png`.

## Product Principles

- Keep daily status, monthly hours and invoice proration independent.
- Show when data was retrieved. Distinguish missing data from zero time.
- Preview the effects of changes before committing them. Preserve submitted records.
- Keep personal data local unless the user chooses to transfer it.

## Accessibility & Inclusion

Make every operation keyboard accessible, keep focus visible and label status in words. Provide a tap alternative to gestures and respect reduced motion.

## Calendar and hours

See [Review a month](README.md#review-a-month) for controls and [Design](.impeccable/design-full.md#components) for calendar status cues.

Show the entire month, including weekends, in a single desktop viewport. Selecting a day reveals its entries without moving other dates. Double-clicking edits that date. Use Warsaw dates, Polish public holidays and full-day exceptions. Color each date independently. Warn about missing time only when all logged hours, including overtime and weekend work, fall short of the target through yesterday or the end of the selected month, whichever comes first. Flag work on leave separately.

Adjust the plan and hours alerts only for the immediately preceding calendar month, and only while it is submitted and closed. Subtract that month's submitted hours minus its unadjusted requirement from the new plan. Reopening removes the adjustment. Later Jira edits must never silently change the submitted balance. Keep raw requirements, annual totals and invoice calculations independent of this adjustment.

Forecast the plan over remaining scheduled days, including today. Estimate pace from completed days. Clip weekly balances at month boundaries and include only completed Warsaw days in both logged and required hours. In Calendar and Summary, distinguish a week with zero logged and zero required hours from missing data or a met target. Keep a weekly shortfall visible but neutral when the month is covered.

Keep daily and monthly history separate from the six-month detailed cache. Save each completed month during year sync and preserve it on cancellation or failure. For year-to-date balances, compare the logged hours of covered months with the hours due through yesterday.

Today’s estimate counts work through today, assumes eight hours on each remaining scheduled day and uses the Warsaw clock for the finish time. Do not book a day that surplus hours could cover. Average the seven previous calendar days only with complete coverage. In Patterns, distinguish zero hours from unknown days and break streaks at either. Count distinct weekends and months with work on leave to identify recurring patterns.

## Leave, allowances and Saturday holidays

Allow ranges across months and years. Paid leave, unpaid leave and time off for extra work always skip weekends, Polish public holidays and manually marked holidays, even when a weekend or statutory holiday was marked as a working day. Preview the effects per month and year. Subtract booked paid dates, past and future, from the annual allowance. Unpaid leave and time off for extra work never use the allowance. Keep private notes out of accounting reports.

Apply the same Saturday holiday policy to B2B and UoP. Link each statutory Saturday holiday to at most one working day off, including across devices. Exclude Sundays. Prefer the holiday's own month, then offer the following month only with confirmation of a shared settlement period. Rank longer breaks first within each month. Remove eight required hours without consuming paid leave or changing B2B proration.

Keep a plan that contains only a Saturday replacement, even with no paid dates. Show a December holiday's planned January replacement against that holiday in Saturdays. Count the replacement as a day to book, not as paid leave or as another available holiday.

### Year recap and carryover

Offer a recap only once the year has ended in Warsaw. Highlight last year in January and keep past years accessible in Year overview. Distinguish partial coverage from a complete year. Count a worked weekend once, and let non-working days bridge consecutive leave days. Review the new annual base plus unused leave before replacing a carryover.

Carried days are part of the allowance, not an extra pool. Count paid dates through the configured deadline against them first and warn 60 days before it if any remain.

## Leave planner

See [Plan leave](README.md#plan-leave) for the steps from suggestion to booking.

The calendar and all planner tabs share one editable plan per year, including in encrypted backups and Share sync. Merge dates without duplicates and split ranges at New Year. Tentative dates never affect hours, allowance or pay. Keep Saturday replacements separate from paid days. Confirm one planned day or a range as paid or unpaid leave without changing other dates. Undo restores those dates to the plan. Exclude past or unavailable days when reopening a plan. Apply and undo the chosen year as one edit.

Plan continuous breaks by maximizing days off within a paid leave budget or minimizing paid leave for a minimum length. Break ties with lower cost or a longer break respectively. Include adjacent weekends and holidays within the search range. Existing time off costs nothing extra, explicit working days break the streak, and each year's remaining allowance limits new paid dates. Offer up to five distinct, non-overlapping alternatives. Apply only the chosen new dates.

Move a planned break within its year by anchoring the selected date and preserving the number of paid weekdays. Do not move confirmed days or overwrite other plans. Offer optional historical weather for the whole break at a destination independent of the day card. Compare complete periods from the same calendar dates, never substituting a date for leap day.

Year plan resumes local edits over the saved selection. Preserve independent additions from other devices. Only explicit saves share the draft. Keep manual dates fixed and subtract them and the reserve from the budget before suggesting additional leave. Previewing a suggestion does not change the selection. Applying one or all adds dates without saving or booking. Flag work on selected dates and avoid recommending a one-day extension on a date with known work. Export each break as a separate private event in one calendar file.

Fit the full minimum number of consecutive calendar days inside each requested season before maximizing total days off. Count existing time off and selected dates toward that minimum. If both cannot fit, prefer a specific summer month, then regional winter break, then general summer school holidays. Identify unmet preferences. With neither preference, maximize days in non-overlapping breaks that meet the minimum and require new leave. Break ties in favor of Christmas and school holidays, then fewer trips. When dates are unavailable, use December 23–31 and July–August as planning estimates only.

School breaks are an optional overlay. Apply date corrections first, then verified MEN dates, then unambiguous OpenHolidays results. Winter dates depend on both province and year. Compare public holidays by date and report differences without changing the Polish work calendar, Saturday entitlements, leave or pay.

## Day card and private dates

The read-only day card follows the selected date. Configure the city, private dates and visible sections in Settings. Omit unconfigured sections and show private dates only on matching days. Bundle Polish name days and historical events for offline use. Draw from all historical topics without repeating an event until the anniversary's pool is exhausted. Keep source credits and licenses in Settings → Help → Data sources. Use only free, keyless services for city search, weather, air quality and fun holidays. Use the same device-local city coordinates for weather and air quality. Never request geolocation. Skip dates without a playful match. Treat celebrations and historical events as trivia, independent of statutory holidays, worklogs and billing.

Calculate the day of year, ISO week, Moon phase and local daylight on device. Keep recurring private dates out of public requests, Jira and backups. Only the encrypted setup link transfers them. Show today's events and the next booked leave using Warsaw dates. Send private date notifications only when enabled.

## Contracts, billing and month closing

Apply contract and rate changes from the selected month until the next saved change. Preserve earlier months. For B2B, only unpaid leave reduces the invoice amount. Time off for extra work reduces required hours but stays in the working-day count used for [invoice proration](README.md#contracts-and-invoice-amounts). UoP has no invoice.

Private mode in the top bar hides monetary amounts across the app and disables rate editing and amount copying. Remember the choice per profile on each device. Keep contract type, monthly rate and invoicing shortcut together in Settings → Invoicing.

For the annual B2B forecast, preserve issued invoice amounts and estimate other months using the applicable contract and booked unpaid leave. Divide the combined net amount by hours for the same completed, synced months with work logged. Exclude UoP months from projections.

Resume month closing at the first incomplete step: confirm hours and any B2B net amount, download the current TSV, confirm the invoice for B2B, then prepare and manually confirm the email. Let users copy invoice fields and optionally open their invoicing app without transferring billing data. Record the issued amount and require new confirmation if it changes.

Keep the submitted report distinct from the latest sync. Compare future reads with the submitted daily fingerprints and billing details, even after closure. Reopening retains that reference until the user withdraws submission. Preserve the original TSV in encrypted local storage and encrypted backups. Never reconstruct an original from current worklogs.

## Jira and exports

See [Connect Jira](README.md#connect-jira) for permissions and [Send the timesheet](README.md#send-the-timesheet) for the export workflow.

Only a successful online read less than five minutes old enables exports. The active month's worklogs and daily fingerprints must come from the same Jira read. If Share replaces that history, keep the previous entries for offline viewing only and refresh Jira before exporting, even if the total hours match.

Sum worklogs in seconds. Show nonzero seconds in day details and preserve exact durations in the TSV. A compact calendar cell must distinguish work under a minute from zero. Compare Jira worklog IDs as strings across pages and direct lookups. Flag potential duplicates without discarding distinct Jira IDs. Reject an inconsistent page total rather than publishing a partial snapshot. Users attach documents and send the email themselves.

Jira editing requires opt-in, an online sync and explicit confirmation for every entry. Only create, edit or delete the signed-in user's worklogs. Check issue permissions, verify ownership and detect changes before editing or deleting. Confirm deletion against the original entry. Keep the issue estimate unchanged. Never retry a write automatically; refresh and flag uncertain outcomes.

## Device setup, backups and Share sync

See [Encrypted backups](README.md#encrypted-backups) for pairing, recovery and conflict resolution.

Keep profiles encrypted locally. Portable backups exclude credentials, session keys and the raw Jira cache.

Only an explicitly created setup link can transfer credentials and device preferences. Encrypt it with the current local password, consume it from the URL fragment and require the password even on a trusted device. Preserve existing profiles. Initial Share recovery must read one unambiguous backup without writing to Share. Keep persistent sign-in and notification permission specific to the target device.

Expire setup links after ten minutes. With Share, generate a QR locally for the same single-use link. Claim its ticket only after password verification and reject concurrent claims. Without Share, offer a time-limited link only. Give each syncing profile a new device ID.

Keep encrypted check-ins separate from backup retention. Report the last known sync issue and token expiry. A remote disconnect clears the saved credentials, cached worklogs and remembered session on the next online check. Preserve settings and archives. Record the publishing device and changed fields in each new version, and recheck retained backups during sync after 24 hours or a size change. Stop before publishing or pruning on verification failure.

Before restoring an encrypted file, compare the local data it would replace with the data at preview time. For Share restores and conflict resolution, also verify the remote revision. Check inside the save operation and require a new preview if either changed. Navigating the calendar or refreshing identical Jira data does not invalidate a preview.

Share sync is optional and disabled by default. Use a private project and a separate backup password per user. Encrypt in the browser and verify each upload by reading it back. Include all saved years and fill missing Jira totals for this and last year while connected. Keep five full versions, deferring cleanup during conflicts. Preview existing data on first connection. Merge independent edits against a common baseline, treating each month's invoice, closing and original file as one unit. Ask about conflicting changes or missing baselines. Preserve each device's selected month, date, amount visibility, calendar preferences and school region.

## Local access and updates

Refresh an untouched Settings form when another tab or Share updates the profile. Preserve a local draft and merge only its edited settings into the latest profile. If the same setting or a value it depends on changed in the meantime, ask the user to review the latest values before saving.

Check calendar edits against the affected dates and notes as they were when editing began. Check a leave transfer against the receiving year's allowance and carryover as reviewed. An Undo action in a notification belongs to that specific edit; it must never undo a newer change from another tab.

Keep the typed B2B rate when switching contract types within a draft. An explicit Jira expiry date takes precedence over the suggested date, even if the token is edited again. Protect independent private-date and Share drafts when leaving Settings, without persisting unfinished credentials.

Require a password on open by default. Offer “Keep me signed in” at setup and unlock for one trusted browser profile across updates. Keep the submitted choice fixed during verification. A late Jira response after leaving setup must not create, open or remember a profile. Lock, inactivity expiry and a password change all revoke the remembered session. Check for new versions every four hours while open and on demand in Settings. Let the user activate an available update.

On supported devices, allow a platform passkey to unlock the local profile after user verification. Require the current password to enroll. Keep the WebAuthn PRF-wrapped key local, retain password access and clear the binding on password change or remote disconnection.

## Notifications and reminders

Track B2B invoices from the current Warsaw month on first use, independently of the displayed month. Invoices become due on the last scheduled working day, excluding leave and time off for extra work. If there are no scheduled workdays, use the first day of the next month. Show the in-app alert even when browser notifications are off or permission is denied. Carry outstanding invoices forward until the user confirms each one in the Invoice step of Monthly summary. Keep Month totals free of invoice confirmations and show the recorded net amount and confirmation time in the closed month's summary.

Browser reminders require opt-in in Settings, notification permission, and an open, unlocked tab. Send one reminder per day at or after 09:00 Warsaw time covering all outstanding invoices.

The local notification center works independently of browser permission. Keep the latest 100 items, including resolved reminders. Snoozing suppresses the reminder until the next Warsaw date. Alert for unconfirmed planned leave within 14 days and unclaimed Saturday holidays in this or the preceding month. Group these in a separate opt-in daily browser notification.

“Mark all as read” covers the items in the inbox at click time, including reminders already displayed but not yet persisted. Later arrivals stay unread.

Offer a separate daily hours reminder from the third-to-last scheduled workday through month-end. Check fresh data for the current Warsaw month against the target through yesterday, regardless of the viewed month.
