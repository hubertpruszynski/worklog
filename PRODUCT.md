# CO3 Worklog

Web utility for CO3 staff reconciling their personal Jira worklogs during the month and sending an English timesheet to accounting. React components built by Vite into static files served under a dedicated HTTPS path. No application server or shared database.

Show the entire month, including weekends, in a single desktop viewport. Selecting a day reveals its entries without moving other dates. Double-clicking edits that date. Use Warsaw dates, Polish public holidays and full-day exceptions. Color each date independently. Warn about missing time only when all logged hours, including overtime and weekend work, fall short of the target through yesterday or the end of the selected month, whichever comes first. Flag work on leave separately.

Apply contract and rate changes from the selected month until the next saved change. Preserve earlier months. For B2B, only unpaid leave reduces the invoice amount. Time off for extra work reduces required hours but stays in the working-day count used for [invoice proration](README.md#contracts-and-invoice-amounts). UoP has no invoice.

Adjust the plan and hours alerts only for the immediately preceding calendar month, and only while it is submitted and closed. Subtract that month's submitted hours minus its unadjusted requirement from the new plan. Reopening removes the adjustment. Later Jira edits must never silently change the submitted balance. Keep raw requirements, annual totals and invoice calculations independent of this adjustment.

Forecast the plan over remaining scheduled days, including today. Estimate pace from completed days. Clip weekly balances at month boundaries and include only completed Warsaw days in both logged and required hours. Keep daily and monthly history separate from the six-month detailed cache. Save each completed month during year sync and preserve it on cancellation or failure. For year-to-date balances, compare the logged hours of covered months with the hours due through yesterday.

Allow ranges across months and years. Paid leave, unpaid leave and time off for extra work always skip weekends, Polish public holidays and manually marked holidays, even when a weekend or statutory holiday was marked as a working day. Preview the effects per month and year. Subtract both used and planned paid dates from the annual allowance. Unpaid leave and time off for extra work never use the allowance. Keep private notes out of accounting reports.

Apply the same Saturday holiday policy to B2B and UoP. Link each statutory Saturday holiday to at most one working day off, including across devices. Exclude Sundays. Prefer the holiday's own month, then offer the following month only with confirmation of a shared settlement period. Rank longer breaks first within each month. Remove eight required hours without consuming paid leave or changing B2B proration.

Plan continuous breaks by maximizing days off within a paid leave budget or minimizing paid leave for a minimum length. Break ties with lower cost or a longer break respectively. Include adjacent weekends and holidays within the search range. Existing time off costs nothing extra, explicit working days break the streak, and each year's remaining allowance limits new paid dates. Offer up to five distinct, non-overlapping alternatives. Apply only the chosen new dates.

For a whole year, maximize days in non-overlapping breaks that meet the minimum length and require new leave. Respect the reserve. Break ties by school winter break coverage, then fewer trips. Apply and undo the chosen year as one edit. Carried days are part of the allowance, not an extra pool. Count paid dates through the configured deadline against them first and warn 60 days before it if any remain.

School breaks are an optional overlay. Apply date corrections first, then verified MEN dates, then unambiguous OpenHolidays results. Winter dates depend on both province and year. Compare public holidays by date and report differences without changing the Polish work calendar, Saturday entitlements, leave or pay.

The day card follows the selected date. Bundle Polish name days and historical events for offline use. Draw from all historical topics without repeating an event until the anniversary's pool is exhausted. Link to the event source and license in the expanded card. Use only free, keyless services for city search, weather, air quality and fun holidays. Keep the city device-local and never request geolocation. Skip dates without a playful match. Treat celebrations and historical events as trivia, independent of statutory holidays, worklogs and billing.

Clicking any displayed amount hides or reveals all amounts across the app, including Settings and the monthly summary. Remember this choice per profile.

Use the official CO3 identity. Make every operation keyboard accessible and label status in words. Show when data was retrieved. Keep profiles encrypted locally. Portable backups exclude credentials, session keys and the raw Jira cache. Only a successful online read less than five minutes old enables exports. Preserve exact durations in the TSV. Flag potential duplicates without discarding distinct Jira IDs. Users attach documents and send the email themselves.

Jira editing requires device-local opt-in, an online sync and explicit confirmation for every entry. Only create or edit the signed-in user's worklogs. Check issue permissions, verify ownership and detect changes before editing. Keep the issue estimate unchanged. Never retry a write automatically; refresh and flag uncertain outcomes.

Resume month closing at the first incomplete step: confirm hours and any B2B net amount, download the current TSV, confirm the invoice for B2B, then prepare and manually confirm the email. Let users copy invoice fields and optionally open their invoicing app without transferring billing data. Record the issued amount and require new confirmation if it changes.

Keep the submitted report distinct from the latest sync. Compare future reads with the submitted daily fingerprints and billing details, even after closure. Reopening retains that reference until the user withdraws submission. Preserve the original TSV in encrypted local storage and encrypted backups. Never reconstruct an original from current worklogs.

Share sync is optional and disabled by default. Use a private project and a separate backup password per user. Encrypt in the browser and verify each upload by reading it back. Include all saved years and fill missing Jira totals for this and last year while connected. Keep five full versions, deferring cleanup during conflicts. Preview existing data on first connection. Merge independent edits against a common baseline, treating each month's invoice, closing and original file as one unit. Ask about conflicting changes or missing baselines. Preserve each device's selected month, date, amount visibility, calendar preferences and school region.

Require a password on open by default. Offer “Keep me signed in” at setup and unlock for one trusted browser profile across updates. Lock, inactivity expiry and a password change all revoke the remembered session. Check for new versions every four hours while open and on demand in Settings. Let the user activate an available update.

Track B2B invoices from the current Warsaw month on first use, independently of the displayed month. Invoices become due on the last scheduled working day, excluding leave and time off for extra work. If there are no scheduled workdays, use the first day of the next month. Show the in-app alert even when browser notifications are off or permission is denied. Carry outstanding invoices forward until the user confirms each one in the Invoice step of Monthly summary. Keep Month totals free of invoice confirmations and show the recorded net amount and confirmation time in the closed month's summary.

Browser reminders require opt-in in Settings, notification permission, and an open, unlocked tab. Send one reminder per day at or after 09:00 Warsaw time covering all outstanding invoices.

Offer a separate daily hours reminder from the third-to-last scheduled workday through month-end. Check fresh data for the current Warsaw month against the target through yesterday, regardless of the viewed month.
