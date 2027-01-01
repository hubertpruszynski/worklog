---
name: CO3 Worklog
colors:
  ink: "#121a1b"
  lime: "#eafcc5"
  gray: "#c8c8c8"
  paper: "#f8f8f8"
  muted: "#536061"
  line: "#e1e5e3"
  error: "#a02924"
  missing: "#ffebe8"
  caution: "#805100"
  short: "#fff3d4"
  complete: "#14613d"
  clear: "#e7f2eb"
  clearText: "#205338"
  calendar: "#edf0ee"
  dayOff: "#f7f9f8"
  focus: "#197172"
typography:
  body:
    fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "16px"
    lineHeight: 1.5
rounded:
  control: "8px"
  table: "12px"
  sheet: "16px"
spacing:
  small: "8px"
  medium: "16px"
  large: "24px"
---

## Overview

The month table is the primary surface. Keep exceptions close to their dates and the accounting message inside the summary dialog. `public/co3.png` is the [official CO3 lime logo](https://cdn.co3.io/co3_logo_lime.png), served locally for offline use. Display at 72 × 24 px with 24 px of clear space. The installable app uses square 192 and 512 px icons.

## Colors

Use the ink masthead and lime mark. Reserve lime on the sheet for today and the summary action. Pair icons with status labels: green checks for complete, amber warnings for short days or work on leave, red warnings for missing hours. Tint worked days off pale green with a check. Use neutral gray for empty days off, future workdays and unavailable data. Date colors remain independent of the monthly balance above the calendar.

## Typography

Use Helvetica Neue with Helvetica and Arial fallbacks. Use `--helper-size` (0.825rem) for secondary labels, keyboard hints and compact controls. Keep time values on one line, with tabular figures and right-aligned totals. Keep issue titles and the email preview in the interface font. Wrap long text.

## Layout

Center the sheet at up to 1504 px. Place the deficit and next exception above the Monday-first calendar. Fit four to six weeks in the desktop viewport with totals above the selected day's scrollable entries at right. At 960 px and below, place both panels below the calendar; at 730 px and below, stack them and keep the schedule and target in the detail panel.

Place the optional day card below the entries by default on desktop. Respect the user's saved panel order. Use a small lime date tile beside the name day and weather. Reserve one extra line when fun holidays are enabled so changing dates never moves the entries. Turn only the date number on selection and skip the motion when reduced motion is requested.

Align logged time along the bottom of each week. Let the date and status icon lead each cell, with captions reserved for exceptions. Use the visible text as the accessible name. Keep the full schedule and holiday name in the day panel and the accessible description. Search replaces the status bar with a query, filter and matching totals. Dim unrelated dates in place. Keep sync progress and cancellation visible while cached entries are on screen. Show the impact of a calendar change before saving and offer Undo afterward.

## Elevation & Depth

Use white surfaces and fine dividers on paper. Follow the system appearance unless the profile selects Light or Dark. In dark mode, use `#1d2727` surfaces on `#101616` paper, lighter status text and a dark tint for each status. Invert the date marker for today. Dim and blur the workspace behind open dialogs.

## Shapes

Use 8 px corners on controls, 12 px on the table and 16 px on forms and dialogs.

Use the local shadcn/ui controls in `src/components/ui/` and the shared dialog and form patterns in `src/ui.jsx`. Tailwind utilities are scoped to component sources, without Preflight. Keep the CO3 variables on the document root so portaled menus, tooltips and dialogs follow the selected theme. Keep Worklog's month grid and annual leave grid distinct from the single-date picker.

Use Quick actions as a searchable dialog on desktop and a bottom sheet on phones. Use the shared shadcn/ui DatePicker on every device. The entire field opens one calendar with month and year menus; native date inputs can open a second picker. Give destructive actions a separate confirmation with a clear cancel action. Use a brief toast for save feedback and keep Undo directly accessible.

On phones, use full pages for Calendar, Today, Leave, Summary and Settings. Anchor the navigation above the bottom safe area and keep every icon and label visible at 320 px. Highlight the current page. Leave, Summary and Settings have a back arrow that follows browser history. Keep page or dialog presentation stable during rotation so drafts survive. Today prioritizes logged time, the daily target and the next action. Swipe up on Day details to expand a date or down on a dialog heading to dismiss it. Keep tap targets for both gestures.

Use a short directional transition between dock pages unless reduced motion is enabled. Restore the selected tab and scroll position on return. Pull to refresh only at the top. Holding a day opens quick actions; holding and dragging highlights the range before opening the editor. Keep Refresh and Mark days available without gestures.

## Components

Keep the sync timestamp beside its status. Missing data uses a dash, zero logged time uses `00:00`. Use visible keyboard focus and labeled icon buttons. Outline the selected date immediately. Mark today independently with a lime-on-ink date, preserving warning tints. Outside the current month, offer “Current month” and identify the period and any confirmed past invoice alongside the hours status. Respect reduced motion for progress indicators and entry feedback.

Settings uses a sidebar on desktop and a section selector on narrow screens. Keep the version, release notes and update action in the sidebar footer or mobile footer. Scroll content independently of navigation. Search opens the relevant section and focuses the result. Profile, Invoicing and Jira share a draft and a save action. Profile also holds theme and local security. Invoicing groups contract, monthly rate and invoicing app URL. Calendar holds density, panel visibility and school breaks. Day card holds city search, private dates and display controls. Reminders apply immediately. Backup & sync shows Share status, version history and encrypted file controls. Show conflicting fields before asking which values to keep. Help groups keyboard shortcuts and data sources. Preserve drafts when switching sections and focus the first invalid field on save. Use arrow keys, Home and End for keyboard navigation.

When enlarged text or a short viewport leaves too little room for the sidebar, switch to the section selector and one scrolling content area. Keep Save and Discard outside that area. Let long selections wrap, open collapsed search targets before focusing them, and explain denied browser notification permission once for the group.

Use the same Logged and Required columns in Month totals and Monthly summary. Keep leave counts on one line. Expand the Net invoice label for the calculation. Display amounts as plain text with one global Private mode toggle in the top bar. Show one closing step at a time in Summary. Mark completed steps with checks and allow revisiting them. Keep dates and issue links beside each warning in Review. Keep the current confirmation within reach in the sticky footer. Show completion times after email confirmation. Breakdown opens with weekly balances.

Keep the expanded day card read-only. Pin the full-width date header and section navigation outside the scrolling content. Show Day, Weather (or Sky) and Explore only when relevant. Group historical events and famous birthdays under Explore. Hide navigation when only one section is available.

Use the month heading to open Year overview. For both month and year navigation, place the period first, then the previous and next arrows together on its right. Share year navigation, sync and export across tabs. Show the chart on Overview and exact figures on Months. Fit all twelve months vertically at 1280 × 720, with sticky dates and column labels for smaller screens and zoom. Keep comparisons under Projects. Worklogs shows its own search coverage because saved totals alone cannot be searched.

Use a section selector on narrow screens. Patterns pairs a keyboard-navigable heatmap with a date and hour readout. Put exact month comparisons next to the balance bars. In Finance, keep rate history collapsed and apply Private mode to every amount.

In finished years, use Recap for one highlight at a time: an oversized lime value on ink, a short comparison and accessible previous/next controls. Keep the transfer review separate from the highlights. Print the complete story and month ledger on white. In Long weekends, use twelve month buttons with counts to navigate the year without scrolling through each result.

Show Plan leave above the month by default. Across Find dates and Long weekends, align days off and leave cost in separate columns. Show one selected break beside the list, with a calendar distinguishing new paid days from existing time off. Stack the list above the calendar and collapse the search period on narrow screens.

Year plan is the home for both saved and new plans. Keep dates stationary as the selection changes. Share a single key across the month, year and break previews: confirmed time off (green) takes precedence over planned (solid blue), suggested (dashed blue), holiday (amber), long weekend (teal) and school break (violet), in that order. Use faint tints and lighter type for the last three: they are calendar hints, not leave selections. Keep a violet dot on overlapping school dates. Explain confirmed leave on the date itself. In the month grid, color the date number independently of the worklog status, and name school breaks in day details and the accessible description.

Show suggestion filters only after Suggest. Preview on hover, focus or tap. Keep Apply distinct from saving and booking. On phones, show the exact suggested dates and keep the count and Review action visible while scrolling. Expose Confirm leave from the calendar and planner.

Dragging a selected paid day previews the new dates for the whole break. Offer Move as a keyboard and tap alternative. Keep historical weather behind a per-break action and show the dates, destination and available years alongside the comparison.

Keep the forecast beside month totals. Show the previous balance and adjusted plan below the unadjusted requirement. Replace closing steps with the submitted figures and a separate Jira comparison when closed. In full-screen mode, hide the side panel and show selected days in a dialog. On narrow screens, leave the seven date columns intact and show weekly balances in Monthly summary. Keep project details and sync changes collapsed until requested.

Keep the pace hint short and show its assumptions on demand. Match the panel's reading order to the chosen section order. Include shortcuts in tooltips. Use a short directional transition only when changing months. Keep date feedback immediate while dragging, with a two-tap Range option on touch screens. Respect reduced motion.

In the day panel, show each Jira space’s total and expand a single space by default. Keep comments with their individual worklogs and preserve line breaks. Expand day opens a wider dialog from the panel with all spaces open. Reverse the motion on close and use a short fade for reduced motion. Pair weekly status icons with OK or Short and leave weeks without completed days neutral.
