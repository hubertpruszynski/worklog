# CO3 Worklog

Web utility for CO3 staff reconciling their personal Jira worklogs during the month and sending an English timesheet to accounting. React components built by Vite into static files served under a dedicated HTTPS path. No application server or shared database.

Show the entire month, including weekends, in a single desktop viewport. Selecting a day reveals its entries without moving other dates. Double-clicking edits that date. Use Warsaw dates, Polish public holidays and full-day exceptions. Color each date independently. Warn about missing time only when all logged hours, including overtime and weekend work, fall short of the target through yesterday or the end of the selected month, whichever comes first. Flag work on leave separately. Keep B2B proration separate from required hours. UoP has no invoice.

Use the official CO3 identity. Make every operation keyboard accessible and label status in words. Show when data was retrieved. Keep credentials, settings and one offline month encrypted locally per account. Only a successful online read enables exports. Users attach documents and send the email themselves.

Require a password on open by default. Offer “Keep me signed in” at setup and unlock for one trusted browser profile until Lock, including across updates. Check for new versions every four hours while open and on demand in Settings. Let the user activate an available update.

Track B2B invoices from the current Warsaw month on first use, independently of the displayed month. Remind once daily from 09:00 Warsaw time starting on the last scheduled working day, excluding leave and days off in lieu. Continue across months until the user explicitly marks each invoice as issued. Configure browser reminders in Settings, and confirm individual invoices in the month totals or summary. Reminders require opt-in and an unlocked tab.
