# CO3 Worklog

Keep the React app deployable as static Vite files under a dedicated HTTPS path. The browser talks directly to Jira. Use the [project map](README.md#project-structure) to locate the relevant modules.

## Before changing behavior

- **Calendar, billing, or reminders:** read [PRODUCT.md](PRODUCT.md). Use `Europe/Warsaw` for dates. Keep daily status, monthly hours, and B2B proration separate. Check the [invoice example](README.md#contracts-and-invoice-amounts) when changing how days off count.
- **Jira sync:** follow [Connect Jira](README.md#connect-jira). Use paginated `GET /search/jql` because browser POSTs can fail Jira's XSRF check. Preserve direct issue lookup for the 1,000-worklog search limit. Count each of the signed-in user's worklogs once.
- **Storage or sessions:** preserve [encrypted profiles and offline access](README.md#local-data-and-offline-use). Keep persistent sign-in opt-in. A failed sync must leave the last complete snapshot intact and exports disabled.
- **Interface:** use the [design map](DESIGN.md) and follow the relevant [CO3 layout and component rules](.impeccable/design-full.md). Support English and Polish throughout the UI. Keep the accounting email, both TSV reports and project documentation in English. Preserve original Jira and user content.

## Verify changes

- For code changes, run `npm test` and `npm run build`. Use the [production preview](README.md#run-locally) for browser checks.
- For forms and confirmations, run the [browser check](checks/language.mjs) with its mock Jira profile. Change the same record in a second tab **after** the first tab opens its draft or preview. Check that the stale action cannot overwrite the newer value and that unrelated edits still save. A broadcast can refresh props without updating the draft.
- For sign-in, delay the Jira identity response. Verify that the displayed trust choice cannot diverge from the submitted choice. Leave setup before the response, then reload and check that the abandoned request did not open or remember a profile.
- For synchronization, test Settings both untouched and with a draft. For bulk notification actions, make a reminder appear between opening the app and clicking the action. Reopen the inbox and check the unread count.
- For responsive controls, check Polish and English at 320 × 640 and 844 × 390 with text enlarged to 200%. Try a long selected value, a validation error and a pending save. Click the actual buttons: a visible control can still be covered by another panel.
- For calendar layout changes, check a six-week month on desktop and a narrow screen. On desktop, the full month must fit without scrolling. Selecting a day must not move the dates.
- For calendar color changes, check a confirmed day off during a school break in the month, year plan and break preview. Verify [date precedence](.impeccable/design-full.md#components) in both themes and check that the month's worklog warning is still visible.
- For changes to updates, caching, or profile storage, [verify an upgrade](README.md#verify-an-upgrade) with an existing profile.
