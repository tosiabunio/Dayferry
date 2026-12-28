# Contributing to Dayferry

Use [the local setup](docs/running-locally.md) and a disposable board with synthetic tasks.
Run the checks below with Node 22.18 or newer in the 22.x series.

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run build && npm run test:e2e
```

Write documentation in English and use the English UI for screenshots. See
[Translating Dayferry](docs/localization.md) for application languages.

Open a pull request with a short description of the behavior change and how you tested it.
Include a regression test for bug fixes. Check desktop and mobile layouts for UI changes.
Use a new numbered SQL migration for schema changes. Keep previous backups importable.

Remove personal information from screenshots, traces and logs. Keep private boards,
database files, access tokens and environment files out of issues and pull requests.
For sensitive reports, follow [the security policy](SECURITY.md).
