# CO3 Worklog

Web utility for CO3 staff reconciling their personal Jira worklogs during the month and sending an English timesheet to accounting. React components built by Vite into static files served under a dedicated HTTPS path. No application server or shared database.

Show the entire month, including weekends, in a single desktop viewport. Selecting a day reveals its entries without moving other dates. Double-clicking edits that date. Use Warsaw dates, Polish public holidays and full-day exceptions. Color each date independently. Warn about missing time only when all logged hours, including overtime and weekend work, fall short of the target through yesterday or the end of the selected month, whichever comes first. Flag work on leave separately.

Apply contract and rate changes from the selected month until the next saved change. Preserve earlier months. For B2B, only unpaid leave reduces the invoice amount. Time off for extra work reduces required hours but stays in the working-day count used for [invoice proration](README.md#contracts-and-invoice-amounts). UoP has no invoice.

Forecast the full monthly target over remaining scheduled days, including today. Clip weekly balances at month boundaries and include only completed Warsaw days in both logged and required hours. Keep historical monthly totals separate from the single detailed snapshot. For the annual paid leave allowance, distinguish used and planned dates and subtract both. Unpaid leave and time off for extra work never use the allowance.

Clicking any displayed amount hides or reveals all amounts across the app, including Settings and the monthly summary. Remember this choice per profile.

Use the official CO3 identity. Make every operation keyboard accessible and label status in words. Show when data was retrieved. Keep profiles encrypted locally. Portable backups exclude credentials and individual worklogs. Only a successful online read less than five minutes old enables exports. Preserve exact durations in the TSV. Flag potential duplicates without discarding distinct Jira IDs. Users attach documents and send the email themselves.

Require a password on open by default. Offer “Keep me signed in” at setup and unlock for one trusted browser profile until Lock, including across updates. Check for new versions every four hours while open and on demand in Settings. Let the user activate an available update.

Track B2B invoices from the current Warsaw month on first use, independently of the displayed month. Invoices become due on the last scheduled working day, excluding leave and time off for extra work. If there are no scheduled workdays, use the first day of the next month. Show the in-app alert even when browser notifications are off or permission is denied. Carry outstanding invoices forward until the user marks each one as issued in the month totals or summary.

Browser reminders require opt-in in Settings, notification permission, and an open, unlocked tab. Send one reminder per day at or after 09:00 Warsaw time covering all outstanding invoices.

Offer a separate daily hours reminder from the third-to-last scheduled workday through month-end. Check fresh data for the current Warsaw month against the target through yesterday, regardless of the viewed month.
