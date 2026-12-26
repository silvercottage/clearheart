# ClearHeart development tracker

## Handover

- Updated 2026-12-27
- Completed E001 / T001. Keep the reading, medication and import flows in the next mobile pass.
- Reproduce the remaining review findings at 320 px with existing readings and a keyboard.

## E001 · Make daily tracking easier on mobile

**Status** Active

**Done when** A person can log a reading, see it on Today immediately, and use the daily controls at narrow widths with a keyboard or touch.

### T001 · Today comparison and reading form

- [x] Show the reading closest to the current local time on the same calendar date a week earlier, with its recorded timestamp.
- [x] Use one date and time field in the reading form. Infer the period for new or retimed entries and preserve the stored timestamp and period when editing other fields.
- [x] Apply each save or import response in request order. Improve narrow layouts, reading dialog focus, and dark accent contrast.
- **Evidence** Chromium covered reading creation and editing, CSV import, medication creation and dose updates with an isolated SQLite database. It also covered keyboard focus and Lume in the reading dialog, Today at 320–1440 px, and rendering Trends and Doctor Report. The six dark accent fills and their hover colours exceed 4.5:1 against white.

### T002 · Remaining mobile review findings

- [ ] Settings lets Tab reach the page behind the dialog. Reuse native modal behaviour and verify initial focus, Escape and return focus in [Settings](src/components/UserSettingsModal.svelte).
- [ ] Today’s reading history is 574 px wide in a 282 px scroll area at a 320 px viewport. The edit and delete controls require horizontal scrolling. Give key values and actions a narrow layout in [Today](src/components/TodayView.svelte).
