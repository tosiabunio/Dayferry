# Dayferry architecture

Dayferry serves one owner across multiple devices. SQLite holds the shared board.
Each browser keeps a local snapshot and a queue of edits so the owner can keep
working while disconnected.

## Where the code lives

| Component | Responsibility |
| --- | --- |
| [Web app](../apps/web/src) | React renders the board. The board store applies edits immediately, saves pending work and reconciles server responses. Vite builds the client and service worker. |
| [API](../apps/api/src/app.ts) | Fastify serves the built app, authenticates requests and registers [HTTP routes](../apps/api/src/routes). The API owns database writes and publishes change events. |
| [Shared domain](../packages/domain/src) | TypeScript functions calculate calendar dates, recurrence, rollover and ordering. The browser and API share these rules and [API types](../packages/domain/src/api.ts). |
| [MCP adapter](../scripts/mcp.ts) | A local process translates tool calls over stdio into authenticated HTTP requests. The adapter and API share a [tool catalog](../apps/api/src/agentTools.ts). |

Run **one app replica per database**. The [SQLite connection](../apps/api/src/db.ts)
uses WAL mode and foreign keys. The [event hub](../apps/api/src/events.ts)
keeps subscribers in process, so a second replica would miss notifications from
the first. See [self-hosting](deployment.md) for storage and HTTPS configuration.

## How an edit reaches another device

1. The [board store](../apps/web/src/store.ts) updates the visible task and
   queues the operation in the tab's [outbox](../apps/web/src/outbox.ts).
   The browser writes the queue and corresponding snapshot together in
   [IndexedDB](../apps/web/src/device.ts). If storage is full, it tries to keep
   the queue alone and warns the owner.
2. The tab sends changes in order. If a response is lost, it retries with the
   original IDs and edit time. An expired session pauses sending until sign-in.
   A definitive rejection removes the refused change and triggers a refresh.
3. The [task handler](../apps/api/src/todos.ts) compares the device's edit time
   with `edited_at`. An older edit cannot overwrite a newer one. The server
   [caps future timestamps](../apps/api/src/input.ts) at its own clock.
   Automatic changes such as rollover update `updated_at` separately.
4. The API returns the saved state and sends a change event on `/api/events`.
   The event identifies affected days, lists, rules or settings. Other tabs
   [reload affected data](../apps/web/src/live.ts) and catch up after reconnecting.
   Pending local edits take precedence over stale responses.

The [service worker](../apps/web/service-worker.js) caches application files
and bypasses API requests. The [board snapshot](../apps/web/src/boardCache.ts)
keeps undated lists and loaded days within 60 days of today in either direction.
An uncached day can therefore be unavailable offline even when the app opens.

Web Locks coordinate ownership of saved queues across tabs where supported.
A new tab can take over pending edits from a closed tab for the same owner.
Undo keeps up to ten changes in the current tab and queues inverse operations.
Reloading clears undo history while persisted edits survive.

## Data model

The [numbered SQL migrations](../apps/api/migrations) define the schema.
The [migration runner](../apps/api/src/migrate.ts) applies each outstanding
migration in its own transaction at startup.

| Record | Rule to preserve |
| --- | --- |
| `todos` | Each task belongs to exactly one calendar day or one undated list. Moving it changes its location while preserving its ID. |
| `tabs`, `lists` | Each list belongs to one tab. A tab groups lists on desktop and mobile. |
| `recurring_rules` | A rule describes the schedule. Each generated task carries both a rule ID and its original occurrence date. |
| `settings` | One row holds board preferences, time zone, day labels and progress markers for rollover and generation. [Interface language](localization.md) is a per-browser choice. |

[Fractional position keys](../packages/domain/src/positions.ts) let a move
update one task without renumbering its neighbors. Compare keys bytewise, then
break ties by creation time and ID so every device shows the same order.

## What happens when a day opens

The browser requests [`GET /api/days`](../apps/api/src/routes/todos.ts).
The server computes today in the board's time zone. Calendar days use
`YYYY-MM-DD` strings, independent of the device's local clock.

1. [Rollover](../apps/api/src/rollover.ts) moves earlier unfinished tasks to the
   top of today, oldest day first. Completed tasks, headings and dividers stay
   put. The transaction records `last_rollover` so two devices opening the
   board together cannot roll the same day twice.
2. [Generation](../apps/api/src/rules.ts) creates occurrences through the
   requested end date, up to 731 days ahead. It starts no earlier than today
   and tracks progress in `generated_until`. The unique pair
   `(rule_id, occurrence)` prevents duplicate tasks.

For example, move Monday's recurring task to Tuesday. Its visible `day` becomes
Tuesday and its `occurrence` stays Monday. Reopening Monday cannot recreate it.
Tuesday's own occurrence remains independent.

[Schedule calculations](../packages/domain/src/recurrence.ts) preserve the
original day across short months. A monthly task on January 31 falls on the last
day of February and then March 31. Editing a series preserves moved, completed
and individually edited tasks. Splitting a series transfers future exceptions
and deletion markers to the new rule.

[Trash](../apps/api/src/todos.ts) shows tasks deleted in the last 30 days
when their original list and tab still exist, or when they belonged to a day.
Startup and hourly cleanup remove eligible expired records. Deleted occurrences
that still reference a rule retain their rows to prevent regeneration.

## Access and recovery

Browser sessions use [Google sign-in](../apps/api/src/auth.ts) restricted to
the configured email address in production. [Agent requests](../apps/api/src/routes/agents.ts)
use scoped, expiring tokens. The MCP calendar reads existing rows without
triggering rollover or generation. See [MCP setup](mcp.md) and the
[local development CLI](../AGENTS.md) for the two access paths.

[JSON import](../apps/api/src/import.ts) previews missing records, validates
references and rechecks the confirmed selection inside a transaction. Existing
IDs and recurring occurrences are preserved. [JSON exports](../apps/api/src/export.ts)
omit sessions, agent tokens and activity. Use a [SQLite backup](backup.md) for
full recovery.

Migration `0009_images` stores WebP images and their thumbnails in
`task_images`. A view exposes only attachment IDs on board reads. Hard deletion
cascades to the images. JSON exports embed the image bytes in base64 and import
regenerates thumbnails and IDs for new tasks. The existing SQLite backup includes
both sizes. [Checklist parsing](../packages/domain/src/checklist.ts) is shared
between the browser and the API. Checks change the Markdown source and follow
the usual conflict rules for notes.

The [CSV endpoint](../apps/api/src/routes/export.ts) reads the same snapshot as
JSON. It includes saved, non-deleted tasks and computes positions within each
day or list. It does not generate future occurrences. The [CSV writer](../apps/api/src/csv.ts)
quotes embedded newlines and prefixes potential spreadsheet formulas with an
apostrophe.

## Testing changes

- Test date boundaries and ordering with [domain tests](../packages/domain/test).
- Test migrations, transactions and authenticated routes with [API tests](../apps/api/test).
- Test local persistence with [web tests](../apps/web/test). Exercise [offline replay](../e2e/offline.spec.ts),
  [multi-device updates](../e2e/live.spec.ts) and [synchronization](../e2e/sync.spec.ts)
  in Playwright.

See [Contributing](../CONTRIBUTING.md) for commands and pull request guidance.

## Routines and sharing in 1.3

Migration `0010_routines_and_shares` adds an opt-in reset flag to recurring
rules. Generation and checks for individually edited occurrences use the same
derived template. Note edits from the board carry the prior Markdown as
`expectedNotes`. A stale write returns 409 and triggers a refresh.

[Sharing](../apps/api/src/shares.ts) uses one random link per list. The server
stores its SHA-256 digest, message and optional expiry. The public endpoint
projects just the list name, message, task titles and completion states.
The standalone viewer bypasses the private board and offline snapshot.
JSON exports omit shares. SQLite backups include them, so a restore may
reactivate previously revoked links.

## Integrations in 1.4

Migration `0011_integrations` adds regional calendar choices to settings.
The separate `integrations` row contains mail and calendar preferences, a mailbox
nonce and a feed token hash. A server secret derives the reply address from the
nonce. This keeps address rotation independent from calendar revocation.
These routes are outside the MCP catalog.

The [agenda worker](../apps/api/src/mail.ts) claims the local date in
`agenda_runs` before SMTP. The incoming webhook writes a message ID hash in
`incoming_mail` and creates tasks in one transaction, then publishes a board
change. The [feed](../apps/api/src/feed.ts) projects missing occurrences from
the rules without writing future tasks. Existing occurrences, even deleted or
moved ones, take precedence. See [Integrations](integrations.md) for the
gateway contract, limits and recovery behavior.
