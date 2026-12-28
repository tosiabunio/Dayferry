import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { backupDatabase, checkCopy } from './backup.ts';
import { loadConfig } from './config.ts';

/*
 * Backs up the database, or checks a copy of it, from the command line:
 *
 *   tsx apps/api/src/runBackup.ts <target file>   a consistent copy of DATABASE_PATH at <target>
 *   tsx apps/api/src/runBackup.ts --check <file>  whether a copy is whole, and what is in it
 *
 * It prints what it found as one line of JSON, and exits with 1 if anything went wrong, so a
 * script that runs it (docs/backup.md) stops rather than uploading an old or broken copy.
 */

const envFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const [first, second] = process.argv.slice(2);
try {
  if (first === '--check' && second) {
    console.log(JSON.stringify(checkCopy(second)));
  } else if (first && !first.startsWith('-') && !second) {
    const { databasePath } = loadConfig();
    if (databasePath === ':memory:') throw new Error('DATABASE_PATH is :memory:, nothing to copy');
    console.log(JSON.stringify(await backupDatabase(databasePath, first)));
  } else {
    console.error('Usage: runBackup.ts <target file> | runBackup.ts --check <file>');
    process.exit(2);
  }
} catch (err) {
  console.error(`Backup failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
