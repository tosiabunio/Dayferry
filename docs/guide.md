# Dayferry user guide

[English overview](../README.md) · [Polski](../README.pl.md)

## Repeating tasks

In a day column, try `Read every weekday`, `Run every Monday, Wednesday and Friday`,
`Spacer w weekendy`, `Trening w poniedziałki, środy i piątki` or `Kwiaty co 3 dni`.
A hint appears before saving. Prefix the title with `\` to keep it literal.
Undated lists always take the title literally.

Use **Make repeating** in task details to keep the task and move it to the first
matching date. Choose weekdays, weekends or individual days and check the next
five dates. To change one task or a series, open **Edit series** and choose the
scope before editing. A change from a later occurrence creates a separate series.
Shared notes apply to untouched tasks. Moved, completed and individually edited
tasks retain their contents. Deleted occurrences stay deleted.

## Calendar and task display

Click a day header, choose a date, then open **Day labels**. Birthdays and
anniversaries repeat yearly from their first date. Custom labels can appear
once or yearly. February 29 moves to February 28 in non-leap years. Click the
label below a day header to see every label for that date, edit one or delete
it. Editing or deleting a yearly label affects the entire series.

Weekends are marked separately. **Preferences → Calendar → Polish holidays**
shows the [Polish holiday calendar](https://eli.gov.pl/eli/DU/2025/296/ogl)
from 2011 onward, including [12 November 2018](https://eli.gov.pl/eli/DU/2018/2117/ogl)
and Christmas Eve from 2025. Dates are computed offline. Labels and holidays
leave task dates, weekly recurrence and rollover unchanged.

**Swipe tasks on mobile** is off by default. When enabled, swipe a task right
to move it to tomorrow in the board's time zone, or left to send it to Trash.
An Undo action is available after either gesture. Use the empty column space
to switch days, and keep holding a task before moving it to drag as usual.

In **Preferences → List style**, choose Plain, Circle, Square or Indent. Start
a task with `- ` to apply the selected style in calendar columns and undated
lists. Editing, search and export keep the original text.

## Sync and import

Open **Account → Sync and import** to check pending changes in this tab, see the
last confirmed save recorded locally, or retry writes and refresh the board.
Use **Download current backup** to save a server export after syncing all devices.

Choose a Dayferry JSON export (up to 16 MiB), then **Preview import**.
Exports from before the app was renamed are also supported.
Check the counts before choosing **Confirm import**. Import keeps existing IDs and
recurring occurrences, including local deletions. The counts include deleted records.
Missing day labels are added by ID even if preferences are skipped. Existing labels stay unchanged.
Preferences are only replaced when you check the box. If another device changes
which rows would be added, preview again. Import has no single-step undo.
