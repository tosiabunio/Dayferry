# Dayferry: build plan

A personal to-do app built around a weekly timeline: one column per day, unfinished
items roll forward, undated lists sit underneath. Inspired by the mechanics of
TeuxDeux, with its own name, look and code.

This document records the original design and implementation phases. For current setup instructions see [the README](README.md).

## 1. Scope

### In

- Day columns (1/3/5/7 visible), navigation by day and by screen, jump to date, back to today.
- To-dos: add, edit inline, complete, delete, undo delete, reorder, move between days and lists by drag and drop.
- Automatic rollover of unfinished to-dos to the top of today.
- Undated lists in a lower pane, grouped into tabs; pane is collapsible.
- Recurring to-dos: every N days/weeks/months/years from a start date.
- Inline markdown in to-do text: bold, italic, links, subheader row, divider row.
- Notes on a to-do (details panel).
- Search across all to-dos.
- Preferences: light/dark, text size, spacing, show/hide completed, ruled lines, start on today or yesterday, accent colour.
- Keyboard shortcuts for navigation, search and undo.
- Phone layout with touch drag and drop; installable to the home screen.
- Changes made on one device appear on the other without a reload.
- English and Polish interface with per-device language selection.

### Out (deliberately)

- More than one user, sharing, collaboration, billing.
- Priorities, tags, subtasks, projects, due times, push notifications.
- Email digests, focus mode, attachments and images in notes.
- Working offline. The app needs a connection in v1; see phase 7.

### Own identity

- Working name "Dayferry". No TeuxDeux name, logo, copy or screenshots.
- Fonts under an open licence (for example Barlow Condensed for headings and Inter
  for body text), bundled with the app. The original's fonts are commercial and are not used.
- Own colour palette and icon set (Lucide or similar).

## 2. Decisions

| Topic | Choice | Reason |
|---|---|---|
| Architecture | Server holds the data; the browser is a client with optimistic updates | PC and phone see the same data from day one |
| Repository layout | npm workspaces: `packages/domain`, `apps/api`, `apps/web` | Pure rules live in `domain` and are shared |
| API | Node 22, Fastify, zod for input validation, REST under `/api` | TypeScript throughout |
| Database | SQLite (one file on a persistent volume, WAL mode) through `better-sqlite3`; plain SQL migrations run at start | One user and a few thousand rows need no database server; see section 2.1 |
| Web | Vite, React 19, TypeScript, React Router | TypeScript throughout |
| Drag and drop | Its own small controller on pointer events (changed from dnd-kit in phase 2) | Drops go to days, lists and the phone's other screen, the board moves under a held to-do, and a touch hold must leave swipes and scrolls alone; reading targets from the page each frame was simpler than bending a library to that |
| Ordering | `fractional-indexing` | Stable positions across moves |
| Markdown | A small parser of our own: inline marks in to-dos, a few blocks in notes | No raw HTML, only http, https and mailto links; far smaller than `react-markdown` for the little needed |
| Sign-in | Google sign-in, one allowed address (set as `ALLOWED_EMAIL` in the server environment, not in the repository) | OpenID Connect |
| Live updates | Server-sent events | Light, one-way, enough for one user on two devices |
| Styling | Plain CSS with custom properties | Preferences map directly onto variables |
| Dates | Calendar dates as `YYYY-MM-DD` strings everywhere; "today" computed on the server in the timezone stored in settings | PC and phone always agree on what today is |
| Tests | Vitest (domain, and API against a temporary SQLite file), Playwright end to end | No database container needed in CI |
| Repository | GitHub | |
| Hosting | Self-hosted Docker container | Reverse proxy with HTTPS |
| Delivery | Docker image to GHCR from GitHub Actions, deployed by Dokploy behind Traefik with HTTPS | Optional publication and rollout |
| Backups | SQLite online backup to a file every 12 hours, then encrypted to Cloudflare R2 | Add a job to the existing Duplicati setup |

### 2.1 Why SQLite and not Postgres

- **Load:** one user, two devices, a few thousand small rows. SQLite handles far more.
- **Operations:** no second container, no database password, less memory on the VPS; the whole database is one file.
- **Concurrency:** `better-sqlite3` runs each transaction synchronously in one process, so rollover and recurrence generation cannot interleave. No row locks needed.
- **Tests:** each test gets a fresh database file in milliseconds.
- **Cost of the choice:** SQLite has looser types (dates and timestamps are text, booleans are 0/1).
- **When to reconsider:** several users, or more than one application container writing at once. The SQL stays plain, so moving to Postgres later is a migration script, not a redesign.

## 3. Data model

One owner per instance, so no table carries a user column. Every table has `id`
(UUID), `created_at`, `updated_at`; tables with user content also have `deleted_at`
for soft delete and undo.

SQLite conventions: ids are UUID text; timestamps are ISO 8601 UTC text; calendar
dates are `YYYY-MM-DD` text (they sort and compare correctly as strings); booleans
are 0 or 1. Tables are `strict`, foreign keys are switched on at connection.

```sql
create table tabs (
  id text primary key, name text not null, position text not null,
  created_at text not null, updated_at text not null, deleted_at text
) strict;

create table lists (
  id text primary key, tab_id text not null references tabs,
  name text not null, position text not null,
  created_at text not null, updated_at text not null, deleted_at text
) strict;

create table recurring_rules (
  id text primary key, text text not null,
  unit text not null check (unit in ('day','week','month','year')),
  every integer not null check (every >= 1),
  start_date text not null,       -- first occurrence; fixes weekday / day of month
  end_date text,
  created_at text not null, updated_at text not null, deleted_at text
) strict;

create table todos (
  id text primary key,
  text text not null,             -- inline markdown source
  notes text not null default '',
  done integer not null default 0 check (done in (0, 1)),
  done_at text,
  day text,                       -- set for day items
  list_id text references lists,  -- set for list items
  position text not null,         -- fractional index within its day or list
  rule_id text references recurring_rules,
  occurrence text,                -- the rule date this instance stands for
  created_at text not null, updated_at text not null, deleted_at text,
  edited_at text,                 -- the owner's last change, by their device's clock (phase 7)
  check ((day is null) <> (list_id is null)),
  unique (rule_id, occurrence)
) strict;
create index todos_day on todos (day) where deleted_at is null;
create index todos_list on todos (list_id) where deleted_at is null;

create table settings (           -- single row
  id integer primary key check (id = 1),
  timezone text not null default 'Europe/Warsaw',
  theme text not null default 'dark',
  columns integer not null default 5,
  text_size text not null default 'm',
  spacing text not null default 'm',
  show_completed integer not null default 1,
  ruled_lines integer not null default 1,
  start_on text not null default 'today',
  accent text not null default '',
  lists_collapsed integer not null default 0,
  lists_height integer not null default 260,  -- pixels; added in phase 3
  last_rollover text,
  generated_until text            -- recurrence instances exist up to this date
) strict;
```

Plus `users` and `sessions` tables, for sign-in.

## 4. Core rules

Pure functions in `packages/domain` with unit tests, written before the API or UI
depends on them. "Today" is always a parameter.

### Rollover

- Runs on the server, inside the request that loads days, whenever `last_rollover < today`.
- In one transaction: every to-do with `day < today`, `done = false` and no `deleted_at` gets `day = today`.
- Rolled items go to the **top** of today, in their previous order (older days first).
- Completed items stay on the day they were on.
- Idempotent, and safe when PC and phone load at the same moment: the transaction is synchronous and SQLite allows one writer.

### Recurrence

- Instances are real `todos` rows, created by the server for dates up to the end of the requested range, never for a date before today and never more than two years ahead.
- `(rule_id, occurrence)` is unique, so generation can run repeatedly without duplicates.
- Deleting an instance leaves a soft-deleted row, which stops it being regenerated.
- Editing an instance changes only that instance. Editing a rule replaces the instances from today on that are still as it made them: not done, not deleted, text and notes unchanged, on their own date. Moved, edited, or done instances stay as they are.
- Deleting a rule removes those same untouched instances; the others stay as ordinary to-dos without the marker.
- Monthly rules on the 29th to 31st clamp to the last day of shorter months. Yearly rules on 29 February fall on 28 February in other years.
- An unfinished instance rolls over like any other to-do. The next instance still appears on its own date.

### Ordering

- `position` is a fractional index string; a move rewrites one row.
- New to-dos go to the bottom of their day or list.

### Delete and undo

- Delete sets `deleted_at`; undo clears it. The client keeps a short stack of recent deletions.
- Soft-deleted rows older than 30 days are purged by the server once a day.

## 5. API sketch

All routes need a signed-in session except sign-in and health.

| Route | Purpose |
|---|---|
| `GET /api/health` | Container health check |
| `GET /api/session`, `/api/auth/*` | Sign-in with Google, sign-out |
| `GET /api/days?from=&to=` | To-dos for a date range; runs rollover and recurrence generation first; returns `today` |
| `GET /api/lists` | Tabs, lists and their to-dos |
| `POST /api/todos`, `PATCH /api/todos/:id`, `DELETE /api/todos/:id` | Create, edit (text, notes, done), soft delete |
| `POST /api/todos/:id/move` | New day or list, and the to-do it goes after, or null for the top |
| `POST /api/todos/:id/restore` | Undo delete |
| `POST/PATCH/DELETE /api/tabs`, `/api/lists` | Add, rename and delete tabs and lists; deleting one takes what is in it |
| `POST /api/tabs/:id/move`, `POST /api/lists/:id/move` | Reorder: the tab or list it goes after, and for a list its tab |
| `GET /api/rules`, `POST /api/rules`, `PATCH/DELETE /api/rules/:id` | Recurring rules; a change also updates the rule's untouched instances |
| `GET /api/search?q=` | Search text and notes |
| `GET/PATCH /api/settings` | Preferences |
| `GET /api/events` | Server-sent events: "something changed" with the affected days or lists |
| `GET /api/export` | Whole database as JSON |

Changes to a to-do carry `x-my2do-changed-at`, when the change was made on the device; one that
arrives after a later change to the same to-do is dropped (phase 7). Creating a to-do, tab, list
or repeating to-do again with an id already used returns the row as it is, so a request sent
twice does no harm.

## 6. Phases

Each phase targets desktop and mobile browsers.

### Phase 0: skeleton, deployed

Status: code done and tested locally; server setup in [docs/deployment.md](docs/deployment.md)
is pending.

- `git init`, GitHub repository, workspaces layout, ESLint, Prettier, TypeScript, Vitest, Playwright.
- SQLite connection (WAL mode, foreign keys on), migration runner, first migration with the schema above. Locally the database is a file in a git-ignored `data/` folder.
- Fastify app serving the built web app and `/api/health`.
- Google sign-in limited to one address (`ALLOWED_EMAIL`); every other route returns 401.
- Configure a Google OAuth client for the [deployment origin](docs/deployment.md).
- Session cookie with the `__Host-` prefix, so it is bound to this subdomain.
- Dockerfile, GitHub Actions (checks, image to GHCR, deploy), Dokploy application with a persistent volume for the database file (`/data`), DNS record for the subdomain, HTTPS.
- Security headers (content security policy, no framing, HSTS).

Done when: the real address shows a sign-in page, you can sign in on PC and phone,
anyone else is refused, and rollout requires explicit configuration.

### Phase 1: day columns

Status: code done and tested locally (unit, API, and end-to-end on desktop and phone); waiting
on the Phase 0 server setup to be tried at the real address.

- `GET /api/days`, to-do create/edit/delete; optimistic updates in the client, and a reload
  from the server after any failed change.
- Grid of day columns with date line and day name; one column with swipe on a phone.
- Add in the empty row at the foot of a column; Enter saves and keeps focus for the next one.
- The circle marks done; a tap or click on the text edits it in place; Enter or leaving saves,
  Escape cancels, saving empty text deletes. (Changed from "tap toggles done, double-click or
  long-press edits": long-press is kept free for dragging in Phase 2, and a tap on the text is
  the more common wish on a phone.)
- Delete from the row (on hover on a PC, in edit mode on a phone), with an Undo toast.
- Navigation: by day, by screen, back to today, column count 1/3/5/7.
- Past days dimmed; today marked. "Today" comes from the server in the owner's time zone.

Arrived early: undo of a delete (from Phase 5), the settings API with the column count and the
light/dark theme toggle (from Phase 6). Deferred: opening a to-do's details goes to Phase 5
with the details panel itself.

Done when: you can run a day's to-dos in it from either device.

### Phase 2: rollover, drag and drop, live updates

Status: code done and tested locally (unit, API, and end-to-end on desktop and phone, with
real touch input for the phone drags).

- Rollover in `domain` with tests (several missed days, order preserved, idempotence, two concurrent requests).
- Drag to reorder within a column and between columns, mouse and touch, with a drop indicator.
  A mouse drags after a few pixels; a finger holds for 0.4 s first, so a scroll or a swipe that
  starts on a to-do stays one. Escape puts a dragged to-do back.
- Dragging to a screen edge moves to the next days.
- `GET /api/events`; the client refetches the affected days when the other device changes something.
- The client asks again for `today` when the tab regains focus, so an app left open overnight rolls over.
  It also looks at the clock once a minute while open, and catches up after being offline.

Arrived early: Alt and the arrow keys move a focused to-do up, down, or to the next or previous
day (the keyboard way to do what dragging does), and the server purges to-dos deleted more than
30 days ago (section 4), except deleted recurring instances, which must stay.

Done when: yesterday's unfinished item is at the top of today on both devices,
and a drag on the phone shows on the PC within a second or two.

### Phase 3: undated lists

Status: code done and tested locally (unit, API, and end-to-end on desktop and phone, with
real touch input for the drag across the phone's screens).

- Lower pane with named lists; add, rename, reorder, delete (confirmation if the list has items).
- Tabs above the lists; add, rename, reorder, delete.
- Drag items between day columns and lists in both directions.
- Collapse and resize the pane; state saved in settings.
- On a phone the lists are a second screen reached from a bottom bar.

Details settled on the way: a to-do carried over the bottom bar's other button and held there
for half a second goes to that screen, which is how it crosses between days and lists on a
phone. Deleting a tab that has lists asks first too. The first list made, with no tab yet,
makes a tab called "Lists". Alt with the left and right arrows moves a to-do to the next list
in its tab, as it moves one between days. The tab last chosen is remembered on each device.

Done when: an item can travel from a list to a day and back on both devices.

### Phase 4: recurring to-dos

Status: code done and tested locally (unit, API, and end-to-end on desktop and phone).

- Recurrence generator in `domain` with tests for the edge cases in section 4.
- Drawer listing rules grouped by unit, each with a plain-language summary ("every month on the 20th").
- Create and edit dialog: text, every N units, start date, optional end date.
- Recurring instances carry a small marker in the column.

Details settled on the way: the drawer opens from a button in the top bar and is a panel at
the side (the whole screen on a phone). Deleting a rule asks first. The marker shows what the
rule does on hover. Rules are edited from the drawer only, not from an instance.

Done when: a monthly rule on the 31st gives correct dates across a full year, and
a deleted instance does not come back.

### Phase 5: text, notes, search, shortcuts

Status: code done and tested locally (unit, API, and end-to-end on desktop and phone).

- Inline markdown in to-do text; links open in a new tab.
- A to-do starting with `# ` renders as a subheader row; `---` as a divider. Neither has a checkbox, and neither rolls over.
- Details panel (from the right on PC, full screen on a phone): title, done toggle, notes as markdown with preview, last-saved time.
- Search over text and notes, results grouped by date or list; choosing one jumps to it.
- Undo delete, with a short toast (done in Phase 1).
- Shortcuts: previous/next day, jump by screen, today, search, undo delete, help sheet.

Details settled on the way: notes take headings, lists, task lists, quotes, code and rules;
text marks are bold, italic, struck, code, links and bare web addresses. Search ignores case
and accents, matches anywhere in a word, and shows the first 100 results, newest day first,
then lists in tab order. Undo goes back through the last 10 deletes (Ctrl/⌘ Z). Shortcuts:
←/→ a day, Shift ←/→ a screen, T today, N a new to-do today, / or Ctrl/⌘ K search, L the
lists, R repeating to-dos, ? the help sheet, Shift Enter a to-do's details. On a phone the
theme toggle moved into the account menu, making room for search in the top bar.

Done when: every shortcut works without the mouse and search finds an item from
three months ago.

### Phase 6: preferences, install, safety

- Preferences drawer for everything in `settings`; accent colour. (Light and dark themes, with a
  toggle in the top bar, came in Phase 1.)
- Web app manifest and icons so it installs to the phone's home screen and the Windows taskbar.
- `GET /api/export`, and a documented restore from a backup.
- Backup job: a script takes a consistent copy with SQLite's online backup (`VACUUM INTO` or the backup API), never a plain copy of the live file; Duplicati uploads it to Cloudflare R2. One test restore.
- Accessibility pass: focus order, visible focus, labels on icon buttons, contrast in both themes.
- Rate limit on sign-in and API routes.

Status: code done and tested locally (unit, API, and end-to-end on desktop and phone). On the
server, the backup script and its Duplicati job still have to be set up, and the test restore
tried ([docs/backup.md](docs/backup.md)).

Details settled on the way:

- **Preferences** (account menu): theme, accent, text size, spacing, ruled lines; days shown
  (PC), first day (today or yesterday), showing done to-dos; timezone; downloading a copy.
  Starting on yesterday applies only with three days or more, and Today then goes back to it.
  Hidden done to-dos are also skipped by the keyboard moves. The look is remembered in the
  browser as well, so a visit starts in it before the settings arrive.
- **Accent**: seven offered colours or any other. Each is lightened (dark theme) or darkened
  (light theme) only as far as text in it needs to reach 4.5:1, and the text on it is white or
  near-black, whichever reads better.
- **Contrast**: the default light accent darkened to `#b0582d`; muted text raised in both themes
  (`#a39f98` dark, `#6e6a63` light) and faint to about 3:1. An axe check in the end-to-end tests
  goes through every screen in both themes on both devices, against WCAG 2.1 AA.
- **Accessibility fixes**: a to-do's text is no longer a button holding links; a button without
  content lies under the text instead. Task boxes in notes have labels. The choices
  (days shown, Write/Preview, the preferences) are radio groups moved with the arrow keys.
- **Install**: a manifest with icons (any and maskable), an Apple touch icon, made by
  `scripts/make-icons.mjs` from the favicon's mark.
- **Export**: `GET /api/export` gives everything as one JSON file, deleted rows included and
  sign-in data left out. It is for keeping and reading; the database backup is what restores.
- **Backups**: `runBackup.ts` makes a copy with SQLite's backup API inside the container, checks
  it with `integrity_check`, and only then replaces the last one. `scripts/backup-dayferry.sh`
  runs it before each Duplicati run and leaves the copy where Duplicati uploads it from. CI
  starts the built image, backs it up with that script and checks the copy.
- **Rate limit**: already in place since Phase 0. Signed-out clients are limited per minute,
  and sign-in counts as costly. The one signed-in user is not limited.

Done when: it has replaced the current tool for a week on both devices without
touching the code, and a restore from backup has been tried once.

### Phase 7: offline use (optional)

Only if a missing connection turns out to be a real nuisance on the phone.

- Service worker caching the app shell and the last loaded days for reading.
- A queue of changes made offline, replayed on reconnect; last write wins per to-do by `updated_at`.

Status: code done and tested locally (unit, API, and end-to-end on desktop and phone, offline
included).

Details settled on the way:

- **The app's files**: a service worker (`apps/web/service-worker.js`, written into the build
  with its file list) keeps the page, scripts, styles, icons and the Latin fonts. The page comes
  from the server first, so a new version shows at once, and from the device when the server is
  out of reach or takes over 4 seconds. Requests to the API never go through it. The server
  answers a missing file under `/assets/` with 404 rather than the page, which would be kept as
  a script.
- **The board's data** is kept by the app, not the service worker: the board as last seen
  (lists, and loaded days up to 60 either side of today) in IndexedDB, saved after every change
  of the owner's at once and otherwise half a second after the last. It opens offline with the
  user remembered from the last sign-in, and online it shows at once while the server answers.
  Signing out clears it.
- **The outbox**: every change goes through it, in order, kept in IndexedDB until the server has
  it. No connection, or a proxy answering for a restarting server (502, 503, 504), keeps it and
  tries again after 2, 5, 10, 30 and then every 60 seconds, and at once when the browser comes
  back online. A change the server refuses is dropped, as before. A board opened later sends
  what a closed one left; one still open in another tab keeps its own (browser locks).
- **Last change wins**: by a new `edited_at` column rather than `updated_at`, since the server's
  own changes (rolling over, renumbering, a repeating to-do's new text) must not make an
  owner's change look out of date. Each change says when it was made by the device's clock; a
  time ahead of the server's counts as now. A late delete leaves the to-do and answers with it.
- **Offline on screen**: a bar says the board is offline and how many changes wait, with Try
  now. A day the device does not have says so. Search looks among what the device has. Offline
  across midnight the board moves to the new day; to-dos roll over once the server is back.

### Phase 8: reliable synchronization

- Sign-out checks this user's pending changes across tabs. Sync them before signing out.
  An unsuccessful sign-out leaves editing and synchronization active. A successful one
  removes the local snapshot and closes the board in other tabs.
- Taking over an offline queue commits the replacement and removal of the old keys in one
  IndexedDB transaction. An error leaves the previous queue intact and warns the owner.
- Requests with an uncertain result (including HTTP 500 and interrupted responses) stay
  queued with the original id and timestamp. The existing retry schedule applies.
- Remote changes invalidate cached dates outside the current view and obsolete requests
  still in flight. Reconnecting also reloads preferences. Choosing a hidden completed search
  result opens its details without changing the saved filter.
- Undo uses the device timestamp. An older restore after a newer deletion returns 409 and
  the client removes the optimistic copy. A successful restore advances the edit timestamp.
- An ordinary task first received after midnight for a past day rolls to today if it was
  also created before today in the owner's timezone. Migration `0004_rollover_origin` stores
  its original day so a queued completion before midnight can put it back. A task explicitly
  backdated today after rollover stays where it was placed. Normal daily rollover is unchanged.

### Phase 9: calendar, trash and undo

- Click a day header or press G to choose a date. The calendar starts on Monday and
  supports month navigation, a date field and a shortcut to today.
- In the details of a task on a day or list, choose **Move to date**. The task goes
  to the top of the selected day, which opens immediately. Moving one occurrence
  leaves the repeating rule alone.
- **Account → Trash** lists deleted tasks from the past 30 days, newest first, from
  days and lists that still exist. `GET /api/trash` requires a session. The existing
  restore endpoint restores the original task. Older recurring deletions stay in
  SQLite to prevent regeneration. Offline, the drawer can recover recent deletions
  from the current tab's undo history.
- **Account → Undo last change** or Ctrl/⌘ Z reverses up to ten local changes in the
  current tab, covering text, notes, completion, moves, reordering and deletion.
  Text fields retain their native undo. Inverse operations use the same persistent
  queue as edits. Reloading clears history but keeps pending writes.

### Phase 10: maintenance and performance

- Separate pending writes and cross-tab ownership from board state. Keep the existing
  IndexedDB format. A rejected Web Locks request must leave the saved board readable.
  Ignore a late snapshot after the board closes.
- Group tasks by day or list once per immutable board revision. Keep snapshot and merge
  logic together. Isolate drag, swipe and focus handling from the board component.
- Prepare each search query once across titles and notes, preserving UTF-16 highlight
  offsets. Stop reading results at the first match past the limit. Hide previous results
  while a new query is pending.
- Use Node 22 locally and in CI. Exercise offline recovery, queue ordering, result limits
  and keyboard selection on desktop and phone.

### Phase 11: import, sync status and local agent control

- Preview missing to-dos, lists, tabs and rules from a Dayferry JSON backup. Preserve
  local records, validate references and recurring occurrences, and require explicit
  confirmation of the same selection. Preferences are optional. Apply all inserts
  in one SQLite transaction, then notify other devices.
- Show the pending count and last acknowledged save. Manual sync drains the queue
  and reloads the board. The browser checks other local queues before import.
- Provide a JSON command catalog and CLI for agents using the existing authenticated
  development API on loopback. Keep development sign-in disabled in production.

### Phase 12: AI agents through MCP

- A client starts the stdio MCP server with a scoped token and a local or HTTPS
  Dayferry origin. The server exposes five read tools and fourteen additional write
  tools for tasks, lists, tabs and recurring schedules.
- **Account → AI agents** issues expiring tokens, defaults to read access, shows
  each secret once and supports revocation. The API checks every operation against
  the same list of routes used to publish the tools. Calendar reads do not trigger
  rollover or recurrence generation.
- Migration `0005_agent_access` stores token hashes and an activity log. The owner
  can inspect the most recent 100 operations. Exports omit access data and the
  importer accepts phase 11 backups.

- Offline regression found during phase 12 testing. Write the pending queue and
  the corresponding board snapshot in one IndexedDB transaction. Report local
  persistence after the latest transaction completes. On quota failure, try to
  retain the queue alone and warn the user.

### Phase 13 — Repeating tasks

- Parse English and Polish schedule suffixes in day columns and MCP previews.
  Show the next five dates. Support multiple weekdays, weekdays and weekends.
- Convert a task by ID, share notes, and edit one occurrence, the series from an
  occurrence onward, or the entire series. Preserve exceptions and deletion
  markers when splitting. Keep the original day across shorter months.
- Migration `0006_repeating_tasks` adds schedule fields and split provenance.
  Accept backups from phases 11 and 12. Replay offline requests using stable IDs.

### Phase 14 — Calendar and task display

- Mark weekends and Polish public holidays in day columns and the month picker.
  Manage birthdays, anniversaries and one-off or yearly custom labels by date.
- Store label changes by ID and replay them through the offline settings queue.
  Migration `0007_calendar` adds preferences and day labels. Import merges
  missing labels independently of preference replacement and accepts phases 11–13.
- Offer opt-in mobile task swipes for tomorrow and Trash, preserving long-press
  dragging and blank-space day navigation. Keep both actions undoable.
- Style tasks beginning with a hyphen and a space as plain text, circles, squares
  or indented text while retaining the stored Markdown.

## 7. Testing

- **Domain (unit):** rollover, recurrence generation, positions, date helpers (month ends, leap years, daylight-saving changes).
- **API (integration, fresh SQLite file per test):** every route, the 401 on every route without a session, rollover and generation under concurrent requests, the unique constraint on recurrence.
- **End to end (Playwright):** add/complete/delete/undo; drag between columns; drag between a day and a list; recurring rule then navigate forward; a second browser context sees the first one's change; a phone-sized viewport with touch.
- **Clock control:** the server takes "now" from one injectable function, so tests set the date.

## 8. Risks

| Risk | Mitigation |
|---|---|
| A personal to-do list exposed on the internet | Google sign-in with one allowed address, secure cookies, HTTPS only, security headers, rate limiting, dependencies kept current by CI |
| Data loss on the server | Backups to R2 every 12 hours, tested restore, JSON export |
| Database file lost on redeploy or corrupted by a bad copy | File lives on a named persistent volume, not in the container; backups use SQLite's online backup; phase 0 checks that data survives a redeploy |
| Date bugs around midnight and daylight-saving changes | Date-only values, server-side "today" in a stored timezone, injected clock, tests first |
| PC and phone both trigger rollover or generation | Synchronous transactions with a single writer; unique constraint on `(rule_id, occurrence)` |
| Optimistic updates drift from the server | Every mutation returns the stored row; refetch on error and on live events |
| Drag and drop on touch is fiddly | Hold to pick up, end-to-end tests with real touch input; try on a real phone at each phase |
| Scope creep toward a full task manager | The "Out" list in section 1 is the rule; add features only after a week of real use shows the need |
