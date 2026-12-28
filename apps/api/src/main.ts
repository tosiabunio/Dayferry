import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDatabase } from './db.ts';
import { migrate } from './migrate.ts';

// Local development reads settings from .env at the repository root. The image has no .env:
// .dockerignore keeps it out, and the server passes its settings in the environment.
const envFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig();
const db = openDatabase(config.databasePath);
const migration = migrate(db, console.log);
console.log(`schema version: ${migration.current ?? 'none'} (${config.databasePath})`);

const app = await buildApp({ config, db, now: () => new Date() });
await app.listen({ port: config.port, host: config.host });
console.log(`Dayferry listening on http://${config.host}:${config.port} (${config.appEnv})`);
// The one value to copy into Google's console, printed where it will be looked for.
if (config.google)
  console.log(`Google sign-in enabled; authorized redirect URI: ${config.google.redirectUri}`);
if (config.devSignIn) console.log('Development sign-in is enabled');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    db.close();
    process.exit(0);
  });
}
