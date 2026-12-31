import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Database } from 'better-sqlite3';

export interface Migration {
  version: number;
  name: string;
  checksum: string;
  sql: string;
}

// Removes the file's own BEGIN/COMMIT so the runner can own the transaction
function unwrap(name: string, text: string): string {
  const lines = text.split('\n');
  const trimmed = lines.map((line) => line.trim());
  const begin = trimmed.indexOf('BEGIN;');
  const commit = trimmed.lastIndexOf('COMMIT;');
  const outside = [...lines.slice(0, begin), ...lines.slice(commit + 1)];
  const onlyComments = outside.every((line) => /^\s*(--.*)?$/.test(line));

  if (begin === -1 || commit < begin || !onlyComments) {
    throw new Error(`${name}: expected one outer BEGIN; ... COMMIT;`);
  }
  return lines.slice(begin + 1, commit).join('\n');
}

export function loadMigrations(dir: string): Migration[] {
  const names = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();

  return names.map((name, index) => {
    const version = index + 1;
    if (!name.startsWith(`${String(version).padStart(3, '0')}_`)) {
      throw new Error(`${name}: expected migration number ${version}`);
    }
    const text = readFileSync(join(dir, name), 'utf8').replace(/\r\n/g, '\n');
    const checksum = createHash('sha256').update(text).digest('hex');
    return { version, name, checksum, sql: unwrap(name, text) };
  });
}

// Read-only: returns the migrations that still need to run
export function pendingMigrations(db: Database, all: Migration[]): Migration[] {
  const hasHistory = db
    .prepare("SELECT 1 FROM sqlite_master WHERE name = 'schema_migrations'")
    .get();
  const rows = hasHistory
    ? (db
        .prepare('SELECT version, name, checksum FROM schema_migrations ORDER BY version')
        .all() as Omit<Migration, 'sql'>[])
    : [];

  rows.forEach((row, index) => {
    const file = all[index];
    if (!file || file.version !== row.version ||
        file.name !== row.name || file.checksum !== row.checksum) {
      throw new Error(`History does not match the files at ${row.name}`);
    }
  });
  return all.slice(rows.length);
}

export function migrate(db: Database, all: Migration[]): string[] {
  const pending = pendingMigrations(db, all);

  const hasTables = db
    .prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%' AND name <> 'schema_migrations'`)
    .get();
  if (hasTables && pending.length === all.length) {
    throw new Error('Existing database with no history: baseline it first');
  }

  db.pragma('foreign_keys = ON');
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    checksum TEXT NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('executed', 'baselined')),
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const record = db.prepare(
    `INSERT INTO schema_migrations (version, name, checksum, method)
     VALUES (?, ?, ?, 'executed')`,
  );
  const apply = db.transaction((m: Migration) => {
    db.exec(m.sql);
    if ((db.pragma('foreign_key_check') as unknown[]).length > 0) {
      throw new Error('foreign key check failed');
    }
    record.run(m.version, m.name, m.checksum);
  });

  const applied: string[] = [];
  for (const m of pending) {
    try {
      apply.immediate(m);
    } catch (error) {
      throw new Error(`${m.name} rolled back: ${(error as Error).message}`);
    }
    applied.push(m.name);
  }
  return applied;
}