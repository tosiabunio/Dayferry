# Dayferry

**A self-hosted planner for one person, across all your devices.**

[What’s new in 1.5](#new-in-15) · [Quick start](#quick-start) · [Self-hosting](docs/deployment.md) · [User guide](docs/guide.md)

Each day gets a column. Drag a task to Friday, or leave it on today's list.
If you don't finish it, Dayferry carries it forward automatically.
Keep books, groceries and ideas that don't need a date below the calendar.

![Five days in Dayferry with the cover checklist open, one item checked and three undated lists below](docs/dayferry.png)

## Quick start

Use **Node.js 22.18 or later in the 22.x series** and npm. The local demo uses
a real SQLite database and works without a Google account.

```sh
git clone https://github.com/tosiabunio/Dayferry.git
cd Dayferry
npm ci
cp .env.example .env
npm run dev
```

Open [localhost:5173](http://localhost:5173). Select **English** if needed, then
choose **Sign in for development**.
Press **N** to focus today’s input, type a task and press **Enter** to save.
Use **T** to return to the home view or **?** for shortcuts.
Keep development sign-in on your own machine.

**Running on a server?** Follow the [self-hosting guide](docs/deployment.md) to set up
Docker Compose with automatic HTTPS or use your own container host. Both options
use persistent storage and limit Google sign-in to your email address.

## New in 1.5

### Put a task first or move it to another day

On your phone, pull down from the top of a day or list. Release when prompted,
type the task and press **Enter** to put it first. With a keyboard, type in the
usual **Add a to-do** field and press **Alt + Enter**.

To move *Return library books* from Tuesday to Thursday, hold the task until
the date strip appears, then drop it on **Thu 31**. Hold near either edge to
see more dates. Choose **Undo** to put the task back.

| Pull to add | Drag to Thursday | Find a series |
| :---: | :---: | :---: |
| ![Tuesday’s task list with the Release to add at the top prompt above Winter issue](docs/screenshots/pull-to-add.png) | ![Return library books held over Thursday the 31st on the date strip](docs/screenshots/drag-to-date.png) | ![Five active series matching sketch, sorted by next occurrence](docs/screenshots/series-browser.png) |

### Find your next recurring task

Press **R** or open **Repeating to-dos**. Search titles, filter by **Active**
or **Ended**, and sort by frequency, title or next occurrence. Each active
series shows its next scheduled date. Moving or skipping one task leaves
the schedule intact.

### Open Dayferry where you need it

Bookmark `/today` to open a single day without changing your usual layout,
or `/focus` to open Focus mode. On supported devices, the installed
app offers both shortcuts alongside `/capture`.

Under **Account → Preferences → On this device**, you can turn off the new
gestures or show today's open task count on the app icon where supported.
The count updates while Dayferry runs.

<details>
<summary>See the device settings and the paper boat animation</summary>

Choose **Checkmark** for a small animation each time you finish a task, or
**Paper boat** to watch a boat sail across the screen when you finish the last
task of the day. Animations are off by default and respect reduced motion.

| Preferences on this phone | Today's last task is done |
| :---: | :---: |
| ![Device settings with gestures and the app icon count enabled, and Paper boat selected](docs/screenshots/device.png) | ![An orange paper boat sailing below Tuesday’s completed tasks](docs/screenshots/paper-boat.png) |

</details>

## New in 1.4

### Save a link now, plan your day later

Press **Q** on the board or bookmark `/capture`. On supported devices, install
Dayferry and share a page from your browser. The link goes into **Notes**.
Pick a date or an undated list like *Reading list*, then choose **Add task**.
If you’re offline, Dayferry queues the task until you reconnect.

Open **Account → Integrations → Daily agenda** to get your plan by email.
The example below sends open tasks, including recurring ones, at 7:30 every
weekday in the board’s time zone. Choose English or Polish, try
**Send test email**, then **Save** your schedule.

| Save an article to a list | Get a weekday agenda |
| :---: | :---: |
| ![Quick capture with a cover design article, a link in Notes and Reading list selected](docs/screenshots/quick-capture.png) | ![Daily agenda set for 7:30 AM in Warsaw, Monday through Friday, with notes and completed tasks excluded](docs/screenshots/daily-agenda.png) |

### Add tasks by email or view them in your calendar

**Email to task.** Choose **Create address** in Integrations. Send a message
from your account to that address. The subject becomes today’s task and the
body becomes its notes. To add several tasks, reply to your agenda with one
task per line.

**Calendar subscription.** Choose a date range and select
**Create calendar link**. Copy the private URL before closing the panel and subscribe to it in
your calendar app. Dated tasks appear as read-only, all-day events. Anyone
with the link can see the selected data. Notes are off by default, and you
can revoke the link at any time.

Email and calendar subscriptions are **off by default**. The
[integrations guide](docs/integrations.md) covers SMTP for outgoing mail,
the gateway for incoming messages and the `CALENDAR_FEED` server setting.

### See holidays across countries

In **Preferences → Calendar → Regional holidays**, choose national or regional
calendars for Canada, France, Germany, the UK and the US. You can keep Polish
holidays enabled separately. The labels work offline and leave task dates
unchanged.

![Five days on the summer board with Canada Day on July 1 and US Independence Day on July 4 above the task lists](docs/screenshots/holiday-week.png)

<details>
<summary>See the email, calendar subscription and regional holiday settings on a phone</summary>

| Email and calendar access | Regional calendars |
| :---: | :---: |
| ![Email to task and calendar subscription settings with a range from seven days ago to 90 days ahead](docs/screenshots/calendar-subscription.png) | ![Polish holidays enabled alongside US and Canadian national holidays, Scotland and Bavaria](docs/screenshots/regional-holidays.png) |

</details>

## New in 1.3

### Share a list without sharing your board

Planning a weekend away? Open **… → Share list** on *Groceries*, add a
message and choose when the link expires. Select **Create link** and copy
the URL before closing the dialog. Self-hosters can
[enable list sharing](docs/deployment.md#optional-list-sharing) with `LIST_SHARING=true`.

| What you set up | What the recipient sees |
| :---: | :---: |
| ![Share list dialog for Groceries with a weekend message and a one-week expiry](docs/screenshots/share.png) | ![Read-only grocery list showing the message and three completed items](docs/screenshots/shared-list.png) |

Anyone with the link can read the list without signing in. Reloading shows
new task titles and updated checkmarks. Notes, images and other lists stay
private. To stop sharing, reopen **Share list** and choose **Revoke link**.
[How shared links work](docs/guide.md#sharing-an-undated-list)

### Edit a checklist or add several tasks

For steps that belong together, select **1/3** on *Review the cover*.
Choose **Add item** and press **Enter** after each step. Use the pencil to
rename or delete a step. Drag its handle to reorder it, or focus the handle
and press **Alt + ↑** or **Alt + ↓**. Checking off a step leaves the parent
task open. In Preferences, enable **Remember expanded checklists on this device**
to keep separate views for the board and Focus mode.

For tasks you want to schedule independently, paste 2 to 100 lines into an
empty **Add a to-do** field and choose **Add tasks**. Each nonempty line
becomes a task. Pasting `Call Nina every Tuesday` this way keeps the words
in the title without creating a schedule.

| Rename a checklist item | Add three tasks from the clipboard |
| :---: | :---: |
| ![Editing the second step of Review the cover with save, cancel and delete controls](docs/screenshots/checklist-edit.png) | ![Confirmation before adding three separate tasks without repeating schedules](docs/screenshots/paste.png) |

### Run a focus session

Press **F** or choose **Account → Focus mode** on a phone. In **Focus settings**,
pick a task to outline it and set your short and long breaks. Choose a work
duration and press **Start**. With **Automatic cycles** enabled, the timer
switches between work and breaks on its own. A long break follows every fourth
session. Press **Esc** to return to the board while the timer keeps running.

![Focus settings with Review the cover selected, automatic cycles enabled and a five-minute break after one completed session](docs/screenshots/focus.png)

### Reuse a plan

- **Copy a task or list.** Choose **Duplicate task** in details or **… → Duplicate list**.
  Copies start open and keep their checklist progress. A copied list has no shared link.
- **Start a routine with a fresh checklist.** Select the repeat icon, choose the
  scope in **Edit series** and enable **Start each occurrence with unchecked items**.
  The original template keeps its checks.
- **Carry notes forward.** Select the note icon and select **Earlier occurrence**.
  Append the earlier notes or replace the current text. Choose **Use notes for future occurrences**
  to update the template. [Repeating tasks](docs/guide.md#repeating-tasks)

## Organize your tasks

**Keep images with the task.** Paste a picture, drop it on a note or select
**Add image** on your phone. Open a thumbnail for a larger view. Attachments
require a connection. [SQLite backups](docs/backup.md) include all images.

<details>
<summary>See a checklist with two image attachments</summary>

![A cover review with an interactive checklist and two landscape sketches](docs/screenshots/notes.png)

</details>

**Highlight a task or a whole series.** Choose one of six colors with the
highlighter beside a task. In the example above, the cover review is yellow
and every sketch session is green. Open **Edit series** to change the shared
color, or open a single occurrence to give it its own highlight.

| Task details | Repeating task |
| :---: | :---: |
| ![Cover review with a yellow highlight, quick move buttons and a Markdown checklist](docs/screenshots/details.png) | ![Sketch sessions with a green highlight, shared notes and the next five Tuesday and Thursday dates](docs/screenshots/repeat.png) |

**Turn notes into a checklist.** Press **Shift + Enter** on a task to open
its details. Select several lines in **Write**, choose **Checklist**, then
switch to **Preview**. The toolbar also supports headings, bullets and links.
Use **Ctrl + B**, **Ctrl + I** and **Ctrl + K** for bold, italics and links
in titles or notes. On macOS, use **⌘** instead of **Ctrl**.

**Move a task or an entire list.** In task details, choose **Today**,
**Tomorrow**, **Move to date** or **Move to list**. To take a whole list
to another tab, open the list’s **…** menu and choose **Move to tab**.
The tasks keep their order.

**Export to a spreadsheet.** Sync your devices, then open **Account → Sync and import**
and choose **Download CSV**. Each row includes the date or tab and list,
position, title, notes, completion status and highlight. For a copy you can
import back into Dayferry, choose **Download current backup** to save JSON.
JSON includes images. If the file exceeds the 16 MiB import limit, use a
[SQLite backup](docs/backup.md) for recovery.

<details>
<summary>See the list menu and CSV download on a phone</summary>

| Move a list between tabs | Download CSV or JSON |
| :---: | :---: |
| ![Groceries menu showing Move to tab alongside the list ordering controls](docs/screenshots/move-list.png) | ![Sync and import panel with separate links for the JSON backup and CSV spreadsheet](docs/screenshots/export.png) |

</details>

## Plan a week

- **Choose your view.** Show one, three, five or seven days as space allows.
  Click a day heading to jump to a date or mark a birthday, anniversary or trip.
- **Organize a busy day.** Type `# After work` for a heading or `---` for a divider.
- **Keep routines on the calendar.** Type `Sketch for 15 minutes every Tuesday and Thursday`
  in a day column. Check the schedule hint before saving. Dayferry understands
  English and Polish schedules in either interface language. Start the title
  with a backslash (`\`) to keep the wording literal.

## On your phone

Install Dayferry from your browser. Swipe across empty space to change days,
or hold a task to drag it. Turn on **Swipe tasks on mobile** in Preferences
to move a task to tomorrow with a right swipe or send it to Trash with a left swipe.

| Today | Lists |
| :---: | :---: |
| ![Today in dark mode with the cover checklist expanded below its title](docs/screenshots/today.png) | ![Weekend ideas, groceries and reading lists, each with its own Add a to-do field](docs/screenshots/lists.png) |

<details>
<summary>See the calendar and search on a phone</summary>

| Calendar | Search |
| :---: | :---: |
| ![Month picker with weekends and labeled dates](docs/screenshots/calendar.png) | ![Matches for Nina in tasks and notes, grouped by date](docs/screenshots/search.png) |

</details>

**Offline work.** Open your board online first. The built app caches loaded days
within 60 days of today and queues edits until you reconnect. To test offline
reloads locally, [serve the production build](docs/running-locally.md#serve-the-built-app). Check pending
changes under **Account → Sync and import** before switching devices.

**Language.** Dayferry follows your browser's preferred languages. Choose English
or Polish on the sign-in screen or under **Account → Preferences**. Each browser
remembers its choice, even offline.

## Your data and integrations

| Goal | Where to start |
| --- | --- |
| Save a portable copy | Sync all devices, then choose **Account → Sync and import → Download current backup**. [Import and export](docs/guide.md#sync-and-import) |
| Protect the whole instance | Schedule consistent SQLite backups and practice a restore. [Backup guide](docs/backup.md) |
| Connect an AI assistant | Give each client its own expiring, revocable token. Start with read-only access. [MCP setup](docs/mcp.md) |
| Script local tasks | Use the [JSON CLI](AGENTS.md) against a local development instance. |

## Development

Dayferry uses React and Vite in [apps/web](apps/web), Fastify and SQLite in
[apps/api](apps/api), and shared TypeScript rules in [packages/domain](packages/domain).
The [Playwright suite](e2e) covers desktop and mobile browsers.

[Local configuration](docs/running-locally.md) · [Contributing and tests](CONTRIBUTING.md) ·
[Add a language](docs/localization.md) · [Architecture](docs/architecture.md) · [Future ideas](docs/roadmap.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

## Contributors

OpenAI’s [ChatGPT](https://chatgpt.com/) contributed to Dayferry’s implementation, automated tests and documentation.
