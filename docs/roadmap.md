# Ideas after Dayferry 1.2

These are candidates for discussion. No release dates or version numbers are assigned.
The [user guide](guide.md) describes the features available today.

## Make checklists easier to edit

Dayferry 1.2 lets you check items on the board. Adding and reordering them
still takes a trip to the notes editor.

- Add an item below an expanded checklist with Enter. Let Escape discard an
  empty draft. Keep headings, comments and other Markdown in their original order.
- Rename and reorder items with a keyboard or touch. Keep links clickable and
  avoid starting a drag of the parent task.
- Offer a per-device preference to remember expanded checklists. Start collapsed
  on a new device and keep the board and Focus mode independent.

Test concurrent edits on two devices, offline replay, undo, long labels and
multiple checklists separated by paragraphs. If an item has moved, avoid
applying an edit to a different item at the same position.

## Carry routines forward

- Let a recurring task start with fresh checkboxes on each occurrence while
  retaining the completed history and individual exceptions.
- Offer a preview of notes from the previous occurrence even when the two
  tasks are on different days. Show exactly what will be appended and avoid
  duplicates on retry.

## Improve focus sessions

- Allow custom break lengths and optional repeated work and break cycles.
- Consider a task-specific timer. Decide how to handle moving or completing
  the linked task, closing a tab and opening a second device.
- Test sleep and wake, denied notification permission and duplicate alerts
  before extending timers beyond a single tab.

## Make attachments more portable

- Queue uploads offline with visible progress, cancellation and retry.
  Define storage limits and clear pending files safely at sign-out.
- Explore a streaming archive for boards larger than the JSON import limit.
  Verify image integrity and preview task and attachment counts before restore.

## Other integrations to evaluate

- Opt-in daily agenda and reminders in the owner's time zone.
- Quick capture from a browser share sheet or an email, with a way to revoke
  access and prevent duplicate submissions.
- A read-only calendar feed with revocable access and explicit controls for
  including notes and completed tasks.

Keep each addition optional. Include English and Polish controls, keyboard and
touch access, and tests for the relevant offline and sync behavior.
