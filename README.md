# Dayferry

**English** · [Polski](README.pl.md)

**A self-hosted daily planner that carries unfinished tasks into today.**

Plan your week in columns. Drag a task to Friday, keep a reading list below the
calendar, or type `Swim every Tuesday` to start a routine. When a day ends,
unfinished tasks move forward automatically.

![Dayferry showing five days and undated lists with sample tasks](docs/dayferry.png)

Dayferry is designed for one person across multiple devices. It runs as a web
app with a SQLite database. Install it on your phone, edit offline and sync
when you reconnect. Optional MCP access lets you give an agent a scoped,
revocable token.

## Try it locally

Use Node.js 22.18 or later in the 22.x series. From a fresh checkout, run

```sh
npm ci
cp .env.example .env
npm run dev
```

Open [localhost:5173](http://localhost:5173) and choose **Sign in for development**.
Keep this mode on your own machine. A production instance requires HTTPS and
Google sign-in restricted to one email address.

[Local configuration](docs/running-locally.md) · [Self-hosting](docs/deployment.md) ·
[Backups and restore](docs/backup.md) · [MCP](docs/mcp.md) · [Local CLI](AGENTS.md)

## Languages

Dayferry supports **English** and **Polski**. It follows your browser language
until you choose a language on the sign-in screen or in **Account → Preferences**.
Each browser remembers its own choice, including offline. You can enter repeating
tasks in either language. See [how to add a translation](docs/localization.md).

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

Choose a Dayferry or legacy My2do JSON export (up to 16 MiB), then **Preview import**.
Check the counts before choosing **Confirm import**. Import keeps existing IDs and
recurring occurrences, including local deletions. The counts include deleted records.
Missing day labels are added by ID even if preferences are skipped. Existing labels stay unchanged.
Preferences are only replaced when you check the box. If another device changes
which rows would be added, preview again. Import has no single-step undo.

## Layout

| Path | What it is |
| --- | --- |
| `packages/domain` | Rules and types shared by server and client: dates, positions, rollover, recurrence and search |
| `apps/api` | Fastify server: SQLite database, migrations, Google sign-in, the API, and the built web app |
| `apps/web` | React client, built with Vite |
| `e2e` | Playwright tests, run in a desktop and a phone profile |

## Commands

```sh
nvm use                   # Node 22, matching CI and Docker
npm ci
npm run --silent agent -- help  # JSON command catalog
npm run dev               # API on :3000 and the web app on :5173, reloading on change
npm run lint
npm run typecheck
npm run test              # domain, web, and API tests
npx playwright install chromium
npm run build && npm run test:e2e
npm run bench:search      # median of 11 searches against 5,000 in-memory tasks
```

## Project

See the [design notes](PLAN.md), [contribution guide](CONTRIBUTING.md) and
[security policy](SECURITY.md). Dayferry is available under the [MIT license](LICENSE).
