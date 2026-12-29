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

### App updates

An open tab checks for updates every four hours. If the browser suspends the tab, Worklog catches up on missed checks when you return. **Settings → App** shows the release number and an eight-character build fingerprint. Choose **Check for updates** to check manually.

After an upgrade, **What’s new** shows all releases since the last one you acknowledged, newest first. For example, going from v1.1.0 to v1.3.0 shows v1.3.0 and v1.2.0. Open **Settings → App → What’s new** for the full history. New profiles and rebuilds of the same version skip the popup.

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
3. In **Settings → Profile**, edit the name used in reports. Switch to **Jira** to replace an expired token or add issues under **Extra Jira issue keys**. JQL searches only the latest 1,000 worklogs per issue. Worklog fetches the listed issues directly and counts duplicate entries only once. **Save settings** applies edits from both tabs.

Your browser must allow IndexedDB and connections to `https://api.atlassian.com`. If sync fails, check the token's expiry date and scopes, your access to the issues, and any CORS or CSP errors in the browser. After correcting the settings, click **Refresh**.

Worklog searches with `GET /search/jql` and uses `nextPageToken` for pagination. Jira may reject browser `POST` requests from `share.co3.io` with `403 XSRF check failed`. If you see this error, reload the app and click **Update to new version** when it appears.

Network errors, timeouts, rate limits and temporary server failures trigger up to two retries. Worklog uses Jira's `Retry-After` header when available, otherwise waits one second and then two. If Jira asks for more than a minute, Worklog tells you when to try again. A failed month sync preserves the last complete snapshot.

## Review a month

### Calendar and hours

The first time you open Worklog, it shows the current month in Warsaw. After that, it restores the last month you selected for that profile. Each entry counts toward the day it started in `Europe/Warsaw`, even if it ended after midnight.

Click a date to see totals by Jira space, using the prefix of each issue key. Expand a space for issue titles, durations and individual worklog comments. Click **Expand day** next to **Edit day** for a larger view with all spaces open. Press Escape to return. Comments are stored in the encrypted snapshot and excluded from the TSV, email and portable backup.

A highlighted day number marks today. An outline around the whole cell marks the selected day. Click **This month** to return to the current month. The status bar above the calendar identifies a **Past month** or **Future month**. For a past B2B month, **Invoiced** means you checked **Invoice issued**. Any missing hours remain visible.

The status bar compares all hours logged in the month against a target of eight hours per scheduled workday. For the current month, the target covers workdays through yesterday in Warsaw. For past months, it covers the entire month. **Required** in the summary always shows the full monthly target. Overtime and work on weekends or public holidays offset shortfalls. At 152 of 152 hours, for example, there is no missing-hours alert.

Day colors show individual results regardless of the monthly balance:

- **Red:** a past workday with no entries.
- **Amber:** a short workday or time logged while on leave.
- **Pale green:** time logged on a day off.

All entries count toward the total and appear in the TSV. A separate warning about work logged on leave does not block the export.

Double-click a date or select **Edit day** in the details panel. Use **Mark days** for a range within the displayed month. Choose **Time off for extra work** for a day off such as a Monday after working on Saturday. Leave and time off skip non-working days. You can manually mark a date as a working day or public holiday. **Use calendar** restores the default Polish work calendar.

**Month totals** shows the hours still needed for the full month and the daily average needed over the remaining scheduled days, including today. Once you reach the target, it shows your surplus.

**Balance** on desktop and **Monthly summary → Breakdown → Weekly balance** compare logged hours with scheduled hours for completed days only. Each Monday–Sunday week starts no earlier than the first of the month and ends no later than yesterday in Warsaw. Today’s hours and target are both excluded. **OK** means the weekly target so far is met, **Short** shows a deficit, and a dash means there are no completed days or no data.

### Year overview and leave

Click the month name to open **Year overview**. Select a month to open its calendar. The table shows saved hours, full targets, balances and invoice status. **Sync other months** reads past and current months for the displayed year, skipping the open calendar month. It saves totals only after all requested months succeed. A dash in **Logged** means the month has not been synced.

To set your annual allowance, open a month in that year and enter **Paid leave allowance** in **Settings → Profile**. Expand **Paid leave** in the year overview for dates. Paid days through today count as used; future paid days count as planned. Both reduce the remaining allowance. Unpaid leave and time off for extra work are listed separately.

### Contracts and invoice amounts

Contract and rate changes in **Settings → Profile** apply from the selected month until the next saved change. For B2B, Worklog calculates the net invoice amount as:

`monthly net rate × (working days − unpaid leave days) / working days`

Worklog rounds only the final amount to the nearest 0.01 PLN. Time off for extra work reduces required hours but does not change the daily rate. For example, with 21 working days, one day off for extra work, and one day of unpaid leave, the invoice amount is 20/21 of the monthly rate. UoP contracts have no invoice.

Click any displayed amount to replace all amounts with **Hidden**. Click **Hidden** to show them again. Your profile remembers this choice. To edit the rate, show the amount in **Settings → Profile** and click the pencil icon.

The copy button next to a visible **Net invoice** copies a plain number with two decimal places, such as `12345.67`.

### Send the timesheet

**Monthly summary** refreshes Jira when the saved data reaches five minutes old, including while the dialog is open. Wait for the refresh before exporting. If it fails, choose **Retry**.

Check totals, invoice status, warnings and the email preview under **Summary**. **Possible duplicates** flags distinct entries with the same issue, start and duration. Review them in Jira; they still count in the totals and export.

Under **Breakdown**, expand **Jira projects** for time by project and issue. **Changes since previous sync** compares two consecutive successful reads of the same month by Jira worklog ID.

Download the TSV, then choose **Copy email** or **Open in Gmail**. The TSV contains one row per entry with `Date`, `Name`, `Issue key`, `Issue summary` and `Duration` (`HH:MM`, with seconds when needed). To sum durations in a spreadsheet, format the total as `[h]:mm:ss`. Attach the TSV manually and, for B2B, include your invoice. Send the message from your email client.

## B2B invoice reminders

1. In **Settings → Reminders**, switch **Invoice reminders** to **On** and allow browser notifications for the site. The switch takes effect immediately for your profile. You can turn it on or off without clicking **Save settings**.
2. Starting on your last scheduled workday of the month, Worklog sends one reminder a day at or after 09:00 Warsaw time, including weekends. It accounts for Polish public holidays, manual calendar changes, leave, and time off for extra work. If you have the entire month off, the invoice becomes due at the start of the next month.
3. Click **Invoice due** to open the oldest outstanding month. Check **Invoice issued** next to the amount or in the summary to confirm that month's invoice. Uncheck it to resume reminders. Downloading the TSV or opening Gmail does not mark the invoice as issued.

Tracking starts with the current Warsaw month when you first unlock the profile with this feature, regardless of which month you are viewing. Unconfirmed B2B invoices carry over into later months. One notification covers all outstanding invoices. Worklog encrypts their status in your local profile.

Browser notifications require an open Worklog tab and an unlocked profile. If the browser suspends the tab, Worklog checks for reminders when you return. Closing the tab stops scheduled checks. The in-app alert works even if you decline browser notifications.

## Missing hours reminders

Turn on **Settings → Reminders → Missing hours reminders** separately for either contract type. Starting on the third-to-last scheduled workday, Worklog checks the current Warsaw month at or after 09:00, even while you view a different month. It sends at most one notification per day through month-end if fresh Jira data shows a shortfall against the target through yesterday. Keep Worklog open, online and unlocked.

## Local data and offline use

Worklog encrypts each profile's token, settings, calendar changes, monthly totals and most recent fully synced month in IndexedDB. Other unlocked tabs with the same profile pick up saved changes automatically via `BroadcastChannel`. You cannot recover a forgotten local password. Clearing site data removes all local profiles, including settings and calendar changes.

- **Lock** locks the profile and removes any saved session key. It also locks the same profile in other open tabs that support `BroadcastChannel`. Your Share hosting session stays active.
- **Disconnect Jira** removes the local token and saved worklogs. You can revoke the token in Atlassian.
- **Delete local profile** removes the entire profile from this browser.

By default, Worklog asks for your password after each reload. On a trusted device, select **Keep me signed in** when creating or unlocking a profile. The browser remembers one profile across reloads, app updates, and browser restarts until you click **Lock**.

For a remembered session, IndexedDB stores a non-exportable Web Crypto key instead of your password. Anyone with access to that browser can open the profile. Other scripts on the same origin as `share.co3.io` (same protocol, host, and port) can use the key to read the data. A separate URL path does not isolate storage.

Worklog syncs when you unlock a profile, switch months, reconnect to the internet, return to the tab after at least five minutes away, or click **Refresh**. Sync stops when you close the tab. Offline, you can review the saved month, edit leave, and calculate the invoice amount. Exporting a TSV and preparing an email require a successful online refresh.

### Encrypted backups

Save any pending settings, then open **Settings → App → Encrypted backup**. Choose a backup password of at least 10 characters and download the `.backup` file. Keep the password separately. The file includes contract history, rates, name, extra issue keys, selected month, leave and allowances, invoice status and monthly totals. It excludes Jira credentials, session keys, reminder permissions and individual worklogs.

To restore, connect or unlock the same Jira account, choose **Restore from a file instead**, select the file and enter its backup password. Confirm replacement of the saved settings and history. The current browser's Jira credentials and local password stay in use.

## Project structure

- `src/main.jsx`, `src/Account.jsx`, `src/Days.jsx`, `src/Summary.jsx`, and `src/ui.jsx`: React views and forms. `src/Invoices.jsx` handles invoice confirmations and notifications.
- `src/month.js`: calendar, hour targets, invoice calculations, TSV export, and email text. `test/worklog.test.js` covers the business rules and Jira responses.
- `src/Overview.jsx` and `src/insights.js`: yearly history, leave, forecasts, weekly balances, project totals, duplicate checks and change comparisons. See `test/insights.test.js`.
- `src/backup.js`: encrypted profile export and validation on restore.
- `src/jira.js`: REST requests, pagination, and filtering. `src/useWorklog.js` manages sync and queues writes. `src/vault.js` handles encryption and IndexedDB storage.
- `src/style.css` and `DESIGN.md`: styles and design guidelines.
- `src/useUpdates.js`: update checks. After Vite builds the app, `build-worker.js` adds the asset list and cache version to the service worker in `src/sw.js` and writes the result to `dist/sw.js`.
- `src/releases.js`: release history. When bumping the package version, prepend a matching `v`-prefixed entry and retain older entries for users who skip releases. See `test/releases.test.js`.
