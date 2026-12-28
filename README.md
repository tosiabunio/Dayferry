# Dayferry

**A self-hosted planner for one person, across all your devices.**

[What’s new in 1.3](#new-in-13) · [Quick start](#quick-start) · [Self-hosting](docs/deployment.md) · [User guide](docs/guide.md)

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

## New in 1.3

**Edit checklists on the board.** Select **1/3** on *Review the cover* above.
Choose **Add item**, type and press Enter to keep adding items. Use the pencil
to rename or delete one. Drag its handle to reorder it, or focus the handle
and press **Alt + ↑** or **Alt + ↓**. The parent task stays open.
Preferences can remember expanded lists separately for the board and Focus mode.

**Reuse a plan.** Paste several lines into an empty task field and confirm
to create independent tasks. Duplicate a task in details or a whole list
from its **…** menu. Open notes or a repeating schedule from its icon.
Recurring tasks can start each occurrence with unchecked items and bring
forward notes from the previous occurrence.

**Share a list.** If the host [enables sharing](docs/deployment.md#optional-list-sharing),
open **… → Share list**. The recipient can read the list without an account.
Task notes and images stay private. You can set an expiry and revoke the link.

<details>
<summary>Preview the sharing options</summary>

<img src="docs/screenshots/share.png" width="320" alt="Sharing a grocery list for a week with an optional message">

</details>

**Plan a focus session.** Link the timer to a task in Focus settings.
Choose short and long breaks, track completed sessions or turn on automatic cycles.

**Focus on today.** Press **F** or choose **Focus mode** from the toolbar.
On a phone, open **Account → Focus mode**. Choose a background, hide completed
tasks or start a timed session. Pick 15, 25, 45 or 60 minutes, or enter your
own duration. Pause, resume or take a five-minute break when the timer ends. Press **Esc** to return to your previous view.

![Focus mode with a 25-minute timer linked to the outlined cover review task](docs/screenshots/focus.png)

**Keep images with the task.** Paste a picture, drop it on a note or select
**Add image** on your phone. Open a thumbnail for a larger view. Attachments
require a connection. [SQLite backups](docs/backup.md) include all images.

<details>
<summary>See a checklist with two image attachments</summary>

![A cover review with an interactive checklist and two landscape sketches](docs/screenshots/notes.png)

</details>

**Manage recurring tasks.** When two occurrences land on the same day,
see the original date and append notes from the earlier task. Skip one
occurrence or clear the checkboxes in the recurring template.
[Read the guide](docs/guide.md#focus-mode) for timer, attachment and offline behavior.

## Organize your tasks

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
