# Dayferry roadmap

See the [user guide](guide.md) for the features in Dayferry 1.5.
Future ideas have no scheduled release dates.

Keep each addition optional. Include English and Polish controls, keyboard and
touch access, and tests for the relevant offline and sync behavior.

## Later work

### Make attachments more portable

- Queue uploads offline with visible progress, cancellation and retry.
  Define storage limits and clear pending files safely at sign-out.
- Explore a streaming archive for boards larger than the JSON import limit.
  Verify image integrity and preview task and attachment counts before restore.

### Improve focus sessions

- Explore opt-in synchronization of sessions across tabs and devices.
  Avoid duplicate alerts and define what happens when a second device resumes
  a timer. Version 1.5 stores the timer and session count in one tab.

### Mobile access and localization

- Evaluate native widgets alongside the PWA share target.
- Explore support for more languages.

## Long-term ideas

- Revisit opt-in reminders for individual tasks in the owner's time zone.
  The daily email and the read-only calendar are covered in [Integrations](integrations.md).
