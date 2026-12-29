# Ideas after Dayferry 1.4

These are candidates for discussion. No release dates or version numbers are assigned.
The [user guide](guide.md) describes the features available today.

## Improve focus sessions

- Explore opt-in synchronization of sessions across tabs and devices.
  Avoid duplicate alerts and define what happens when a second device resumes
  a timer. Version 1.4 stores the timer and session count in one tab.

## Make attachments more portable

- Queue uploads offline with visible progress, cancellation and retry.
  Define storage limits and clear pending files safely at sign-out.
- Explore a streaming archive for boards larger than the JSON import limit.
  Verify image integrity and preview task and attachment counts before restore.

## Reminders and mobile access

- Consider opt-in reminders for individual tasks in the owner's time zone.
  The daily email and the read-only calendar are covered in [Integrations](integrations.md).
- Evaluate native widgets and operating system shortcuts alongside the PWA
  share target. Keep the capture form available on unsupported browsers.
- Explore more languages and optional completion animations that respect
  reduced motion.

Keep each addition optional. Include English and Polish controls, keyboard and
touch access, and tests for the relevant offline and sync behavior.
