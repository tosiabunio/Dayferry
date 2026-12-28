# Dayferry user guide

[Dayferry overview](../README.md) · [Self-hosting](deployment.md)

## Repeating tasks

In a day column, try `Read every weekday`, `Run every Monday, Wednesday and Friday`
or `Water plants every 3 days`. English and Polish schedules work in either interface language.
A hint appears before saving. Prefix the title with `\` to keep it literal.
Undated lists always take the title literally.

Use **Make repeating** in task details to keep the task and move it to the first
matching date. Choose weekdays, weekends or individual days and preview up to
five dates. To change one task or a series, open **Edit series** and choose the
scope before editing. Choosing **This and future occurrences** for a date after
the series start creates a separate series. **Only this occurrence** changes one task.
Shared notes apply to untouched tasks. Moved, completed and individually edited
tasks retain their contents. Deleted occurrences stay deleted.

## Organizing and formatting tasks

Use the highlighter beside a task or open its details with **Shift + Enter**.
Choose one of six colors or **No highlight**. Changing the color in details
affects that occurrence. Use **Edit series** to change the shared highlight.
Individually edited tasks keep their overrides.

In details, choose **Today**, **Tomorrow**, **Move to date**, or **Move to list**.
Lists are grouped by tab. To move an entire list, open its menu and choose
**Move to tab**. The list is appended to the destination with its tasks in order.

Select text in a title or note and press **Ctrl + B**, **Ctrl + I** or **Ctrl + K**
for bold, italics or a link. On macOS use **⌘** instead of **Ctrl**. For a link,
type the URL over the selected placeholder. The toolbar in details also supports
headings and bullets. In notes, select several lines and choose **Checklist**
to turn each into a checkbox. Dayferry stores the Markdown source.

## Calendar and task display

Click a day header, choose a date, then open **Day labels**. Birthdays and
anniversaries repeat yearly from their first date. Custom labels can appear
once or yearly. February 29 moves to February 28 in non-leap years. Click the
label below a day header to see every label for that date, edit one or delete
it. Editing or deleting a yearly label affects the entire series.

Weekends are marked separately. **Preferences → Calendar → Polish holidays**
shows the [Polish holiday calendar](https://eli.gov.pl/api/acts/DU/2025/296/text/T/D20250296L.pdf#page=2)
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

Use **Download CSV** for a spreadsheet of saved tasks, including completed tasks.
Each row gives the date or tab and list, position starting at 1, title, notes,
completion status and highlight. Formula-like values receive a leading apostrophe.
CSV excludes deleted records and recurrence rules. Use JSON for reimport.

Choose a Dayferry JSON export (up to 16 MiB), then **Preview import**.
The [importer](../apps/api/src/import.ts) accepts the current schema and older
exports with schema versions `0004_rollover_origin`, `0005_agent_access`,
`0006_repeating_tasks` or `0007_calendar`. Older tasks start without a highlight.

Check the counts before choosing **Confirm import**. Dayferry adds all eligible
missing records. It skips IDs and recurring occurrences still present on the server,
including those marked as deleted. A previously purged task can be added again.
The preview counts include deleted records.

Missing day labels are added by ID even if preferences are skipped. Existing labels stay unchanged.
Preferences are only replaced when you check the box. If another device changes
which rows would be added, preview again. Import has no single-step undo.
