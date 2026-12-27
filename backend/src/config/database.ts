import Database from 'better-sqlite3';

const path = process.env.DATABASE_PATH ?? '../database/bookstore.db';

export const db = new Database(path, { fileMustExist: true });
db.pragma('foreign_keys = ON');