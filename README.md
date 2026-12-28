# Dayferry

**A self-hosted planner for one person, across all your devices.**

[Quick start](#quick-start) · [Self-hosting](docs/deployment.md) · [User guide](docs/guide.md)

Each day gets a column. Drag a task to Friday, or leave it on today's list.
If you don't finish it, Dayferry carries it forward automatically.
Keep books, groceries and ideas that don't need a date below the calendar.

![Dayferry in light mode with five days, Nina’s birthday, a repeating sketch session and three undated lists](docs/dayferry.png)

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

## Plan a week

- **Choose your view.** Show one, three, five or seven days as space allows.
  Click a day heading to jump to a date or mark a birthday, anniversary or trip.
- **Organize a busy day.** Type `# After work` for a heading or `---` for a divider.
  Press **Shift + Enter** on a task to open its details and write Markdown notes.
  [Highlight tasks, format text and move lists between tabs](docs/guide.md#organizing-and-formatting-tasks).
  Download a CSV spreadsheet from **Account → Sync and import**.
- **Keep routines on the calendar.** Type `Swim every Tuesday and Thursday` in a
  day column. Check the schedule hint before saving. To change one occurrence
  or the whole series, open **Edit series**.

<details>
<summary>See the repeating task editor and its five-date preview</summary>

![A swim every Tuesday and Thursday with a shared packing reminder and the next five dates](docs/screenshots/repeat.png)

The parser understands both English and Polish, regardless of the interface language.
Try `Read every weekday` or `Water plants every 3 days`. Start the title with a backslash
(`\`) to keep the wording literal.

</details>

## On your phone

Install Dayferry from your browser. Swipe across empty space to change days,
or hold a task to drag it. Turn on **Swipe tasks on mobile** in Preferences
to move a task to tomorrow with a right swipe or send it to Trash with a left swipe.

| Today | Lists |
| :---: | :---: |
| ![Today’s tasks grouped under two headings](docs/screenshots/today.png) | ![Weekend ideas, groceries and reading lists, each with its own Add a to-do field](docs/screenshots/lists.png) |

| Calendar | Search |
| :---: | :---: |
| ![Month picker with weekends and labeled dates](docs/screenshots/calendar.png) | ![Matches for Nina in tasks and notes, grouped by date](docs/screenshots/search.png) |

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
