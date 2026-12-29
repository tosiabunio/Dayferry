# Dayferry user guide

[Dayferry overview](../README.md) · [Self-hosting](deployment.md)

## Integrations

Press **Q** on the board or go to **Account → Quick capture**. See the
[integrations guide](integrations.md) for email, calendar subscriptions,
regional holidays and sharing text from another app.

## Quick access and mobile gestures

Open `/today` to start with one day without changing your usual column count.
Open `/focus` to start in Focus mode. Installed apps can offer these launch
shortcuts alongside `/capture`. On Android, try holding the installed app icon.
On iOS, create a shortcut that opens your Dayferry URL with the desired path
and add it to the Home Screen. You can also bookmark the URLs in a browser.

On a phone, pull down at the top of a day or list and release when prompted.
Type a task and press Enter to put it first. On a keyboard, type in the usual
input and press **Alt + Enter** to put the task first. Repeating schedules
still follow the series rules. Hold a task until the date strip appears,
then drag it onto a date. Pause at either edge to reveal more dates.
Choose **Undo** to reverse the move. You can still use **Move to date**
in task details.

Under **Preferences → On this device**, you can turn off the new gestures.
The following options are off by default.

- On supported devices, show the number of open tasks for today on the app
  icon. The count updates while Dayferry runs. Headings and dividers do not count.
- Choose a checkmark when completing a task or a paper boat when finishing
  today's last open task. Reduced motion disables both animations.

## Focus mode

Use **F** outside a text field, the focus icon on the toolbar, or **Account → Focus mode**
on a phone. Focus shows today in the board's time zone. Add, reorder, edit and
complete tasks as usual. **Esc** or the close button returns to the previous view.
Close an open dialog first. Focus settings let you hide completed tasks, change
the background and hide the idle timer.

Choose 15, 25, 45 or 60 minutes, or enter 1 to 180 whole minutes. Select **Start**.
Pause and resume as needed. **Reset timer** cancels the session. At the end,
choose a break or reset for another session. Leaving focus keeps a running
timer visible on the board and in the tab title.

In **Focus settings**, choose an open task for today to outline it on the board.
Completing or moving it away from today removes the outline. The clock continues.
The session counter increments after each work period. Reset the counter
separately from the timer. Short breaks default to 5 minutes, long breaks to
15 minutes after every fourth session. Both accept 1 to 180 minutes.
**Automatic cycles** starts the next phase as soon as the current one ends.
After sleep, it starts just one new phase on wake.

The timer belongs to this tab. It works offline and uses a deadline so it catches
up after sleep or a reload. Closing the tab ends the session. Sound and system
notifications are opt-in. The browser may delay alerts until the page wakes up
or require a new interaction to play sound after reloading.

## Repeating tasks

Press **R** to search series titles, filter active or ended series and sort by
frequency, title or next scheduled date. The date comes from the schedule,
including today. Moving, skipping or completing one task does not change it.
Frequency compares average intervals, accounting for multiple weekdays.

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

**Skip this occurrence** sends just that task to Trash. Undo or restore it to
bring it back. A moved occurrence shows its original date. Open **Earlier occurrence** to preview different notes from the previous
non-deleted occurrence, even on another day. Offline, the app can only use
loaded tasks. **Append earlier notes** keeps the current text.
**Copy earlier notes** replaces it after confirmation. Neither copies images.
Choose **Use notes for future occurrences** to update the template starting
with this occurrence while leaving individual exceptions in place.

**Reset checklist** clears checks on a single occurrence. To start future
tasks with empty checkboxes, choose **Edit series**, select the intended scope,
then enable **Start each occurrence with unchecked items**. This keeps
the original template intact. **Clear checks in template** instead edits
the template itself. Individual checks on a task never
change the shared template.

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

In **Preview**, tick an item to switch between `- [ ]` and `- [x]`. The row
shows completed items over total items. Select the count (for example **1/3**)
to expand the checklist under the title. Select an item to toggle it, then
select the count again to collapse the list. The main task stays independent.
Use **Undo last change** on the board to undo a check. Checks sync as note edits, including after offline work.

Use **Add item** under an expanded checklist. Enter commits the new item
and keeps the field open. Escape cancels the draft. Select the pencil to
rename or delete an item, and drag the grip or focus it and use Alt with
the up or down arrow to move it. Links still open independently. In Preferences,
enable **Remember expanded checklists on this device** for separate board
and Focus mode views. If another device changed the source notes, the server
rejects stale changes. Review the refreshed task before trying again.

## Quick actions

Click the note icon for details or the repeat icon for the schedule.
In details, choose **Move to top**, **Move to bottom** or **Duplicate task**.
Use Ctrl or ⌘ with D on a focused title if your browser permits it.
The new task is open and independent of the series. It keeps notes, checkbox
states, highlights and its own copy of any images. **Duplicate list** creates
a new list on the same tab, with independent open tasks and no shared link.

Paste two to 100 nonempty lines in an empty task field and confirm. Each line
becomes a separate task, up to 1,000 characters, with no schedule parsing.

## Sharing an undated list

If enabled, choose **… → Share list**, enter an optional message and choose
one day, one week, 30 days or no expiry. Select **Create link** and copy the
full URL before closing the dialog. Only one link can be active per list.
Open **Share list** again to revoke it. Deleting the list also revokes access.

Anyone with the URL can see the list name, message, titles and completion
states, including tasks added later. Reload the link to see changes. Revocation
blocks future reads. It cannot remove a copy someone has already viewed.
Notes, images, dates and other lists are excluded. Sharing requires a connection.

## Images in notes

While online, choose **Add image**, drop files onto the note or paste an image
into the editor. Each task holds up to eight still JPEG, PNG or WebP images
of up to 12 MiB and 50 megapixels each. The server stores a WebP copy up to
1920 pixels on its longest side and a thumbnail. Keep the original separately
if you need full resolution. Select a thumbnail to enlarge it. Confirming
**Remove image** permanently deletes that attachment.

Images belong to the individual task. Restoring a task from Trash recovers its
images. Cleanup removes them after 30 days in Trash, including skipped occurrences.
Attachments require an owner session and a connection. Text and checkboxes
remain editable offline. Allow for image data when sizing backups. CSV omits
images. JSON includes them, so use a [SQLite backup](backup.md) for recovery
if the JSON file exceeds the 16 MiB import limit.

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
`0006_repeating_tasks`, `0007_calendar`, `0008_highlights`, `0009_images` or `0010_routines_and_shares`. Tasks from older versions without highlight data start with no highlight.

Check the counts before choosing **Confirm import**. Dayferry adds all eligible
missing records. It skips IDs and recurring occurrences still present on the server,
including those marked as deleted. A previously purged task can be added again.
The preview counts include deleted records.

Missing day labels are added by ID even if preferences are skipped. Existing labels stay unchanged.
Preferences are only replaced when you check the box. If another device changes
which rows would be added, preview again. Import has no single-step undo.
