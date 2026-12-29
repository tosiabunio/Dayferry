# Dayferry integrations

Open **Account → Integrations**. Only a signed-in owner can configure these
features. Set server variables in `deploy/.env` for the supplied Compose stack,
in the root `.env` for local development or in the container environment on
your own host. Restart the app after changing server settings. All external
services are optional. No mail is sent and no feed is published on upgrade.

## Quick capture

Press **Q** on the board, choose **Account → Quick capture**, or bookmark
`/capture`. Choose a date or a list on any tab. Titles stay literal, even if
they end in a repeating schedule. Check the notes and select **Add task**.
Close or press Escape to discard. The usual offline queue handles submission
when a previously opened board is offline.

Browsers that support installed PWA share targets can send text, titles and
links to Dayferry. Install the built app and open it once online. The service
worker forwards the POST to the capture form locally. The app keeps the input
in tab storage during sign-in. Sharing never saves a task without confirmation.
For a custom shortcut use `/capture#title=Read&url=https%3A%2F%2Fexample.org`
with URL-encoded fields. Avoid putting private content in query strings.

## Daily agenda

Configure `PUBLIC_URL` and `ALLOWED_EMAIL` as in [Self-hosting](deployment.md).
Set `SMTP_HOST`, `SMTP_PORT` (default 587) and `SMTP_FROM` (one plain address).
If the relay needs authentication, supply both `SMTP_USER` and `SMTP_PASSWORD`.
Port 465 uses implicit TLS. Other ports require STARTTLS in production.

Choose the email language, delivery time, weekdays and filters. Recurring
tasks must also match the open or completed filter. Notes are off by default.
Attachments and undated lists are excluded. **Send test email** sends the
form's current selection to the owner, even on an empty day, at most once
per minute. Save separately to enable scheduled mail.

The app checks the board time zone on startup and every 30 seconds. A late
start catches up for the current day only. A missing spring hour runs at the
next available time. A repeated hour does not create a second scheduled run.
Before composing, the server runs normal rollover and recurrence generation.
Only changes already synced to the server appear. Empty days count as processed
even when skipped. A failed send is retried after five and then ten minutes
on the same local day. SMTP cannot guarantee exactly-once delivery if the
connection fails during acknowledgement. A process interrupted during delivery
leaves that date claimed to avoid resending on restart.

## Incoming mail and replies

Dayferry accepts authenticated JSON from a **trusted mail gateway**. It does
not host an SMTP receiver or poll an inbox. Configure a receiving domain with
your provider, route the `tasks+` aliases to the gateway and set `MAIL_DOMAIN`
to that domain. Set `MAIL_WEBHOOK_SECRET` to the same random secret on the
gateway and Dayferry (at least 32 characters). Keep it out of URLs and logs.

Select **Create address**. Send from `ALLOWED_EMAIL` to the generated address.
The subject becomes the title and plain text becomes notes. Future agenda
emails use this address for replies. **Replace address** or **Disable**
invalidates the previous destination, including replies to older messages.

The gateway must authenticate the sender with its mail provider, reject
spoofed or unverified mail, and use the actual envelope recipient. A From
header alone is insufficient. Parse MIME into plain text, discard attachments
and exclude quoted text. Do not copy a verification flag from the message.
POST to `/api/incoming` over HTTPS with `Content-Type: application/json`
and `X-Dayferry-Webhook` set to the shared secret. Example payload for a reply:

```json
{
  "id": "stable-provider-message-id",
  "from": "owner@example.com",
  "to": "tasks+replace-with-generated-token@tasks.example.com",
  "verified": true,
  "subject": "Re: Dayferry",
  "text": "Book train tickets\nCheck the weather",
  "reply": true
}
```

Set `reply` for replies based on message threading headers, or `multiple`
for explicit bulk capture. Both create one task per nonempty line on the
owner's current day. Otherwise omit both flags. The server also strips common
quote markers. Use the same ID on retries. Success returns a count, zero for
a duplicate. Limits are 64 KiB of JSON, 50,000 text characters, 25 tasks per
message, 1,000 characters per title and 30 accepted messages per hour.
The public API rate limit also applies. Retry transient errors with backoff.

## Calendar subscription

Set `CALENDAR_FEED=true`. Choose filters and date range (0–365 days in each
direction), then **Create calendar link**. Copy the full HTTPS URL before
closing the drawer. Subscribe by URL in your calendar app rather than importing
a one-time file. The client decides how often to refresh.

Anyone holding the URL can see the selected data, including future changes.
The default includes open tasks and recurring occurrences, without completed
tasks, notes or day labels. Undated lists, headings and images are excluded.
The feed projects all-day events without changing the board. Edits in the
calendar client never reach Dayferry. Save changes to keep the current URL.
**Replace calendar link** issues a new URL. **Disable** invalidates access.
Clients may keep previously downloaded events.

The server stores only a hash of the calendar token. Exclude calendar paths,
mail payloads and webhook headers from proxy, monitoring and gateway logs.
To revoke access permanently, disable the link in the app before removing
the server setting. JSON exports omit integration settings, credentials and
delivery history. SQLite backups include integration state. Restoring an old
database can restore previously revoked capabilities, so review or rotate them
before putting a restored instance online.

## Regional holidays

In **Preferences → Calendar** keep or disable Polish holidays independently.
Expand **Regional holidays** to select national or subdivision calendars for
the US, UK, Germany, France and Canada. Choose one option per country.
These labels work offline and do not alter task schedules. Regional calculations
cover 1900–2100 and depend on the rules shipped with the app. Country names
follow the UI language. Regional holiday names use the dataset's English or
local names.

Regional data comes from [date-holidays by commenthol and contributors](https://github.com/commenthol/date-holidays)
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The existing Polish calendar is documented in the [user guide](guide.md#calendar-and-task-display).
