# Reporting a security issue

On the GitHub repository, use **Security → Report a vulnerability** if available.
If private reporting is unavailable, open an issue asking the maintainer to enable
a private reporting channel. Keep the details private until a channel is available.

Include the affected commit, expected behavior, reproduction steps using synthetic
data and the impact. Never include a live token, session cookie, database, OAuth
secret or personal task data.

## Operating an instance

Dayferry supports one owner per instance. Use a separate volume and origin for
each instance. Keep the development sign-in on loopback. For public access follow
[the production setup](docs/deployment.md). Use read-only agent tokens whenever
possible and revoke tokens you no longer use. Protect [backups](docs/backup.md)
as carefully as the live database.
