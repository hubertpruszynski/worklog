# CO3 Worklog

CO3 Worklog helps you review your Jira hours, record leave, and prepare a monthly timesheet for accounting. For B2B contracts, it also calculates the net invoice amount.

The app uses React and Vite. Your browser fetches your own worklogs from `cococo.atlassian.net` through the Atlassian API. The web server only serves static files. You enter your Jira token and monthly rate in the app after deployment.

## Run locally

Use Node.js 24 and npm. From the project root, run:

```sh
npm ci
npm run dev
```

Open the URL Vite prints in the terminal. To run the tests and preview the production build, including offline support:

```sh
npm test
npm run build
npm run preview -- --base /worklog/
```

## Deploy to share.co3.io

### Using the Share API

`npm run deploy` builds the app and publishes it to the root of the Worklog project (`01MB0QKE744ZTKJJSRV1PW8TPJ`). Set `SHARE_API_KEY` to the key from the project's **API** tab. This deployment key is separate from your Jira token and the credentials visitors use to access the site.

On macOS with zsh, enter the key without saving it in your shell history:

```zsh
read -rs 'SHARE_API_KEY?Share API key: '
SHARE_API_KEY="$SHARE_API_KEY" npm run deploy
unset SHARE_API_KEY
```

`deploy.js` uploads the assets first, followed by `index.html` and finally `sw.js`. It verifies the uploaded paths and file sizes. Older files in `assets/` stay available to tabs that still use them. Keep the key out of `src/`, `public/`, and `VITE_*` variables.

### GitHub Actions

The **Worklog** workflow runs `npm ci`, the tests and a production build on every push and pull request. To publish from GitHub, set `SHARE_API_KEY` under **Settings → Secrets and variables → Actions** in the repository. Then choose **Actions → Worklog → Run workflow**, select `main` and enable **Publish to Share**. Only this manual step uses the key and uploads the verified build.

### Manual deployment

1. Run `npm run build` and upload **the contents of `dist/`** to a dedicated directory such as `https://share.co3.io/worklog/`. Include the web manifest, both app icons and the complete `assets/` directory. The app uses relative paths, so you can choose a different directory name.
2. Serve the app over HTTPS at a URL with a trailing `/`. Serve `index.html` for the directory and return `sw.js` and the JavaScript modules with a JavaScript MIME type. Set `Cache-Control: no-cache` for `index.html` and `sw.js`. For updates, upload the assets before `index.html` and `sw.js`, or replace the entire directory atomically.
3. Open the site online and [connect Jira](#connect-jira). Look for **Jira synced**, compare a familiar day's entries with Jira, and download the TSV. Then reload offline and unlock your profile. The saved month should be visible and exports should be disabled.

### Install on macOS

Open the deployed site online. In Safari on macOS Sonoma or newer, choose **File → Add to Dock**. In Chrome, use the install icon in the address bar or **Cast, save, and share → Install page as app**. If the installed app uses separate storage, connect the same Jira account and [restore a backup](#encrypted-backups).

**Settings → App → Theme** lets you choose **System**, **Light** or **Dark**. The change applies immediately and is saved with the profile. The lock screen follows the system.

Search Settings by feature name and press Enter to jump to the first result. Under **App → Calendar & side panel**, select **Compact** or **Comfortable** and choose whether to show weekly balances, the planner button, day comments, the forecast, leave totals and the invoice. These display preferences and the preferred school region are local to this device. Hiding a feature does not change calculations.

### App updates

An open tab checks for updates every four hours. If the browser suspends the tab, Worklog catches up on missed checks when you return. **Settings → App** shows the release number and an eight-character build fingerprint. Choose **Check for updates** to check manually.

After an upgrade, **What’s new** shows all releases since the last one you acknowledged, newest first. For example, going from v1.1.0 to v1.3.0 shows v1.3.0 and v1.2.0. Expand a version, then a feature, to read its notes. Open **Settings → App → What’s new** for the full history. New profiles and rebuilds of the same version skip the popup.

When an update is ready, **Update to new version** appears in Settings and in the header, even when your profile is locked. Save your changes in all tabs before clicking it. The app activates the new version and reloads.

An online reload fetches the latest HTML from the server. Offline, the service worker uses the last installed version. It caches only build files under the app's directory. Moving the app to a different URL path gives it a separate local database.

If you still see the previous version, reload online and click **Update to new version** (formerly **Update**). You can also close all Worklog tabs after the update downloads and reopen the app. To check the deployment without using your existing cache, sign in to the hosting site in a private window. **Clearing site data deletes your saved profiles.**

### Verify an upgrade

When changing updates, caching, or profile storage, test two different production builds at the same URL in the same browser profile. Keep the existing tab open and preserve site data throughout.

1. On the previous build, sync a test profile. Note the selected month, a calendar change, and whether **Keep me signed in** is enabled.
2. Serve the new build at the same path. In the original tab, choose **Settings → App → Check for updates** (under **App updates** on older builds). Confirm that **Update to new version** appears without a manual reload.
3. Activate the update. Verify that the new build loads and the sign-in choice still applies. Unlock if prompted, then check that the selected month and calendar change are intact. For a version change, verify all unseen releases appear once, including any skipped versions. Dismiss the popup and reload to check it stays closed.
4. After **Jira synced** appears, go offline and reload. Confirm that you can view the saved month but cannot download a TSV, copy an email, or open a Gmail draft.
5. Reconnect and verify that a successful sync restores the export and email actions.
6. Open the same profile in a second tab. Change an invoice status or a calendar mark. Verify the first tab updates. Delay a refresh in one tab, complete a refresh with newer entries in the other, then release the older request. Both tabs should retain the newer total.

## Connect Jira

1. In your [Atlassian account settings](https://id.atlassian.com/manage-profile/security/api-tokens), select **Create API token with scopes**, choose Jira, and grant `read:jira-user` and `read:jira-work`.
2. Enter your Atlassian email address and token in Worklog. Choose **B2B** and enter your monthly net rate in PLN, or choose **UoP** for an employment contract. Create a separate local password of at least 10 characters.
3. Check **Token expiry date** against Atlassian. For a new token, Worklog suggests 365 days from today. This is an estimate, not a date returned by Jira. For an existing token, enter the actual expiry in **Settings → Jira**. Worklog shows an in-app warning starting 14 days before that date.
4. In **Settings → Profile**, edit the name used in reports. Switch to **Jira** to replace an expired token or add issues under **Extra Jira issue keys**. JQL searches only the latest 1,000 worklogs per issue. Worklog fetches the listed issues directly and counts duplicate entries only once. **Save settings** applies edits from both tabs.

Your browser must allow IndexedDB and connections to `https://api.atlassian.com`. If sync fails, check the token's expiry date and scopes, your access to the issues, and any CORS or CSP errors in the browser. After correcting the settings, click **Refresh**.

Worklog searches with `GET /search/jql` and uses `nextPageToken` for pagination. Reads retry up to twice on network errors, timeouts, rate limits and temporary server failures. Worklog uses Jira's `Retry-After` header when available, otherwise waits one second and then two. If Jira asks for more than a minute, Worklog tells you when to try again. A failed month sync preserves the last complete snapshot.

### Add or edit your Jira worklogs

Editing is off by default. Use one token with both read scopes above and `write:jira-work`. In **Settings → Jira**, enable **Add and edit my worklogs** and save. This setting stays on this device. Worklog checks your permissions on the issue, but Jira does not expose the token's scopes through that check.

After a successful sync, select a day and choose **Log time**. Pick a recent issue, type at least two characters to search Jira by key or title, or enter the full key directly. To edit an existing entry, use its edit button. Enter a Warsaw start time, duration (for example `1:30`) and optional comment. Choose **Review change**, then **Add to Jira** or **Update in Jira**. Changing an existing comment replaces its formatting. The remaining estimate stays the same.

Worklog refreshes after saving and never retries a write automatically. If Jira does not confirm the change, check the issue in Jira before trying again. For a `403`, check the token scopes and issue permissions. If Jira blocks the browser request with `XSRF check failed`, log time in Jira directly.

## Review a month

### Calendar and hours

The first time you open Worklog, it shows the current month in Warsaw. After that, it restores the last month you selected for that profile. Each entry counts toward the day it started in `Europe/Warsaw`, even if it ended after midnight.

Click a date to see totals by Jira space, using the prefix of each issue key. Worklog remembers the selected date for each month. Expand a space for issue titles, Warsaw start times, durations and worklog comments. Use the copy icon beside an issue key to copy it. **Expand day** opens a larger view where you can move between days, edit the schedule and expand or collapse all spaces. Press Escape to return. Comments are stored in the encrypted cache and excluded from the TSV, email and portable backup.

Press `/` to find worklogs by issue key, space, title or comment. Combine the text with a filter for missing hours, overtime, leave, weekend work or potential duplicates. Non-matching days dim. The search bar counts matching days and hours; billing and exports still cover the whole month. Press Enter in the search field to select the first match.

Open **Settings → Help** for keyboard shortcuts. Use **Cmd+K** or **Ctrl+K** for Quick actions. Outside dialogs and text fields, `T` goes to today, `R` refreshes Jira and the arrow keys move by day or week. Left and right also work in the expanded day view.

A highlighted day number marks today. An outline marks the selected day. Swipe across the calendar on a touch screen to change months. Click **Current month** to return. Press `F` or use the expand icon in the header to hide the side panel and open selected days in a dialog. Press Escape to return. The status bar identifies a **Past month** or **Future month**. For a past B2B month, **Invoiced** means you checked **Invoice issued**.

**Required** is eight hours per scheduled workday for the full month. The status bar counts all logged time, including overtime and work on days off. It checks hours due through yesterday in Warsaw for the current month, the full target for past months and zero for future months.

**Plan** adjusts that target only if the immediately preceding calendar month was submitted and closed. A 3 h shortfall adds 3 h to the plan; a 3 h surplus subtracts 3 h. The balance uses submitted hours minus that month's unadjusted requirement. It affects progress, alerts and forecasts, never Jira entries, invoices or the annual total. Reopening the previous month removes the adjustment. For older reports, Worklog shows **unavailable** if it cannot verify the original totals.

Day colors show individual results regardless of the monthly balance:

- **Red:** a past workday with no entries.
- **Amber:** a short workday or time logged while on leave.
- **Pale green:** time logged on a day off.

All entries count toward the total and appear in the TSV. A separate warning about work logged on leave does not block the export.

Double-click a date or select **Edit day** to change the schedule or add a private note. Notes stay out of reports and email. To select a range, click the first day and Shift-click the last, or use **Mark days** and set both dates, even across months or years.

Paid leave, unpaid leave and **Time off for extra work** skip Saturdays, Sundays, Polish public holidays and manually marked holidays. A working-day override does not turn a weekend or Polish holiday into a leave day. Use time off for extra work for a day such as a Monday after working on Saturday. **Use calendar** restores the default Polish work calendar.

Before saving, review the skipped days, hours and B2B invoice changes by month and the paid leave balance for each year. Exceeding an allowance shows a warning. Choose **Undo** after saving or **Undo last calendar change** in Quick actions. To undo several edits, open **Mark days → Calendar history** and select the oldest change to reverse. Worklog retains the last 20 edits to marks and notes.

**Month totals** shows the hours left and the average needed over the remaining scheduled days, including today. Based on completed days, it estimates the date you will meet the plan or the shortfall at month-end. If you are ahead, it shows how much shorter today can be if you log eight hours on each later workday.

**Balance** on desktop and **Monthly summary → Breakdown → Weekly balance** compare logged hours with scheduled hours for completed days only. Each Monday–Sunday week starts no earlier than the first of the month and ends no later than yesterday in Warsaw. Today’s hours and target are both excluded. **OK** means the weekly target so far is met, **Short** shows a deficit, and a dash means there are no completed days or no data.

### Day card

Select a date to see its Polish name days, even offline. Open the card to see all names or search for a city in Poland. **Remove city** stops weather requests. To hide the entire card, turn off **Settings → App → Calendar & side panel → Day card**.

**Fun holidays** highlights one unusual occasion and lists the other matches under **Just for fun** when you open the card. The browser filters [A Day Is a Holiday](https://github.com/james-see/everydayisaholiday/blob/main/docs/holidays.json) by topic, prioritizing playful traditions and international celebrations. It caches the filtered list locally for seven days and keeps it available offline. The source uses recurring month and day pairs, so some observances may move in a particular year. These dates never change working hours, leave or invoices. Turn off **Fun holidays** in the same settings section to hide the celebrations.

**On this day** draws an event each time you open the card. Choose **Another event** to keep exploring the same date. The browser remembers which events it has shown for that anniversary until it runs out, including across reloads. The offline collection covers all 366 dates and links to the corresponding English Wikipedia pages. Events must predate the selected anniversary and must already have happened today.

Event text by Wikipedia contributors, filtered and reformatted from [wikipedia-onthisday](https://github.com/mneedham/wikipedia-onthisday/blob/9f30eae49675c8e71453b332f83a6b6b3bb297d4/NOTICE.md), is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). To regenerate the separate data file, run `node import-history.js /path/to/events.jsonl` with that snapshot. The importer checks dates, sources and licensing, excludes synthetic and future rows, and skips duplicates and entries marked as uncertain or needing citations. These checks do not independently verify every historical claim.

Today shows current model estimates. Other days show the high temperature and peak European Air Quality Index (AQI). Open the card for the temperature range and numeric AQI. Data availability varies: Worklog requests dates from 2023 through the next 13 days for weather and three days for air quality.

The card never requests device location. Search sends only the city query and search options to Open-Meteo. Once you choose a city, weather and air requests use its coordinates rounded to two decimal places. The choice stays in the encrypted profile on this device, outside backups and Share sync.

Sources: [Polish name days](https://github.com/peterknezek/name-day-calendar) (MIT), [Open-Meteo](https://open-meteo.com/), [CAMS ENSEMBLE](https://atmosphere.copernicus.eu/) and [GeoNames](https://www.geonames.org/). The keyless API is free for [non-commercial use](https://open-meteo.com/en/terms).

### Year overview and leave

Click the month name to open **Year overview**. Switch tabs with a click or the left and right arrow keys. Changing the year keeps the current tab.

- **Overview** shows the average per worked day, weekends worked, issued B2B net amounts and a monthly chart. The year-to-date balance uses the target through yesterday for months with daily totals. The chart and table use full monthly targets.
- **Months** shows hours, balances, invoices and closing statuses. Click a month to open its calendar. A dash in **Logged** means no saved data.
- **Leave** shows your remaining allowance, dates and the leave planner.
- **Projects** shows time by Jira space. Open **Compare months** to compare a month with the previous one, including December when you select January.
- **Worklogs** (`Y` from the calendar) searches issue keys, titles and comments. Choose **Load missing entries** to search beyond the months cached on this device. The coverage indicator counts months with individual entries available, not just saved totals. Pick a frequent issue to filter by its exact key, an issue link to open Jira or a date to open the calendar. Extra entries stay in memory until you change years or close the overview.

**Sync other months** loads missing or outdated months through the current month, skipping the open calendar month, which refreshes separately. Each completed month is saved immediately. After cancellation or a failure, try again to resume, skipping still-fresh results. **Download year TSV** requires all elapsed months in that year to have synced within five minutes. It includes monthly totals, statuses and time by space. Hiding amounts also removes the net column from the file.

To set your annual allowance, open a month in that year and enter **Paid leave allowance** in **Settings → Profile**. Paid days through today count as used; future paid days count as planned. Both reduce the remaining allowance. Unpaid leave and time off for extra work are listed separately.

Include any carried days in the total allowance. Under **Carried leave**, enter how many of those days came from last year and set the deadline. Paid leave booked through that date uses carried days first. The calendar warns you from 60 days before the deadline if any remain unplanned.

### Plan leave

Click **Plan leave** above the calendar or press `P`. Search up to two years at a time. Choose **Longest break** to set a paid leave budget or **Fewest leave days** to set a minimum trip length, such as 14 consecutive days.

For several trips, open **Year plan**. Enter the available days, how many to keep in reserve and the shortest acceptable break. Worklog maximizes the total days in separate breaks. For equally long plans it favors dates during the selected province’s winter break. Review **Dates to book** before adding all proposed paid days. One **Undo** reverses the entire plan.

**School breaks & holidays.** In **Settings → App**, enable **Show school breaks in calendar and planner**. Underlined dates show spring, summer and Christmas breaks. Select a province to include winter break. Select a day to see the name. The year planner can still prioritize winter break when the general overlay is off.

Use the year arrows in the same settings section to review sources, edit a date range or restore automatic dates. Corrections stay in the encrypted profile on this device. The built-in [MEN calendar](https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego) includes winter dates for all 16 provinces in 2026–2028 and national breaks for [2025/26](https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego-20252026) and [2026/27](https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego-20262027). Worklog uses [OpenHolidays](https://www.openholidaysapi.org/) ([ODbL](https://opendatacommons.org/licenses/odbl/1-0/)) for missing dates only when the result is unambiguous. Missing dates can be entered manually.

With the overlay enabled, the browser requests Polish school and public holidays by year from `https://openholidaysapi.org`. It sends no profile, province or Jira data. Public dates are cached locally for offline use and refreshed when viewed after seven days. Settings flags any differences from Worklog’s statutory holiday calendar. These checks and school breaks do not change hours, leave balances or invoices.

**Saturdays** lists Polish public holidays falling on a Saturday, how many you have booked and how many still need a date. For both B2B and UoP, choose a working day in the same month, including before the holiday. The longest breaks appear first. Next-month dates require confirmation that both dates fall in the same settlement period. Agree the date before recording it. You can also link an existing day off or replace paid leave to return a day to your allowance. A new day off reduces required hours by eight without reducing B2B pay. Sunday holidays do not qualify.

Compare up to five non-overlapping alternatives. For example, in Poland, 30 October–14 November 2027 gives 16 days off for 8 paid days with a standard schedule. Select a row to see the dates, hours and remaining allowance. **Long weekends** lists breaks over the next 12 months, including those that need just one day to bridge a gap. Select **No extra leave only** for free breaks.

**Save plan** keeps an alternative in **Saved** without changing your allowance. **Calendar (.ics)** downloads a private all-day event for the entire break to import into Apple Calendar or Google Calendar. Only **Add paid leave** marks new paid days in Worklog. It does not submit a leave request. Use **Undo** to reverse the change.

### Contracts and invoice amounts

Contract and rate changes in **Settings → Profile** apply from the selected month until the next saved change. For B2B, Worklog calculates the net invoice amount as:

`monthly net rate × (working days − unpaid leave days) / working days`

Worklog rounds only the final amount to the nearest 0.01 PLN. Time off for extra work reduces required hours but does not change the daily rate. For example, with 21 working days, one day off for extra work, and one day of unpaid leave, the invoice amount is 20/21 of the monthly rate. UoP contracts have no invoice.

For B2B, click the unpaid count in **Month totals** or open **Unpaid leave calculator** in Quick actions. Enter additional unpaid days to compare the current net amount, reduction, new net amount and required hours without editing the calendar.

Click any displayed amount to replace all amounts with **Hidden**. Click **Hidden** to show them again. Your profile remembers this choice. To edit the rate, show the amount in **Settings → Profile** and click the pencil icon.

The copy button next to a visible **Net invoice** copies a plain number with two decimal places, such as `12345.67`.

### Send the timesheet

**Monthly summary** refreshes Jira when the saved data reaches five minutes old, including while the dialog is open. Wait for the refresh before exporting. If it fails, choose **Retry**.

Open **Monthly summary → Summary** to resume the first unfinished step for this month. Select any completed step to revisit it.

1. **Review** the hours and leave. For B2B, expand **Net invoice** to check the calculation. Confirm the hours and, if applicable, the net amount. Shortfalls and warnings are advisory.
2. **Report** shows the file name, your name and the worklog count. Choose **Download TSV**. Worklog records the download time. Each row contains `Date`, `Name`, `Issue key`, `Issue summary` and `Duration` (`HH:MM`, with seconds when needed). Format the spreadsheet total as `[h]:mm:ss`.
3. **Invoice** (B2B only) lets you copy the net amount, billing month, period end and today's Warsaw date. Issue the invoice in your own app, check the issue date and select **Invoice issued**. The wizard skips this step if the same amount was already confirmed.
4. **Email** shows a preview. Choose **Copy email** or **Open in Gmail**, attach the TSV and any B2B invoice, then send the message yourself. Check the confirmation only after sending. Opening a draft does not mark the month as submitted.

For an optional shortcut, go to **Settings → Profile**, choose **Use iFirma** or enter an HTTPS address, then **Save settings**. The Invoice step opens that address in a new tab without sending billing details. In iFirma, you can choose **Wystaw podobną** on a previous invoice and update the dates and amount. Leave the address blank to use just the copy buttons.

**Worklog health** flags entries over 12 hours, days over 24 hours, future entries, work on leave, possible duplicates with the same issue, start and duration, and changes since submission. Click a date or Jira key to investigate, then mark the warning **Reviewed**. All distinct entries still count in the totals and export.

Under **Breakdown**, expand **Jira projects** for time by project and issue. **Changes since previous sync** compares two consecutive successful reads of the same month by Jira worklog ID.

### Close a month

After email confirmation, review the timestamps and choose **Close month**. **Month archive** shows submitted hours, leave, the B2B invoice amount and issue date, and any differences from current Jira data. **Download original TSV** retrieves the exact file saved or restored from a backup, even after Jira changes. Reports downloaded before v1.7 have no archived file. If the report changes before submission, confirm the new totals and download a fresh TSV. If the issued amount changes, check the invoice and confirm **Corrected invoice issued** after correcting it.

Later syncs compare each day's worklogs with the submitted report. Changes to your name, contract or calendar also trigger a warning. To correct a closed report, choose **Reopen month**, then **Undo email confirmation** and follow the steps again. Reopening alone keeps the submitted reference.

## B2B invoice reminders

1. In **Settings → Reminders**, switch **Invoice reminders** to **On** and allow browser notifications for the site. The switch takes effect immediately for your profile. You can turn it on or off without clicking **Save settings**.
2. Starting on your last scheduled workday of the month, Worklog sends one reminder a day at or after 09:00 Warsaw time, including weekends. It accounts for Polish public holidays, manual calendar changes, leave, and time off for extra work. If you have the entire month off, the invoice becomes due at the start of the next month.
3. Click **Invoice due** to open the oldest outstanding month's summary. Check **Invoice issued** in the **Invoice** step. Before confirming the email, you can revisit that step and uncheck it to resume reminders. Downloading the TSV or opening Gmail does not mark the invoice as issued.

Tracking starts with the current Warsaw month when you first unlock the profile with this feature, regardless of which month you are viewing. Unconfirmed B2B invoices carry over into later months. One notification covers all outstanding invoices. Worklog encrypts their status in your local profile.

Browser notifications require an open Worklog tab and an unlocked profile. If the browser suspends the tab, Worklog checks for reminders when you return. Closing the tab stops scheduled checks. The in-app alert works even if you decline browser notifications.

## Missing hours reminders

Turn on **Settings → Reminders → Missing hours reminders** separately for either contract type. Starting on the third-to-last scheduled workday, Worklog checks the current Warsaw month at or after 09:00, even while you view a different month. It sends at most one notification per day through month-end if fresh Jira data shows a shortfall against the target through yesterday. Keep Worklog open, online and unlocked.

## Local data and offline use

Worklog encrypts each profile's token, settings, calendar changes, notes, reconciliation history and up to six recently viewed months of worklogs in IndexedDB. Other unlocked tabs with the same profile pick up saved changes automatically via `BroadcastChannel`. You cannot recover a forgotten local password. Clearing site data removes all local profiles, including settings and calendar changes.

- **Lock** locks the profile and removes any saved session key. It also locks the same profile in other open tabs that support `BroadcastChannel`. Your Share hosting session stays active.
- **Disconnect Jira** removes the token and cached worklogs. Encrypted reports, leave and settings stay in this browser. You can revoke the token in Atlassian.
- **Delete local profile** removes the entire profile from this browser.

By default, Worklog asks for your password after each reload. On a trusted device, select **Keep me signed in** when creating or unlocking a profile. The browser remembers one profile across reloads, app updates and browser restarts until it locks. **Settings → App → Local security** lets you change your password or enable automatic locking after 5, 15, 30 or 60 minutes of inactivity. Both a password change and an idle lock end the remembered session and lock that profile across tabs.

For a remembered session, IndexedDB stores a non-exportable Web Crypto key instead of your password. Anyone with access to that browser can open the profile. Other scripts on the same origin as `share.co3.io` (same protocol, host, and port) can use the key to read the data. A separate URL path does not isolate storage.

Worklog syncs when you unlock a profile, switch months, reconnect to the internet, return to the tab after at least five minutes away, or click **Refresh**. Cached entries stay visible while the issue counter advances. **Cancel** stops the refresh without replacing the last complete result. Sync stops when you close the tab. Offline, you can review cached months, edit leave, and calculate invoice amounts. Exporting a TSV and preparing an email require a successful online refresh.

### Encrypted backups

Save pending changes and open **Settings → Backup & sync**. Both methods encrypt data in the browser with AES-GCM before it leaves the device. Backups include contract history, rates, name, extra issue keys, selected dates, notes, leave, saved plans, allowances, invoice and closing history, daily fingerprints, totals and original TSV files. TSVs contain issue titles and durations. Jira and Share credentials, session keys, browser permissions, undo history, worklog comments and cached entries stay local. Keep the backup password separately. A forgotten password cannot be recovered.

#### Download or restore a file

Open **Encrypted file**. Choose a password of at least 10 characters and download the `.backup` file. This works without Share. The maximum backup size is 50 MB. Files from before v1.8 still open and leave existing archived reports in place.

To restore, connect or unlock the same Jira account, choose **Restore from a file instead**, select the file and enter its backup password. Choose **Preview backup**, check the profile and counts, then **Replace local data**. The current browser's Jira credentials and local password stay in use. The detailed cache refills from Jira.

#### Optional Share sync

1. Create your own private project on [Share](https://share.co3.io/admin). Use its project ID and project API key, separate from the key used to deploy the app.
2. Select **Set up Share sync**. Enter the ID, API key and a dedicated backup password of at least 10 characters. Choose **Connect and sync**. Worklog stores the key and password in this device's encrypted profile. With no existing versions, it uploads the first copy.
3. On another device, connect the same Jira account and repeat setup with the same project and backup password. Preview the differences and choose **Use Share version** to import it or **Keep this device** to publish your local copy. The month, selected dates and amount visibility stay specific to each browser.

While the calendar is open and unlocked, Worklog checks Share after edits, on returning to the app, on reconnection and every five minutes. It waits until you close dialogs before syncing automatically. Offline changes stay local until the next successful sync. **Sync now** checks immediately. A Jira refresh with unchanged totals and ordinary calendar navigation do not create backup versions.

The Share status beside the calendar opens **Backup & sync**. After linking, independent edits merge automatically. For example, a note on one device and a leave day on another both survive. If two edits disagree, **Compare backups** lists the conflicting fields. Choose which device’s values to keep for those fields. The invoice, closing record and original report for one month stay together. If no common version can be identified, review the whole copies before choosing.

While linked and online with Jira available, automatic sync fills missing monthly totals from the start of last year through this month. It saves each completed month, so interrupted work can resume. Every backup includes all saved years. Check coverage in **Year overview**; a backup can be created before all totals have loaded.

Each upload writes a separate encrypted file under `worklog-backups/` for the Jira account. Worklog downloads, decrypts and compares it with the original data before retaining the latest five versions. Cleanup waits until conflicts are resolved. **Version history → Preview** lets you restore an older version as a new copy.

**Disconnect Share** stops syncing on this device and removes its saved Share credentials. Remote files remain. Reconnect to replace the API key. A 30-day reminder is available in **Settings → Reminders**.

## Project structure

- `src/main.jsx`, `src/Account.jsx`, `src/Days.jsx`, `src/Summary.jsx`, and `src/ui.jsx`: React views and forms. `src/Invoices.jsx` handles invoice confirmations and notifications.
- `src/month.js`: calendar, hour targets, invoice calculations, TSV export, and email text. `test/worklog.test.js` covers the business rules and Jira responses.
- `src/Overview.jsx` and `src/insights.js`: yearly history, leave, forecasts, weekly balances, project totals, duplicate checks and change comparisons. See `test/insights.test.js`.
- `src/LeavePlanner.jsx` and `src/planner.js`: comparing breaks and adding paid leave. See `test/planner.test.js`.
- `src/Holidays.jsx` and `src/holidays.js`: school dates, provincial coverage, local corrections and public holiday comparison. See `test/holidays.test.js`.
- `src/DayCard.jsx`, `src/namedays.txt`, `src/history.js`, `src/onthisday.json`, `src/funDays.js` and `src/weather.js`: offline name days and history, filtered celebrations, city lookup, weather and air quality. See `test/funDays.test.js` and `test/weather.test.js`.
- `src/backup.js`: encrypted profile export and validation on restore. `src/share.js`, `src/useShare.js` and `src/ShareBackup.jsx` handle optional versioned sync. See `test/share.test.js`.
- `src/jira.js`: REST requests, pagination, filtering and permission checks. `src/WorklogEditor.jsx` handles issue search, review and confirmation. See `test/jira-write.test.js`. `src/useWorklog.js` manages sync and queues local changes. `src/vault.js` handles encryption and IndexedDB storage.
- `src/style.css` and `DESIGN.md`: styles and design guidelines.
- `src/useUpdates.js`: update checks. After Vite builds the app, `build-worker.js` adds the asset list and cache version to the service worker in `src/sw.js` and writes the result to `dist/sw.js`.
- `src/releases.js`: release history. When bumping the package version, prepend a matching `v`-prefixed entry and retain older entries for users who skip releases. See `test/releases.test.js`.
