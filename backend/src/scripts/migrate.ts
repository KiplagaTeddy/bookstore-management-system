import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { loadMigrations, migrate, pendingMigrations } from '../database/migrator.js';

const [command, path] = process.argv.slice(2);

if ((command !== 'status' && command !== 'migrate') || !path) {
  console.error('Usage: tsx src/scripts/migrate.ts <status|migrate> <database-file>');
  process.exit(1);
}

const dir = fileURLToPath(new URL('../../../database/migrations/', import.meta.url));
const db = new Database(path, { fileMustExist: true, readonly: command === 'status' });

try {
  const all = loadMigrations(dir);
  if (command === 'status') {
    const pending = pendingMigrations(db, all);
    for (const m of all) {
      console.log(`${m.name}: ${pending.includes(m) ? 'not recorded' : 'recorded'}`);
    }
  } else {
    const applied = migrate(db, all);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Nothing to apply');
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  db.close();
}