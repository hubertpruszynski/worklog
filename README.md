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

### Manual deployment

1. Run `npm run build` and upload **the contents of `dist/`** to a dedicated directory such as `https://share.co3.io/worklog/`. Keep `index.html`, `sw.js`, `co3.png`, and `assets/` together. The app uses relative paths, so you can choose a different directory name.
2. Serve the app over HTTPS at a URL with a trailing `/`. Serve `index.html` for the directory and return `sw.js` and the JavaScript modules with a JavaScript MIME type. Set `Cache-Control: no-cache` for `index.html` and `sw.js`. For updates, upload the assets before `index.html` and `sw.js`, or replace the entire directory atomically.
3. Open the site online and [connect Jira](#connect-jira). Look for **Jira synced**, compare a familiar day's entries with Jira, and download the TSV. Then reload offline and unlock your profile. The saved month should be visible and exports should be disabled.

### App updates

An open tab checks for updates every four hours. If the browser suspends the tab, Worklog catches up on missed checks when you return. To check manually, go to **Settings → App updates → Check for updates**.

When an update is ready, **Update to new version** appears in Settings and in the header, even when your profile is locked. Save your changes in all tabs before clicking it. The app activates the new version and reloads.

An online reload fetches the latest HTML from the server. Offline, the service worker uses the last installed version. It caches only build files under the app's directory. Moving the app to a different URL path gives it a separate local database.

If you still see the previous version, reload online and click **Update to new version** (formerly **Update**). You can also close all Worklog tabs after the update downloads and reopen the app. To check the deployment without using your existing cache, sign in to the hosting site in a private window. **Clearing site data deletes your saved profiles.**

### Verify an upgrade

When changing updates, caching, or profile storage, test two different production builds at the same URL in the same browser profile. Keep the existing tab open and preserve site data throughout.

1. On the previous build, sync a test profile. Note the selected month, a calendar change, and whether **Keep me signed in** is enabled.
2. Serve the new build at the same path. In the original tab, choose **Settings → App updates → Check for updates**. Confirm that **Update to new version** appears without a manual reload.
3. Activate the update. Verify that the new build loads and the sign-in choice still applies. Unlock if prompted, then check that the selected month and calendar change are intact.
4. After **Jira synced** appears, go offline and reload. Confirm that you can view the saved month but cannot download a TSV, copy an email, or open a Gmail draft.
5. Reconnect and verify that a successful sync restores the export and email actions.

## Connect Jira

1. In your [Atlassian account settings](https://id.atlassian.com/manage-profile/security/api-tokens), select **Create API token with scopes**, choose Jira, and grant `read:jira-user` and `read:jira-work`.
2. Enter your Atlassian email address and token in Worklog. Choose **B2B** and enter your monthly net rate in PLN, or choose **UoP** for an employment contract. Create a separate local password of at least 10 characters.
3. In **Settings**, edit the name used in reports. Expand **Jira connection** to replace an expired token or add issues under **Extra Jira issue keys**. JQL searches only the latest 1,000 worklogs per issue. Worklog fetches the listed issues directly and counts duplicate entries only once.

Your browser must allow IndexedDB and connections to `https://api.atlassian.com`. If sync fails, check the token's expiry date and scopes, your access to the issues, and any CORS or CSP errors in the browser. After correcting the settings, click **Refresh**.

Worklog searches with `GET /search/jql` and uses `nextPageToken` for pagination. Jira may reject browser `POST` requests from `share.co3.io` with `403 XSRF check failed`. If you see this error, reload the app and click **Update to new version** when it appears.

## Review a month

### Calendar and hours

The first time you open Worklog, it shows the current month in Warsaw. After that, it restores the last month you selected for that profile. Each entry counts toward the day it started in `Europe/Warsaw`, even if it ended after midnight. Click a date to see its issues and logged time.

A dark background behind the day number marks today. An outline around the whole cell marks the selected day. Click **This month** to return to the current month. The status bar above the calendar identifies a **Past month** or **Future month**. For a past B2B month, **Invoiced** means you checked **Invoice issued**. Any missing hours remain visible.

The status bar compares all hours logged in the month against a target of eight hours per scheduled workday. For the current month, the target covers workdays through yesterday in Warsaw. For past months, it covers the entire month. **Required** in the summary always shows the full monthly target. Overtime and work on weekends or public holidays offset shortfalls. At 152 of 152 hours, for example, there is no missing-hours alert.

Day colors show individual results regardless of the monthly balance:

- **Red:** a past workday with no entries.
- **Amber:** a short workday or time logged while on leave.
- **Pale green:** time logged on a day off.

All entries count toward the total and appear in the TSV. A separate warning about work logged on leave does not block the export.

Double-click a date or select **Edit day** in the details panel. Use **Mark days** for a range within the displayed month. Leave and days off in lieu skip non-working days. You can manually mark a date as a working day or public holiday. **Use calendar** restores the default Polish work calendar.

### Contracts and invoice amounts

Contract and rate changes in **Settings** apply from the selected month until the next saved change. For B2B, Worklog calculates the net invoice amount as:

`monthly net rate × (working days − unpaid leave days) / working days`

Worklog rounds only the final amount to the nearest 0.01 PLN. A day off in lieu reduces required hours but does not change the daily rate. For example, with 21 working days, one day off in lieu, and one day of unpaid leave, the invoice amount is 20/21 of the monthly rate. UoP contracts have no invoice.

Click any displayed amount to replace all amounts with **Hidden**. Click **Hidden** to show them again. Your profile remembers this choice. To edit the rate, show the amount in **Settings** and click the pencil icon.

### Send the timesheet

In **Monthly summary**, expand a warning to see the affected dates or open **Email preview** to review the message. Download the TSV, then choose **Copy email** or **Open in Gmail**. Attach the TSV manually and, for B2B, include your invoice. Send the message from your email client.

## B2B invoice reminders

1. In **Settings**, switch **Invoice reminders** to **On** and allow browser notifications for the site. The switch takes effect immediately for your profile. You can turn it on or off without clicking **Save settings**.
2. Starting on your last scheduled workday of the month, Worklog sends one reminder a day at or after 09:00 Warsaw time, including weekends. It accounts for Polish public holidays, manual calendar changes, leave, and days off in lieu. If you have the entire month off, the invoice becomes due at the start of the next month.
3. Click **Invoice due** to open the oldest outstanding month. Check **Invoice issued** next to the amount or in the summary to confirm that month's invoice. Uncheck it to resume reminders. Downloading the TSV or opening Gmail does not mark the invoice as issued.

Tracking starts with the current Warsaw month when you first unlock the profile with this feature, regardless of which month you are viewing. Unconfirmed B2B invoices carry over into later months. One notification covers all outstanding invoices. Worklog encrypts their status in your local profile.

Browser notifications require an open Worklog tab and an unlocked profile. If the browser suspends the tab, Worklog checks for reminders when you return. Closing the tab stops scheduled checks. The in-app alert works even if you decline browser notifications.

## Local data and offline use

Worklog encrypts each profile's token, settings, calendar changes, and most recent fully synced month in IndexedDB. You cannot recover a forgotten local password. Clearing site data removes all local profiles, including settings and calendar changes.

- **Lock** locks the profile and removes any saved session key. It also locks the same profile in other open tabs that support `BroadcastChannel`. Your Share hosting session stays active.
- **Disconnect Jira** removes the local token and saved worklogs. You can revoke the token in Atlassian.
- **Delete local profile** removes the entire profile from this browser.

By default, Worklog asks for your password after each reload. On a trusted device, select **Keep me signed in** when creating or unlocking a profile. The browser remembers one profile across reloads, app updates, and browser restarts until you click **Lock**.

For a remembered session, IndexedDB stores a non-exportable Web Crypto key instead of your password. Anyone with access to that browser can open the profile. Other scripts on the same origin as `share.co3.io` (same protocol, host, and port) can use the key to read the data. A separate URL path does not isolate storage.

Worklog syncs when you unlock a profile, switch months, reconnect to the internet, return to the tab after at least five minutes away, or click **Refresh**. Sync stops when you close the tab. Offline, you can review the saved month, edit leave, and calculate the invoice amount. Exporting a TSV and preparing an email require a successful online refresh.

## Project structure

- `src/main.jsx`, `src/Account.jsx`, `src/Days.jsx`, `src/Summary.jsx`, and `src/ui.jsx`: React views and forms. `src/Invoices.jsx` handles invoice confirmations and notifications.
- `src/month.js`: calendar, hour targets, invoice calculations, TSV export, and email text. `test/worklog.test.js` covers the business rules and Jira responses.
- `src/jira.js`: REST requests, pagination, and filtering. `src/useWorklog.js` manages sync and queues writes. `src/vault.js` handles encryption and IndexedDB storage.
- `src/style.css` and `DESIGN.md`: styles and design guidelines.
- `src/useUpdates.js`: update checks. After Vite builds the app, `build-worker.js` adds the asset list and cache version to the service worker in `src/sw.js` and writes the result to `dist/sw.js`.
