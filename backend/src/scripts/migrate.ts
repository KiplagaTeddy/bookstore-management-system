import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { loadMigrations, migrate, pendingMigrations, baseline } from '../database/migrator.js';

const [command, path, version] = process.argv.slice(2);

const valid =
  command === 'status' || command === 'migrate' || (command === 'baseline' && version);

if (!valid || !path) {
  console.error('Usage: tsx src/scripts/migrate.ts <status|migrate> <database-file>');
  console.error('       tsx src/scripts/migrate.ts baseline <database-file> <4|5>');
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
    } else if (command === 'baseline') {
    const schema = new URL('../../../database/schema.sql', import.meta.url);
    const reference = new Database(':memory:');
    reference.exec(readFileSync(schema, 'utf8'));
    console.log(`Baselined: ${baseline(db, reference, all, Number(version)).join(', ')}`);
    reference.close();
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