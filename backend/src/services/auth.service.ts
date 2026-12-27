import { createHash, randomBytes } from 'node:crypto';
import { db } from '../config/database.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

export const SESSION_MS = 8 * 60 * 60 * 1000;

// Checked when the email is unknown, so both failures take similar time
const dummyHash = await hashPassword(randomBytes(32).toString('hex'));

type UserRow = { user_id: number; password_hash: string; is_active: number };

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function login(email: string, password: string): Promise<string | null> {
  const user = db
    .prepare('SELECT user_id, password_hash, is_active FROM users WHERE email = ?')
    .get(email.trim().toLowerCase()) as UserRow | undefined;

  const matches = await verifyPassword(password, user?.password_hash ?? dummyHash);
  if (!user || !matches || user.is_active !== 1) return null;

  const token = randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = Math.floor((Date.now() + SESSION_MS) / 1000);

  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(tokenHash, user.user_id, expiresAt);

  return token;
}

export type SessionUser = { user_id: number; full_name: string; role_name: string };

export function findSessionUser(token: string): SessionUser | undefined {
  return db
    .prepare(
      `SELECT u.user_id, u.full_name, r.role_name
       FROM sessions s
       JOIN users u ON u.user_id = s.user_id
       JOIN roles r ON r.role_id = u.role_id
       WHERE s.token_hash = ? AND s.expires_at > unixepoch() AND u.is_active = 1`,
    )
    .get(hashToken(token)) as SessionUser | undefined;
}

export function logout(token: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}