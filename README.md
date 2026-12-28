# Dayferry

**A self-hosted planner for one person, across all your devices.**

[What’s new in 1.1](#new-in-11) · [Quick start](#quick-start) · [Self-hosting](docs/deployment.md) · [User guide](docs/guide.md)

Each day gets a column. Drag a task to Friday, or leave it on today's list.
If you don't finish it, Dayferry carries it forward automatically.
Keep books, groceries and ideas that don't need a date below the calendar.

![Five days in Dayferry with a yellow cover review, green sketch sessions on Tuesday and Thursday, and three undated lists](docs/dayferry.png)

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

## New in 1.1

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
| ![Today in dark mode with a highlighted cover review, train tickets and a repeating sketch session](docs/screenshots/today.png) | ![Weekend ideas, groceries and reading lists, each with its own Add a to-do field](docs/screenshots/lists.png) |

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
[Add a language](docs/localization.md) · [Architecture](docs/architecture.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

## Contributors

OpenAI’s [ChatGPT](https://chatgpt.com/) contributed to Dayferry’s implementation, automated tests and documentation.
