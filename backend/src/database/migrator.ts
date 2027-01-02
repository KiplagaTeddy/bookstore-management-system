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

// Tables each migration creates or changes (003 only changes permissions)
const TABLES: Record<number, string[]> = {
  1: ['payments', 'sale_items'],
  2: ['sessions', 'stock_adjustments'],
  4: ['system_settings'],
  5: ['discount_requests', 'discount_request_items'],
};

const ADMIN_BLOCKED = [
  'sales.create', 'sales.cancel', 'payments.record', 'returns.process', 'refunds.approve',
];

// The only roles allowed to hold these permissions
const HOLDERS: Record<string, string> = {
  'discounts.apply': 'Cashier,Manager',
  'discounts.approve': 'Manager',
  'inventory.adjust': 'Manager',
};

const tidy = (sql: string) =>
  sql.replace(/--.*$/gm, '').replace(/\s+/g, ' ').replace(/ ?([(),]) ?/g, '$1').trim();

// The CHECK constraints exist only in the table's SQL text
function checks(sql: string): string[] {
  const text = tidy(sql);
  return [...text.matchAll(/\bCHECK\(/gi)].map((match) => {
    let depth = 1;
    let end = match.index + match[0].length;
    for (; depth > 0 && end < text.length; end++) {
      if (text[end] === '(') depth++;
      if (text[end] === ')') depth--;
    }
    return text.slice(match.index, end);
  }).sort();
}

// A description of one table that ignores column order
function describe(db: Database, table: string): Record<string, string[]> {
  const rows = (sql: string) => db.prepare(sql).all(table) as Record<string, unknown>[];
  const sorted = (list: unknown[]) => list.map((item) => JSON.stringify(item)).sort();
  const master = rows('SELECT type, sql FROM sqlite_master WHERE tbl_name = ? AND sql IS NOT NULL');

  return {
    columns: sorted(rows('SELECT name, type, "notnull", dflt_value, pk, hidden FROM pragma_table_xinfo(?)')),
    'foreign keys': sorted(rows('SELECT "table", "from", "to", on_update, on_delete FROM pragma_foreign_key_list(?)')),
    'unique keys': sorted(rows(
      `SELECT l."unique", l.partial, group_concat(i.name) AS columns
       FROM pragma_index_list(?) l, pragma_index_info(l.name) i GROUP BY l.name`,
    )),
    checks: checks(String(master.find((row) => row.type === 'table')?.sql ?? '')),
    'indexes and triggers': master.filter((row) => row.type !== 'table').map((row) => tidy(String(row.sql))).sort(),
  };
}

function schemaProblems(db: Database, reference: Database, version: number): string[] {
  const problems: string[] = [];

  for (const [number, tables] of Object.entries(TABLES)) {
    for (const table of tables) {
      if (Number(number) <= version) {
        const expected = describe(reference, table);
        const actual = describe(db, table);
        for (const part of Object.keys(expected)) {
          if (JSON.stringify(actual[part]) !== JSON.stringify(expected[part])) {
            problems.push(`${table}: ${part} differ from schema.sql`);
          }
        }
        continue;
      }

      // A later migration must have left nothing behind, not even part of it
      const names = reference
        .prepare('SELECT name FROM sqlite_master WHERE tbl_name = ?')
        .all(table) as { name: string }[];
      for (const { name } of names) {
        if (db.prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(name)) {
          problems.push(`${name} exists, but belongs to migration ${number}`);
        }
      }
    }
  }
  return problems;
}

function permissionProblems(db: Database): string[] {
  const holders = db.prepare(
    `SELECT r.role_name FROM role_permissions rp
     JOIN roles r ON r.role_id = rp.role_id
     JOIN permissions p ON p.permission_id = rp.permission_id
     WHERE p.permission_name = ? ORDER BY r.role_name`,
  );
  const rolesWith = (permission: string) =>
    (holders.all(permission) as { role_name: string }[]).map((row) => row.role_name);

  const problems = Object.entries(HOLDERS)
    .filter(([permission, expected]) => rolesWith(permission).join() !== expected)
    .map(([permission, expected]) => `${permission} should be held only by ${expected}`);

  for (const permission of ADMIN_BLOCKED) {
    if (rolesWith(permission).includes('Administrator')) {
      problems.push(`Administrator still holds ${permission}`);
    }
  }
  if (!rolesWith('inventory.manage').includes('Manager')) {
    problems.push('Manager is missing inventory.manage');
  }
  return problems;
}

// Records migrations that are already in place. Runs no migration SQL
export function baseline(
  db: Database,
  reference: Database,
  all: Migration[],
  version: number,
): string[] {
  if ((version !== 4 && version !== 5) || version > all.length) {
    throw new Error('Baseline version must be 4 or 5');
  }

  const run = db.transaction(() => {
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'schema_migrations'").get()) {
      throw new Error('This database already has a migration history');
    }

    const problems = [...schemaProblems(db, reference, version), ...permissionProblems(db)];
    if (!db.prepare('SELECT 1 FROM system_settings WHERE setting_id = 1').get()) {
      problems.push('The system_settings row is missing');
    }
    if ((db.pragma('foreign_key_check') as unknown[]).length > 0) {
      problems.push('Foreign key check failed');
    }
    if (problems.length > 0) {
      throw new Error(`Baseline refused:\n${problems.join('\n')}`);
    }

    db.exec(`CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      method TEXT NOT NULL CHECK (method IN ('executed', 'baselined')),
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    const record = db.prepare(
      `INSERT INTO schema_migrations (version, name, checksum, method)
       VALUES (?, ?, ?, 'baselined')`,
    );
    return all.slice(0, version).map((m) => {
      record.run(m.version, m.name, m.checksum);
      return m.name;
    });
  });

  return run.immediate();
}