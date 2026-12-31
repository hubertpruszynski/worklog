# CO3 Worklog

CO3 Worklog helps you review your Jira hours, record leave, and prepare a monthly timesheet for accounting. For B2B contracts, it also calculates the net invoice amount.

The app uses React, Vite, Tailwind CSS and shadcn/ui. Your browser fetches your own worklogs from `cococo.atlassian.net` through the Atlassian API. The web server only serves static files. You enter your Jira token and monthly rate in the app after deployment.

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

For the optional browser check, build first, then run `npm install --no-save --package-lock=false playwright`, `npx playwright install chromium --only-shell` and `node checks/language.mjs`. It starts a production preview with mock Jira responses and checks that switching languages preserves the selected day, draft, focus and inbox state.

## Deploy to share.co3.io

### Using the Share API

`npm run deploy` runs the tests, including translation checks, before building and publishing to the root of the Worklog project (`01MB0QKE744ZTKJJSRV1PW8TPJ`). Set `SHARE_API_KEY` to the key from the project's **API** tab. This deployment key is separate from your Jira token and the credentials visitors use to access the site.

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

1. Run `npm test` and `npm run build` and upload **the contents of `dist/`** to a dedicated directory such as `https://share.co3.io/worklog/`. Include both language manifests, both app icons and the complete `assets/` directory. Serve `.bin` data files as `application/octet-stream`: the app decompresses these itself. The app uses relative paths, so you can choose a different directory name.
2. Serve the app over HTTPS at a URL with a trailing `/`. Serve `index.html` for the directory and return `sw.js` and the JavaScript modules with a JavaScript MIME type. Set `Cache-Control: no-cache` for `index.html` and `sw.js`. For updates, upload the assets before `index.html` and `sw.js`, or replace the entire directory atomically.
3. Open the site online and [connect Jira](#connect-jira). Look for **Jira synced**, compare a familiar day's entries with Jira, and download the TSV. Then reload offline and unlock your profile. The saved month should be visible and exports should be disabled.

### Install on macOS

Open the deployed site online. In Safari on macOS Sonoma or newer, choose **File → Add to Dock**. In Chrome, use the install icon in the address bar or **Cast, save, and share → Install page as app**. If the installed app uses separate storage, connect the same Jira account and [restore a backup](#encrypted-backups).

**Settings → Profile → Theme** lets you choose **System**, **Light** or **Dark**. The change applies immediately and is saved with the profile. The lock screen follows the system.

Choose **English** or **Polski** on the lock screen, in **Settings → Profile**, or with **⌘K / Ctrl+K**. Before unlock, Worklog remembers just the last language code. New profiles and older profiles without a language start with the browser language (Polish for `pl` variants, English otherwise), unless you choose a language during setup. Once unlocked, the encrypted profile takes precedence. Its language travels with Share sync, file backups and device setup links or QR codes. Both languages work offline. The browser controls when installed shortcuts refresh and which language system dialogs use.

Search settings and quick actions in either language, with or without Polish accents. Switching languages keeps Jira text, personal notes and names intact. The accounting email and monthly and yearly TSVs always use English. Invoice copy actions keep decimal points, ISO dates and English month names.

Choose a section in the Settings sidebar (the section menu on phones), or search by feature name and press Enter to jump to the first result. Under **Calendar → Calendar & side panel**, choose the **Section order** for totals, the day card and day details. Select **Compact** or **Comfortable** and choose whether to show weekly balances, the planner button, day comments, the forecast, leave totals and the invoice. These display preferences and the preferred school region are local to this device. Hiding a feature does not change calculations.

### App updates

An open tab checks for updates every four hours. If the browser suspends the tab, Worklog catches up on missed checks when you return. The bottom of the Settings sidebar (the footer on phones) shows the release number. Hover over it for the build fingerprint. Choose **Check for updates** to check manually.

After an upgrade, **What’s new** shows all releases since the last one you acknowledged, newest first. For example, going from v1.1.0 to v1.3.0 shows v1.3.0 and v1.2.0. Expand a version, then a feature, to read its notes. Open **Settings → What’s new** for the full history. New profiles and rebuilds of the same version skip the popup.

When an update is ready, **Update to new version** appears in Settings and in the header, even when your profile is locked. Save your changes in all tabs before clicking it. The app activates the new version and reloads.

An online reload fetches the latest HTML from the server. Offline, the service worker uses the last installed version. It caches only build files under the app's directory. The app files and both history and birthday archives for the current month in Warsaw download first. The remaining 22 archives download in the background, two at a time. Offline installation finishes only when all 24 archives are cached. Updates reuse archives whose content hash has not changed. Moving the app to a different URL path gives it a separate local database.

If you still see the previous version, reload online and click **Update to new version** (formerly **Update**). You can also close all Worklog tabs after the update downloads and reopen the app. To check the deployment without using your existing cache, sign in to the hosting site in a private window. **Clearing site data deletes your saved profiles.**

### Verify an upgrade

When changing updates, caching, or profile storage, test two different production builds at the same URL in the same browser profile. Keep the existing tab open and preserve site data throughout.

1. On the previous build, sync a test profile. Note the selected month, a calendar change, and whether **Keep me signed in** is enabled.
2. Serve the new build at the same path. In the original tab, choose **Settings → Check for updates** (under **App** on older builds). Confirm that **Update to new version** appears without a manual reload.
3. Activate the update. Verify that the new build loads and the sign-in choice still applies. Unlock if prompted, then check that the selected month and calendar change are intact. For a version change, verify all unseen releases appear once, including any skipped versions. Dismiss the popup and reload to check it stays closed.
4. After **Jira synced** appears, go offline and reload. Confirm that you can view the saved month but cannot download a TSV, copy an email, or open a Gmail draft.
5. Reconnect and verify that a successful sync restores the export and email actions.
6. Open the same profile in a second tab. Change an invoice status or a calendar mark. Verify the first tab updates. Delay a refresh in one tab, complete a refresh with newer entries in the other, then release the older request. Both tabs should retain the newer total.

## Connect Jira

1. In your [Atlassian account settings](https://id.atlassian.com/manage-profile/security/api-tokens), select **Create API token with scopes**, choose Jira, and grant `read:jira-user` and `read:jira-work`.
2. Enter your Atlassian email address and token in Worklog. Choose **B2B** and enter your monthly net rate in PLN, or choose **UoP** for an employment contract. Create a separate local password of at least 10 characters.
3. Check **Token expiry date** against Atlassian. For a new token, Worklog suggests 365 days from today. This is an estimate, not a date returned by Jira. For an existing token, enter the actual expiry in **Settings → Jira**. Worklog shows an in-app warning starting 14 days before that date.
4. In **Settings → Profile**, edit the name used in reports. Switch to **Jira** to replace an expired token or add issues under **Extra Jira issue keys**. JQL searches only the latest 1,000 worklogs per issue. Worklog fetches the listed issues directly and counts duplicate entries only once. **Save settings** applies edits from Profile, Jira and Invoicing together.

Your browser must allow IndexedDB and connections to `https://api.atlassian.com`. If sync fails, check the token's expiry date and scopes, your access to the issues, and any CORS or CSP errors in the browser. After correcting the settings, click **Refresh**.

Worklog searches with `GET /search/jql` and uses `nextPageToken` for pagination. Reads retry up to twice on network errors, timeouts, rate limits and temporary server failures. Worklog uses Jira's `Retry-After` header when available, otherwise waits one second and then two. If Jira asks for more than a minute, Worklog tells you when to try again. A failed month sync preserves the last complete snapshot.

### Add, edit or delete your Jira worklogs

Editing is off by default. Use one token with both read scopes above and `write:jira-work`. In **Settings → Jira**, enable **Add, edit and delete my worklogs** and save. Worklog checks your permissions on the issue, but Jira does not expose the token's scopes through that check.

After a successful sync, select a day and choose **Log time**. Pick a recent issue, type at least two characters to search Jira by key or title, or enter the full key directly. To edit an existing entry, use its edit button. Enter a Warsaw start time, duration (for example `1:30`) and optional comment. Choose **Review change**, then **Add to Jira** or **Update in Jira**. Changing an existing comment replaces its formatting. The remaining estimate stays the same.

To remove your own entry, open it for editing, choose **Delete worklog**, review the original issue, date, time and comment, then confirm **Delete from Jira**. Deletion is permanent. If the month was already submitted, check the archived report against the new totals.

Worklog refreshes after saving and never retries a write automatically. If Jira does not confirm the change, check the issue in Jira before trying again. For a `403`, check the token scopes and issue permissions. If Jira blocks the browser request with `XSRF check failed`, log time in Jira directly.

## Review a month

### Calendar and hours

The first time you open Worklog, it shows the current month in Warsaw. After that, it restores the last month you selected for that profile. Each entry counts toward the day it started in `Europe/Warsaw`, even if it ended after midnight.

Click a date to see totals by Jira space, using the prefix of each issue key. Worklog remembers the selected date for each month. Expand a space for issue titles, Warsaw start times, durations and worklog comments. Use the copy icon beside an issue key to copy it. **Expand day** opens a larger view where you can move between days, edit the schedule and expand or collapse all spaces. Press Escape to return. Comments are stored in the encrypted cache and excluded from the TSV, email and portable backup.

Press `/` to find worklogs by issue key, space, title or comment. Combine the text with a filter for missing hours, overtime, leave, weekend work or potential duplicates. Non-matching days dim. The search bar counts matching days and hours; billing and exports still cover the whole month. Press Enter in the search field to select the first match.

Open **Settings → Help** for keyboard shortcuts. Press **Cmd+K** or **Ctrl+K** for Quick actions, type to filter, then use the arrow keys and Enter. On a phone, tap the command icon in the top bar to open the actions from the bottom. In the calendar, left and right move by day, up and down by week. You can start from the selected date as soon as the month opens. Left and right also work in the expanded day view. Letter shortcuts and `/` require focus on a date: `T` goes to today and `R` refreshes Jira.

On phones, **Calendar**, **Today**, **Leave**, **Summary** and **Settings** open as full pages with the bottom bar always available. Use the back arrow or your browser’s Back button to return to the previous page. Rotating the phone keeps your current form open.

Worklog remembers the active section and scroll position when you return during an unlocked session. Pull down from the top of Calendar or Today to refresh Jira. Hold a date for quick actions, then choose **Select range from here** and tap the end date, or hold and drag across the dates.

**Today** follows the Warsaw date and shows logged time, the daily target, pace, notes and entries. Tap or swipe up on **Day details** below the calendar to expand a date. Swipe down on a dialog heading to close it. On supported phones, press and hold the installed Worklog icon to open Today, Plan leave or Monthly summary after unlocking.

Click or tap anywhere in a date field to open the same calendar on desktop and mobile. Use the month and year menus to jump to a date, or move between days with the arrow keys and press Enter to select.

A highlighted day number marks today. An outline marks the selected day. Swipe across the calendar on a touch screen to change months. Click **Current month** to return. Press `F` or use the expand icon in the header to hide the side panel and open selected days in a dialog. Press Escape to return. The status bar identifies a **Past month** or **Future month**. For a past B2B month, **Invoiced** means you checked **Invoice issued**.

**Required** is eight hours per scheduled workday for the full month. The status bar counts all logged time, including overtime and work on days off. It checks hours due through yesterday in Warsaw for the current month, the full target for past months and zero for future months.

**Plan** adjusts that target only if the immediately preceding calendar month was submitted and closed. A 3 h shortfall adds 3 h to the plan; a 3 h surplus subtracts 3 h. The balance uses submitted hours minus that month's unadjusted requirement. It affects progress, alerts and forecasts, never Jira entries, invoices or the annual total. Reopening the previous month removes the adjustment. For older reports, Worklog shows **unavailable** if it cannot verify the original totals.

Day colors show individual results regardless of the monthly balance:

- **Red:** a past workday with no entries.
- **Amber:** a short workday or time logged while on leave.
- **Pale green:** time logged on a day off.

All entries count toward the total and appear in the TSV. A separate warning about work logged on leave does not block the export.

Double-click a date or select **Edit day** to change the schedule or add a private note. Notes stay out of reports and email. To select a range, click the first day and Shift-click the last, or use **Mark days** and set both dates, even across months or years.

Choose **Planned leave** to add available workdays to the year plan or **Remove from plan** to take them out. The [calendar key](#plan-leave) distinguishes planned dates from suggestions. To book one day or a range, choose **Confirm leave** from the selected day or the planner, adjust **From** and **Through**, then select **Paid leave** or **Unpaid leave**. Only planned dates in that range are converted. **Undo** restores them to the plan.

Paid leave, unpaid leave and **Time off for extra work** skip Saturdays, Sundays, Polish public holidays and manually marked holidays. A working-day override does not turn a weekend or Polish holiday into a leave day. Use time off for extra work for a day such as a Monday after working on Saturday. **Use calendar** restores the default Polish work calendar.

To record a day off for a specific Saturday holiday, select one working day (including a past date) and choose **Edit day → Schedule**. For example, on December 22, 2026 choose **Day off for Sat, Dec 26**. **Year plan** highlights December 22 in green, even after it passes. Select December 22 and choose **Saturday details** to see the linked holiday in **Saturdays**. Holidays from the previous month require confirmation of the settlement period.

Before saving, review the skipped days, hours and B2B invoice changes by month and the paid leave balance for each year. Exceeding an allowance shows a warning. Choose **Undo** after saving or **Undo last calendar change** in Quick actions. To undo several edits, open **Mark days → Calendar history** and select the oldest change to reverse. Worklog retains the last 20 edits to marks and notes.

**Month totals** shows the hours left and the average needed over the remaining scheduled days, including today. Based on completed days, it estimates the date you will meet the plan or the shortfall at month-end. If you are ahead, it shows how much shorter today can be if you log eight hours on each later workday.

Open the current month's pace hint for an estimated finish time in Warsaw, assuming continuous work from now and eight hours on each later workday. It ignores future entries and can identify a day covered by surplus hours without booking leave. The seven-day average includes days off and appears only when all seven completed calendar days have data.

**Balance** on desktop and **Monthly summary → Breakdown → Weekly balance** compare logged hours with scheduled hours for completed days only. Each Monday–Sunday week starts no earlier than the first of the month and ends no later than yesterday in Warsaw. Today’s hours and target are both excluded. **OK** means the weekly target so far is met, **Short** shows a deficit, and a dash means there are no completed days or no data.

### Day card

Select a date to see its Polish name days, even offline. Open the read-only card for details. In **Settings → Day card**, choose what to display or turn off **Show day card** to hide it. Under **Weather & city**, search for a city in Poland. **Remove city** stops weather requests.

The expanded card shows the ISO week, day of year and Moon phase. With a saved city, [SunCalc](https://github.com/mourner/suncalc) calculates sunrise, sunset and the change in daylight since yesterday locally. **Famous birthdays** starts with five people and expands ten at a time. The Polish selection highlights Polish figures alongside international ones.

Open **Settings → Day card → Private dates** to add recurring birthdays and anniversaries. They appear only on matching dates. Worklog keeps these in your encrypted profile, separate from Jira, Share backups and the public birthday feed. Enable browser alerts in **Settings → Reminders** for notifications from 09:00 Warsaw time while Worklog is open and unlocked.

**Fun holidays** highlights one unusual occasion and lists the other matches under **Just for fun**. The release includes a filtered selection from James Campbell’s [A Day Is a Holiday](https://adayisaholiday.com/) (CC0 1.0), translated into Polish, plus Polish occasions such as Fat Thursday, calculated for the selected year. The source uses recurring month and day pairs, so some observances may move in a particular year. These dates never change working hours, leave or invoices.

**On this day** remembers the current event and previous draws separately for each language and date. Choose **Another event** to explore without repeats until all eligible events have appeared. The Polish selection balances Polish and world history while both have entries left. Events must predate the selected anniversary and must already have happened today.

History and birthdays cover all 366 dates offline, selected, filtered and reformatted from [English](https://en.wikipedia.org/) and [Polish](https://pl.wikipedia.org/) Wikipedia by their respective contributors, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each day links to its source revision. The two editions have different entries. The import skips duplicates, future dates and entries marked as uncertain or needing citations. These checks do not independently verify every historical claim.

For a data refresh, run `npm run refresh:almanac` separately from the build. Review any changed occasion names in `fun-days.pl.json`. Only a successful import of both languages replaces `src/almanac-data/`. If a source is unavailable, the previous complete set still builds offline. Review and include the updated files with the release.

Today shows current model estimates. Other days show the high temperature and peak European Air Quality Index (AQI). Open the card for the temperature range and numeric AQI. Data availability varies: Worklog requests dates from 2023 through the next 13 days for weather and three days for air quality.

The card never requests device location. Search sends only the city query and search options to Open-Meteo. Once you choose a city, weather and air requests use its coordinates rounded to two decimal places. The choice stays in the encrypted profile on this device, outside backups and Share sync.

Sources: [Polish name days](https://github.com/peterknezek/name-day-calendar) (MIT), [Open-Meteo](https://open-meteo.com/), [CAMS ENSEMBLE](https://atmosphere.copernicus.eu/) and [GeoNames](https://www.geonames.org/). The keyless API is free for [non-commercial use](https://open-meteo.com/en/terms).

### Year overview and leave

Click the month name to open **Year overview**. Use the tabs on desktop or the section menu on a phone.

- **Overview** shows the average per worked day, weekends worked, issued B2B net amounts and a monthly chart. The year-to-date balance uses the target through yesterday for months with daily totals. The chart and table use full monthly targets.
- **Months** shows hours, balances, invoices and closing statuses. Click a month to open its calendar. A dash in **Logged** means no saved data.
- **Patterns** maps daily hours. Pick a square or use the arrow keys, then click the date to open it. Compare weekdays by hours per worked day, see the longest work streak, and compare monthly hours with the previous year. Monthly balances exclude today and carryover. Work on two separate weekends or during leave in two different months is flagged as recurring.
- **Finance** appears for B2B months. The annual net forecast uses issued amounts where available and scheduled rates after unpaid leave elsewhere. The effective hourly rate divides the combined net amount by logged hours for completed, synced B2B months with time logged. Expand **Rate history** to see contract changes.
- **Leave** shows your remaining allowance, dates and the leave planner.
- **Recap** appears only for completed years. In January, the calendar also links to last year's recap. Choose **Sync recap** to load the year's worklogs and the previous year's totals. Step through hours, projects, time off and outstanding month closings. Choose **Print / Save PDF** and save as PDF in your browser's print dialog.

  To carry unused paid leave forward, open **Carry leave** in Recap. Enter the days to transfer, the new year's base allowance **excluding** carried days and the deadline. Review the total before saving. This replaces any previous transfer for that year.
- **Projects** shows time by Jira space. Open **Compare months** to compare a month with the previous one, including December when you select January.
- **Worklogs** (`Y` from the calendar) searches issue keys, titles and comments. Choose **Load missing entries** to search beyond the months cached on this device. The coverage indicator counts months with individual entries available, not just saved totals. Pick a frequent issue to filter by its exact key, an issue link to open Jira or a date to open the calendar. Extra entries stay in memory until you change years or close the overview.

**Sync other months** loads missing or outdated months through the current month, skipping the open calendar month, which refreshes separately. Each completed month is saved immediately. After cancellation or a failure, try again to resume, skipping still-fresh results. **Download year TSV** requires all elapsed months in that year to have synced within five minutes. It includes monthly totals, statuses and time by space. Hiding amounts also removes the net column from the file.

To set your annual allowance, open a month in that year and enter **Paid leave allowance** in **Settings → Profile**. Booked paid days through today count as used; future bookings count as planned. Both reduce the remaining allowance. Tentative dates in the year plan do not. Unpaid leave and time off for extra work are listed separately.

Include any carried days in the total allowance. Under **Carried leave**, enter how many of those days came from last year and set the deadline. Paid leave booked through that date uses carried days first. The calendar warns you from 60 days before the deadline if any remain unplanned.

### Plan leave

Click **Plan leave** above the calendar or press `P` to open **Year plan**. Select individual days, drag across a range with a mouse, or tap **Range** and choose two dates on a phone. Tap **Review** to return to the totals. A warning identifies planned days with logged work in the available Jira history.

The planner and monthly calendar share a date key: **amber** for holidays, **teal** for long weekends and potential bridge days, **violet** for school breaks, **dashed blue** for suggested leave, **solid blue** for planned dates and **green** for confirmed time off. Select a green date in Year plan to see whether it is paid leave, unpaid leave or time off in return for extra work or a Saturday holiday. On the monthly calendar, the date number shows leave and holiday information while the rest of the cell shows logged hours and warnings.

To move a break, drag one of its planned paid days to a new date. Alternatively, open **Dates to book → Move** and select a new first day. Worklog keeps the number of paid days, skips weekends and public holidays and rejects collisions with other plans or booked days. Review the draft before saving. Moving a plan never edits booked leave.

Choose **Past weather** for a break and search for a destination worldwide. Compare the same dates over 1–10 previous years (default 5), including adjacent days off. Open-Meteo receives the search query, then the selected coordinates and historical dates. This doesn't change your day card city. The comparison uses complete periods only, excludes the latest seven days for archive availability and skips years missing a February 29 endpoint. Daily highs, lows and sunshine are historical averages, not a forecast. A wet day has at least 1 mm of precipitation.

Edits automatically resume on this device. **Save plan** makes the draft visible on the monthly calendar and eligible for Share sync. Compare leave days with total days off, including adjacent weekends. If one more day can extend a break, the planner offers that date. **Export .ics** downloads all current breaks as private, all-day events for Google Calendar or Apple Calendar.

Use **Find dates** to search up to two years at a time. Choose **Longest break** to set a paid leave budget or **Fewest leave days** to set a minimum trip length, such as 14 consecutive days.

**Suggest** uses the days left after your selection and reserve. It first tries to fit **Shortest break** consecutive days within each chosen period, then maximizes total days off. Weekends count toward the minimum. With 20 leave days, a 14-day minimum and Łódzkie in 2027, you can cover the entire winter break and two weeks of summer school holidays.

**Summer holiday** defaults to **School holidays**. If both breaks cannot fit, a specific summer month takes priority over the winter province, and the province takes priority over general summer dates. Choose **No preference** in either field to skip that requirement. Hover, focus or tap a suggestion to preview it. **Apply** adds one break, **Apply all** adds the list, and **Back to plan** dismisses the suggestions. Your hand-picked dates stay selected.

**Save plan** stores your selection for that year. **Clear** empties the selection; **Remove plan** deletes the saved plan after confirmation. **Add to year plan** in Find dates, Long weekends and Saturdays adds to that same plan without duplicating dates. A break across New Year contributes to both years. Saving never changes hours, allowance or pay.

Review **Dates to book**. Hover over or focus **Confirm leave** to highlight the exact dates on the year calendar. **Confirm all leave** previews all eligible leave dates. Click to review the booking. The year planner skips past and unavailable dates. Planned days off for Saturday holidays stay separate from paid leave. One **Undo** reverses a whole booking.

**School breaks & holidays.** In **Settings → Calendar**, enable **Show school breaks in calendar and planner** to see the name and date range above the month. Select a province to include winter break. A violet dot marks a school break when the date already has another color. The year planner can still prioritize school breaks when the general overlay is off.

Use the year arrows in the same settings section to review sources, edit a date range or restore automatic dates. Corrections stay in the encrypted profile on this device. The built-in [MEN calendar](https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego) includes winter dates for all 16 provinces in 2026–2028 and national breaks for [2025/26](https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego-20252026) and [2026/27](https://www.gov.pl/web/edukacja/kalendarz-roku-szkolnego-20262027). Worklog uses [OpenHolidays](https://www.openholidaysapi.org/) ([ODbL](https://opendatacommons.org/licenses/odbl/1-0/)) for missing dates only when the result is unambiguous. Missing dates can be entered manually.

With the overlay enabled, the browser requests Polish school and public holidays by year from `https://openholidaysapi.org`. It sends no profile, province or Jira data. Public dates are cached locally for offline use and refreshed when viewed after seven days. Settings flags any differences from Worklog’s statutory holiday calendar. These checks and school breaks do not change hours, leave balances or invoices.

**Saturdays** lists Polish public holidays falling on a Saturday, how many you have booked and how many still need a date. For both B2B and UoP, choose a working day in the same month, including before the holiday. The longest breaks appear first. Next-month dates require confirmation that both dates fall in the same settlement period. Agree the date before recording it. You can also link an existing day off or replace paid leave to return a day to your allowance. A new day off reduces required hours by eight without reducing B2B pay. Sunday holidays do not qualify.

Compare up to five non-overlapping alternatives. For example, in Poland, 30 October–14 November 2027 gives 16 days off for 8 paid days with a standard schedule. Select a row to see the dates, hours and remaining allowance. **Long weekends** shows a full calendar year. Choose a month on the timeline to jump to breaks that need at most one extra leave day. Select **No extra leave only** for free breaks. The calendar countdown jumps to the next marked paid or unpaid leave day.

**Download .ics** saves a private all-day event for the entire break to import into Apple Calendar or Google Calendar. **Book paid leave** books a suggestion directly in Worklog. It does not submit a leave request.

### Contracts and invoice amounts

Contract and rate changes in **Settings → Invoicing** apply from the selected month until the next saved change. For B2B, Worklog calculates the net invoice amount as:

`monthly net rate × (working days − unpaid leave days) / working days`

Worklog rounds only the final amount to the nearest 0.01 PLN. Time off for extra work reduces required hours but does not change the daily rate. For example, with 21 working days, one day off for extra work, and one day of unpaid leave, the invoice amount is 20/21 of the monthly rate. UoP contracts have no invoice.

For B2B, click the unpaid count in **Month totals** or open **Unpaid leave calculator** in Quick actions. Enter additional unpaid days to compare the current net amount, reduction, new net amount and required hours without editing the calendar.

Use **Private mode** (the eye in the top bar) to replace all monetary amounts with **Hidden**. Your profile remembers this choice on this device. Turn it off to edit **Monthly net (PLN)** directly in **Settings → Invoicing**.

The copy button next to a visible **Net invoice** copies a plain number with two decimal places, such as `12345.67`.

### Send the timesheet

**Monthly summary** refreshes Jira when the saved data reaches five minutes old, including while the dialog is open. Wait for the refresh before exporting. If it fails, choose **Retry**.

Open **Monthly summary → Summary** to resume the first unfinished step for this month. Select any completed step to revisit it.

1. **Review** the hours and leave. For B2B, expand **Net invoice** to check the calculation. Confirm the hours and, if applicable, the net amount. Shortfalls and warnings are advisory.
2. **Report** shows the file name, your name and the worklog count. Choose **Download TSV**. Worklog records the download time. Each row contains `Date`, `Name`, `Issue key`, `Issue summary` and `Duration` (`HH:MM`, with seconds when needed). Format the spreadsheet total as `[h]:mm:ss`.
3. **Invoice** (B2B only) lets you copy the net amount, billing month, period end and today's Warsaw date. Issue the invoice in your own app, check the issue date and select **Invoice issued**. The wizard skips this step if the same amount was already confirmed.
4. **Email** shows a preview. Choose **Copy email** or **Open in Gmail**, attach the TSV and any B2B invoice, then send the message yourself. Check the confirmation only after sending. Opening a draft does not mark the month as submitted.

For an optional shortcut, go to **Settings → Invoicing**, choose **Use iFirma** or enter an HTTPS address, then **Save settings**. The Invoice step opens that address in a new tab without sending billing details. In iFirma, you can choose **Wystaw podobną** on a previous invoice and update the dates and amount. Leave the address blank to use just the copy buttons.

**Worklog health** flags entries over 12 hours, days over 24 hours, future entries, work on leave, possible duplicates with the same issue, start and duration, and changes since submission. Click a date or Jira key to investigate, then mark the warning **Reviewed**. All distinct entries still count in the totals and export.

Choose **View changes** in a report warning to open **Breakdown**. It lists the worklog dates, calendar marks and billing fields that differ from the confirmed, downloaded or submitted report. **Jira changes since previous sync** compares only the last two successful reads of the same month by worklog ID. A second refresh can show zero new Jira edits while the report still needs updating. Expand **Jira projects** for time by project and issue.

### Close a month

After email confirmation, review the timestamps and choose **Close month**. **Month archive** shows submitted hours, leave, the B2B invoice amount and issue date, and any differences from current Jira data. **Download original TSV** retrieves the exact file saved or restored from a backup, even after Jira changes. Reports downloaded before v1.7 have no archived file. If the report changes before submission, confirm the new totals and download a fresh TSV. If the issued amount changes, check the invoice and confirm **Corrected invoice issued** after correcting it.

Later syncs compare each day's worklogs with the submitted report. Changes to your name, contract or calendar also trigger a warning. To correct a closed report, choose **Reopen month**, then **Undo email confirmation** and follow the steps again. Reopening alone keeps the submitted reference.

## Notifications

Open the bell in the header to review up to 100 notifications for this browser profile. Open an active item to address it, mark it read or unread, or snooze it until the next Warsaw date. **Snoozed** lets you wake a reminder early. Resolved items stay in history. The inbox works without browser notification permission.

Turn on **Settings → Reminders → Leave reminders** for a daily browser reminder at or after 09:00 Warsaw time. It covers saved leave starting within 14 days that still needs confirmation and Saturday holidays without a booked day off in the current or previous month. Check the settlement period before taking the day in a later month.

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
- **Settings → Profile → Local security → Delete local profile** removes the entire profile from this browser.

By default, Worklog asks for your password after each reload. On a trusted device, select **Keep me signed in** when creating or unlocking a profile. The browser remembers one profile across reloads, app updates and browser restarts until it locks. **Settings → Profile → Local security** lets you change your password or enable automatic locking after 5, 15, 30 or 60 minutes of inactivity. Both a password change and an idle lock end the remembered session and lock that profile across tabs.

For Touch ID or Face ID, open **Settings → Profile → Local security**, confirm your local password and choose **Enable passkey unlock**. Lock Worklog to try it. This requires a platform authenticator with WebAuthn PRF. The device decides how to verify you and may offer a passcode. Worklog never receives biometric data. The wrapped key stays in this browser; your password still works. Changing it turns off passkey unlock. To require verification on every open, leave **Keep me signed in** unchecked.

For a remembered session, IndexedDB stores a non-exportable Web Crypto key instead of your password. Anyone with access to that browser can open the profile. Other scripts on the same origin as `share.co3.io` (same protocol, host, and port) can use the key to read the data. A separate URL path does not isolate storage.

Worklog syncs when you unlock a profile, switch months, reconnect to the internet, return to the tab after at least five minutes away, or click **Refresh**. Cached entries stay visible while the issue counter advances. **Cancel** stops the refresh without replacing the last complete result. Sync stops when you close the tab. Offline, you can review cached months, edit leave, and calculate invoice amounts. Exporting a TSV and preparing an email require a successful online refresh.

### Encrypted backups

Save pending changes and open **Settings → Backup & sync**. Both methods encrypt data in the browser with AES-GCM before it leaves the device. Backups include contract history, rates, name, extra issue keys, selected dates, notes, leave, saved plans, allowances, invoice and closing history, daily fingerprints, totals and original TSV files. TSVs contain issue titles and durations. Jira and Share credentials, session keys, browser permissions, undo history, worklog comments and cached entries stay local. Keep the backup password separately. A forgotten password cannot be recovered.

#### Set up another device

1. On the original device, save your settings and finish any pending Share sync. Open **Settings → Backup & sync → Set up another device → Create setup link**.
2. With Share sync, scan the locally generated QR code or choose **Copy setup link**. Both use the same single-use ticket, valid for 10 minutes. Large profiles may require the link. Without Share, only the link is available and it can be reused for 10 minutes.
   If Share sign-in drops the encrypted fragment, choose **Scan QR code** after signing in and scan the code again, or paste the complete link. On the regular sign-in or first-run screen, choose **Use a setup QR code or link**. Camera frames are processed locally.
   Choose **New profile from setup link** and enter the original device's **local password**, not the Share backup password.
3. If linked to Share, Worklog opens the latest encrypted backup and reconnects sync automatically. Without Share, use an encrypted file for history, closing records and archived reports. Worklog does not overwrite an existing profile for the same Jira account.

Unlike a backup, this link includes encrypted Jira credentials, the Jira editing preference, private dates, device preferences and any Share project credentials and backup password. It does not transfer a trusted session or browser permissions. The encrypted part follows `#` and is removed from the address bar when the app reads it. Keep the link separate from the password. Worklog consumes the Share ticket after password verification, before downloading the backup. If setup is interrupted at that point, the code expires or two devices try to claim it at once, generate a fresh link. Update both devices before pairing; links issued before v2.3 are no longer accepted.

#### Download or restore a file

Open **Encrypted file**. Choose a password of at least 10 characters and download the `.backup` file. This works without Share. The maximum backup size is 50 MB. Files from before v1.8 still open and leave existing archived reports in place.

To restore, connect or unlock the same Jira account, choose **Restore from a file instead**, select the file and enter its backup password. Choose **Preview backup**, check the profile and counts, then **Replace local data**. The current browser's Jira credentials and local password stay in use. The detailed cache refills from Jira.

#### Optional Share sync

1. Create your own private project on [Share](https://share.co3.io/admin). Use its project ID and project API key, separate from the key used to deploy the app.
2. Select **Set up Share sync**. Enter the ID, API key and a dedicated backup password of at least 10 characters. Choose **Connect and sync**. Worklog stores the key and password in this device's encrypted profile. With no existing versions, it uploads the first copy.
3. On a new device, use the [setup link](#set-up-another-device). Alternatively, connect the same Jira account and repeat setup with the same project and backup password. Preview the differences and choose **Use Share version** to import it or **Keep this device** to publish your local copy. The month, selected dates and amount visibility stay specific to each browser.

While the calendar is open and unlocked, Worklog checks Share after edits, on returning to the app, on reconnection and every five minutes. It waits until you close dialogs before syncing automatically. Offline changes stay local until the next successful sync. **Sync now** checks immediately. A Jira refresh with unchanged totals and ordinary calendar navigation do not create backup versions.

The Share status beside the calendar shows the last sync and opens **Backup & sync**. **Synced devices** lists browser profiles by platform, short ID and last check-in. Encrypted check-ins report sync issues and the configured Jira token expiry date. The calendar flags another device's reported problem or token expiring within 14 days. Devices report changes and check in hourly while active. Offline devices cannot report new problems.

Choose **Disconnect device** beside another profile to sign it out at its next online Share check in Worklog v2.3 or later. This clears remembered sign-in, saved Jira and Share credentials and cached Jira entries. Settings, leave and archived reports stay on the device. It does not revoke keys at Jira or Share, or remotely erase an offline device.

After linking, independent edits merge automatically. For example, a note on one device and a leave day on another both survive. If two edits disagree, **Compare backups** lists the conflicting fields. Choose which device’s values to keep for those fields. The invoice, closing record and original report for one month stay together. If no common version can be identified, review the whole copies before choosing.

While linked and online with Jira available, automatic sync fills missing monthly totals from the start of last year through this month. It saves each completed month, so interrupted work can resume. Every backup includes all saved years. Check coverage in **Year overview**; a backup can be created before all totals have loaded.

Each upload writes a separate encrypted file under `worklog-backups/` for the Jira account. Worklog downloads, decrypts and compares it with the original data before retaining the latest five versions. Sync rechecks retained copies after 24 hours or if a file changes size. A failed check blocks upload and cleanup. Cleanup also waits until conflicts are resolved.

Open **Version history → Preview** to see who published a backup and what changed. **Restore one setting** lets you select a change such as a rate, a note, a day off or a yearly plan without replacing the rest of the profile. **Restore this version** restores the whole backup. Both actions create a new version. If the Share version or your local data changes while you review a restore or conflict, sync and preview again.

**Disconnect Share** stops syncing on this device, removes its saved Share credentials and tries to remove its device record when online. Remote backups remain. Reconnect to replace the API key. A 30-day reminder is available in **Settings → Reminders**.

## Project structure

- `src/main.jsx` assembles the dashboard. `src/useNavigation.js` manages dates and dialogs, `src/Mobile.jsx` handles mobile gestures and navigation memory, and `src/ui.jsx` provides shared controls.
- `src/Account.jsx` handles sign-in and settings. `src/Preferences.jsx` edits a draft; `src/preferences.js` merges edited fields with the latest profile. See `test/preferences.test.js` and `checks/language.mjs` for concurrent edits.
- `src/Days.jsx` renders the calendar. `src/CalendarEdits.jsx` handles marking days and undo. `src/Alerts.jsx` displays dashboard alerts, `src/Invoices.jsx` handles invoice confirmations and browser reminders, and `src/Inbox.jsx` and `src/notices.js` manage notification history.
- `src/Summary.jsx` handles monthly closing and the email preview. `src/MonthBreakdown.jsx` shows worklog checks, warnings and changes since the previous report.
- `src/month.js`: calendar, hour targets and invoice calculations. `src/exports.js` formats the accounting email and both TSVs independently of the interface. See `test/worklog.test.js` and `test/exports.test.js`.
- `src/i18n/`: language registry, React provider, display formats and feature dictionaries in `en/` and `pl/`. Add semantic keys in both languages with matching parameters and all locale-specific plural forms. For keys built at runtime, cover every possible ID in `domains` in `test/i18n.test.js`. Derive IDs from the feature or list them explicitly: comparing dictionaries alone misses a key removed from both.
- `src/Overview.jsx` and `src/insights.js`: yearly history, leave, forecasts, weekly balances, project totals, duplicate checks and change comparisons. `src/Recap.jsx` and `src/recap.js` handle year-end highlights, printing and leave carryover. See `test/insights.test.js` and `test/recap.test.js`.
- `src/Worklogs.jsx` handles annual Jira search and project comparison. `src/Trends.jsx` and `src/trends.js` cover work patterns, daily pace and B2B forecasts. See `test/trends.test.js`.
- `src/LeavePlanner.jsx` compares breaks, `src/AnnualPlan.jsx` manages the annual plan and its draft, and `src/YearGrid.jsx` renders the year. `src/planner.js` calculates options and books leave. See `test/planner.test.js`.
- `src/CalendarKey.jsx` defines the shared calendar legend. `dateTone` in `src/plannerLabels.js` decides which status wins when dates overlap. See [calendar styling](.impeccable/design-full.md#components).
- `src/Holidays.jsx` and `src/holidays.js`: school dates, provincial coverage, local corrections and public holiday comparison. See `test/holidays.test.js`.
- `src/DayCard.jsx`, `src/namedays.txt`, `src/history.js`, `src/almanac-data/` and `src/funDays.js`: offline name days, history, biographies and celebrations. See `test/funDays.test.js`.
- `src/DayCard.jsx` and `src/TripWeather.jsx` share language-aware city search in `src/useCitySearch.js`. `src/weather.js` fetches locations, weather and air quality. See `test/weather.test.js`.
- `src/almanac.js`: daylight, Moon phase, private dates and Polish occasions.
- `src/BackupSettings.jsx` handles file backup and device setup. `src/backup.js` encrypts exports and validates restored profiles. `src/device.js` creates and imports encrypted setup links.
- `src/ShareBackup.jsx` and `src/useShare.js` expose Share sync to React. `src/shareSync.js` coordinates profile updates, device check-ins and missing Jira history. `src/share.js` handles version storage, comparison and merging. See `test/share.test.js`.
- `src/jira.js`: REST requests, pagination, filtering and permission checks. `src/WorklogEditor.jsx` handles issue search, review and confirmation. See `test/jira-write.test.js`.
- `src/sync.js` loads the active month and historical months and checks whether the active snapshot matches its history. `src/useWorklog.js` schedules refreshes and queues profile changes. `src/vault.js` handles encryption and IndexedDB storage. See `test/sync.test.js`.
- `src/components/ui/`: local shadcn/ui components and Worklog adaptations. `components.json` configures the CLI. `@/` resolves to `src/` in Vite and `jsconfig.json`.
- `src/theme.css`: Tailwind v4 utilities for the component directory, CO3 token mapping and portal styles. `src/style.css` owns layout, worklog calendar and status styles and imports `planner.css`, `year.css` and `day-card.css`. See `DESIGN.md`.
- `src/useUpdates.js`: update checks. After Vite builds the app, `build-worker.js` adds the asset list and cache version to the service worker in `src/sw.js` and writes the result to `dist/sw.js`.
- `src/releases.js`: release history. When bumping the package version, prepend a matching `v`-prefixed entry and retain older entries for users who skip releases. See `test/releases.test.js`.
