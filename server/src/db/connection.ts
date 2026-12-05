import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'roastline.sqlite');

let instance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!instance) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    instance = new DatabaseSync(DB_PATH);
    instance.exec('PRAGMA journal_mode = WAL;');
    instance.exec('PRAGMA foreign_keys = ON;');
    instance.exec('PRAGMA busy_timeout = 5000;');
  }
  return instance;
}

export function resetDbFile(): void {
  if (instance) {
    instance.close();
    instance = null;
  }
  let unlinkFailed = false;
  for (const suffix of ['', '-wal', '-shm']) {
    const p = DB_PATH + suffix;
    if (fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {
        unlinkFailed = true;
      }
    }
  }
  if (unlinkFailed) {
    const db = getDb();
    db.exec('PRAGMA foreign_keys = OFF;');
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string }[];
    for (const t of tables) {
      db.exec(`DROP TABLE IF EXISTS "${t.name}";`);
    }
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

export function runInTransaction<T>(fn: () => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

export function toPlain<T>(row: unknown): T {
  if (!row || typeof row !== 'object') return row as T;
  return { ...(row as Record<string, unknown>) } as T;
}

export function toPlainArray<T>(rows: unknown[]): T[] {
  return rows.map((r) => toPlain<T>(r));
}
