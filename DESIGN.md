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

Use Helvetica Neue with Helvetica and Arial fallbacks. Set tabular figures and right-align hours and totals. Keep issue titles and the email preview in the interface font. Wrap long text.

## Layout

Center the sheet at up to 1504 px. Place the deficit and next exception above the Monday-first calendar. Fit four to six weeks in the desktop viewport with totals above the selected day's scrollable entries at right. At 960 px and below, place both panels below the calendar; at 730 px and below, stack them and keep the schedule and target in the detail panel.

## Elevation & Depth

Use white surfaces and fine dividers on paper. Follow the system appearance unless the profile selects Light or Dark. In dark mode, use `#1d2727` surfaces on `#101616` paper, lighter status text and a dark tint for each status. Invert the date marker for today. Only the native dialog dims its surroundings.

## Shapes

Use 8 px corners on controls, 12 px on the table and 16 px on forms and dialogs.

## Components

Keep the sync timestamp beside its status. Missing data uses a dash, zero logged time uses `00:00`. Use visible keyboard focus and labeled icon buttons. Outline the selected date immediately. Mark today independently with a lime-on-ink date, preserving warning tints. Outside the current month, offer “This month” and identify the period and any confirmed past invoice alongside the hours status. Respect reduced motion for progress indicators and entry feedback.

Settings uses four tabs. Profile and Jira share a draft and a save action. Reminders and App contain immediate actions. Preserve drafts when switching tabs and focus the first invalid field on save. Use arrow keys, Home and End for keyboard navigation.

Use the same Logged and Required columns in Month totals and Monthly summary. Keep leave counts on one line. The Summary tab shows totals, invoice status and warnings before the expandable email preview. Breakdown opens with weekly balances. Keep download, copy and Gmail together on both tabs and within reach while scrolling.

Use the month heading to open Year overview. Keep the forecast beside month totals. On narrow screens, leave the seven date columns intact and show weekly balances in Monthly summary. Keep project details and sync changes collapsed until requested.

In the day panel, show each Jira space’s total and expand a single space by default. Keep comments with their individual worklogs and preserve line breaks. Expand day opens a wider dialog from the panel with all spaces open. Reverse the motion on close and use a short fade for reduced motion. Pair weekly status icons with OK or Short and leave weeks without completed days neutral.
