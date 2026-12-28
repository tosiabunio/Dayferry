# Ideas after Dayferry 1.3

These are candidates for discussion. No release dates or version numbers are assigned.
The [user guide](guide.md) describes the features available today.

## Improve focus sessions

- Explore opt-in synchronization of sessions across tabs and devices.
  Avoid duplicate alerts and define what happens when a second device resumes
  a timer. Version 1.3 stores the timer and session count in one tab.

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
