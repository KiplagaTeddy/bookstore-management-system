import { db } from '../config/database.js';
import { hashPassword } from '../utils/password.js';

const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error('Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD');
}

const passwordHash = await hashPassword(ADMIN_PASSWORD);

const result = db
  .prepare(
    `INSERT INTO users (role_id, full_name, email, password_hash)
     SELECT role_id, ?, ?, ? FROM roles WHERE role_name = 'Administrator'`,
  )
  .run(ADMIN_NAME, ADMIN_EMAIL.trim().toLowerCase(), passwordHash);

if (result.changes !== 1) {
  throw new Error('Administrator role not found. Was seed.sql run?');
}

console.log('Administrator created');