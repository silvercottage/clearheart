# ClearHeart development tracker

## Handover

- Updated 2027-01-02
- Next up is E003 / T008. Start by reviewing the order of date range, view, and chart type at 320 px and desktop widths.
- Daily tracking (E001) and medication workflows (E002) are complete. After chart review (E003), continue with data and reporting (E004), then shared controls and accessibility (E005).

## Shared acceptance checks

- Keep existing actions, fields, filters, saved preferences, and export formats reachable. Preserve stored records, calculations, and file compatibility.
- Check each affected workflow at 320 px and desktop widths, with keyboard and touch, light and dark themes, and large text. Include a long label or realistic history where it affects layout.
- Exercise empty, populated, and relevant failure states. Confirm that successful changes appear without a reload, failed saves keep input available for retry, and repeated activation cannot duplicate a write.
- Run lint and a production build. Use an isolated database when exercising import, reset, and restore.

## E001 · Make daily tracking easier on mobile

**Status** Complete

**Done when** A person can log a reading, see it on Today immediately, and use the daily controls at narrow widths with a keyboard or touch.

### T001 · Today comparison and reading form

- [x] Show the reading closest to the current local time on the same calendar date a week earlier, with its recorded timestamp.
- [x] Use one date and time field in the reading form. Infer the period for new or retimed entries and preserve the stored timestamp and period when editing other fields.
- [x] Apply each save or import response in request order. Improve narrow layouts, reading dialog focus, and dark accent contrast.
- **Evidence** Chromium covered reading creation and editing, CSV import, medication creation and dose updates with an isolated SQLite database. It also covered keyboard focus and Lume in the reading dialog, Today at 320–1440 px, and rendering Trends and Doctor Report. The six dark accent fills and their hover colours exceed 4.5:1 against white.

### T002 · Make reading history usable on a phone

- [x] Use a narrow reading list with date, blood pressure, pulse, category, and touch-sized row actions. Keep context, notes, symptoms, and calculated measures in Reading details.
- **Acceptance** At 320 px, find a reading using the existing search and period filters, open its details, edit it, and reach delete confirmation without horizontal scrolling. Verify that the desktop table and incremental loading still work.
- **2026-12-28 evidence** Chromium with isolated SQLite covered both layouts, search and period filters, keyboard disclosure, editing, delete confirmation and cancellation, actual deletion, and incremental loading. The 320 px large-text check measured confirmation controls for overlap.

### T003 · Clarify what needs attention on Today

- [x] Put the latest reading and last-week comparison first in the main cards. Show the number of doses due and the next upcoming dose above them, with a jump to the checklist.
- **Acceptance** The first screen makes the next action clear for someone with no readings, someone reviewing a recent reading, and someone with a dose due. The comparison date, daily metrics, history, and dose controls remain reachable.
- **2027-01-02 evidence** Chromium covered empty and recent-reading states, both reading comparisons, and due and upcoming doses at 320 px and desktop widths. The View doses link moved keyboard focus to the checklist.

### T004 · Shorten the path through Log Reading

- [x] Group the reading values above date and time. Keep arm, posture, medication timing, symptoms, and notes in an expandable section. Label each stepper and link the pressure validation error to the diastolic field.
- **Acceptance** A person can enter values and save one-handed on a phone. They can still retime a reading, use every stepper and detail field, and edit existing data. Invalid input points to the relevant field and keeps the draft.
- **2026-12-28 evidence** Chromium covered entry at 320 px, all 12 steppers, supporting fields, retiming, validation, Lume, Escape, and focus return. The combined touch test forced a failed save, retried without losing the draft, filtered history, and verified the edited record in isolated SQLite.

### T005 · Settings keyboard follow-up

- [x] The old Settings dialog was replaced by a Settings page, resolving the reported dialog focus-leak path.
- **2026-12-28 evidence** Chromium exercised saving theme preferences and navigating through Settings at 320 px. The cross-app keyboard pass is tracked in E005 / T014.

## E002 · Make medication actions easier to distinguish

**Status** Complete

**Done when** A person can see what is due and can tell when an action edits a medication, records a change, or marks a dose.

### T006 · Clarify the daily checklist

- [x] Show Due, Upcoming, or Taken at beside the medication, dose, and time. Provide a named mark, undo, or retry action for the individual dose.
- **Acceptance** A person can mark and unmark the intended dose in a multi-dose schedule. Progress and reminders update immediately, and a failed request leaves an obvious retry path.
- **2027-01-02 evidence** A 320 px Chromium test with isolated SQLite forced a failed write, checked that progress and both dose states stayed intact, retried by touch, verified the saved time, and used the keyboard to undo it. Light, dark, and large-text layouts were checked.

### T007 · Clarify medication management

- [x] Place Edit Details, Record Change, and Remove consistently. Share dose-time controls across forms and explain the effect of removal on dose logs and change history.
- **Acceptance** A person can add a medication, edit its details, record a dosage or schedule change, and find the resulting history entry. Existing statuses, schedules, and remove confirmations remain available.
- **2027-01-02 evidence** At 320 px in dark-mode Chromium with isolated SQLite, added two dose times, edited details, recorded dosage and schedule changes, paused the medication, then cancelled and confirmed removal. The change timeline was retained.

## E003 · Make Trends easier to read and adjust

**Status** Planned

**Done when** A person can choose a date range and understand the chart’s measure, units, and visible series before using advanced controls.

### T008 · Simplify the chart control order

- [ ] Put range, view, and chart type in a consistent order. Give series, goals, and medication markers a clear place in the relevant view.
- **Acceptance** At 320 px and desktop widths, switch date range, chart type, and visible series. Check all four views, every compatible chart style, saved per-view preferences, chart downloads, and medication-change analysis.

### T009 · Clarify chart states and values

- [ ] Make units, date labels, legends, and missing-data messages clear. Check how one reading, one populated period, and long histories render across the available chart types.
- **Acceptance** Chart marks and tooltips match stored values. A missing period stays absent, goal and medication markers remain interpretable, and turning off all series explains how to show data again.

## E004 · Make Settings, reports, and data actions easier to find

**Status** Planned

**Done when** A person can find appearance settings, preview a date range, export it, and understand the effect of an import or reset.

### T010 · Improve Settings section navigation

- [ ] Make Appearance, Monitor, Patient details, and Data & exports easy to scan and jump to. Keep Save Settings in reach and associate feedback with the action that produced it.
- **Acceptance** Find and save theme, large text, monitor defaults, and patient details on a narrow phone. Navigate between sections by keyboard and verify saved values after a reload.

### T011 · Make report scope and output clear

- [ ] Show the active date range clearly in Doctor Report and the Settings export area. Review the labels for report PDF, readings CSV, Print, and full JSON backup.
- **Acceptance** Changing dates in either view updates the other. Verify the selected records in the report preview, PDF, CSV, and print output. Confirm a full JSON backup still includes all supported records.

### T012 · Make import and recovery predictable

- [ ] Make file selection, preview, merge or replace, and results distinct steps. Put destructive actions beside a clear description of their effect.
- **Acceptance** On an isolated database, import CSV and JSON, restore a full backup, and verify the existing replace, duplicate, and reset behavior. Show what was imported or skipped and preserve a useful retry path after failure.

## E005 · Refine shared controls and finish the accessibility pass

**Status** Planned

**Done when** Similar actions look and behave consistently across Today, Trends, Medications, Doctor Report, and Settings.

### T013 · Align controls and terminology

- [ ] Review button emphasis, spacing, date inputs, empty states, and status messages across the five pages. Reuse established styles where the same action currently looks different.
- **Acceptance** Each page has a clear primary action where needed. Long labels reflow, existing Lume definitions stay reachable, and status and error messages use consistent language.

### T014 · Verify keyboard and touch workflows end to end

- [ ] Check navigation, dialogs, menus, tooltips, and sticky controls. Use the reading dialog as the reference for initial focus, Escape, and return focus in Import and Medication dialogs.
- **Acceptance** Complete logging, editing, dose marking, chart switching, theme saving, and export with the keyboard. Confirm focus is visible and unobscured, dialogs contain focus and return it to the opener, and the same actions remain usable by touch with large text and reduced motion.
