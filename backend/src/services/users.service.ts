import { db } from '../config/database.js';
import { hashPassword } from '../utils/password.js';

type NewUser = { fullName: string; email: string; password: string; roleName: string };

export async function createUser(user: NewUser, createdBy: number): Promise<number | null> {
  const passwordHash = await hashPassword(user.password);

  const save = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO users (role_id, full_name, email, password_hash)
         SELECT role_id, ?, ?, ? FROM roles WHERE role_name = ?`,
      )
      .run(user.fullName.trim(), user.email.trim().toLowerCase(), passwordHash, user.roleName);

    if (result.changes === 0) return null;

    const userId = Number(result.lastInsertRowid);

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, 'user.created', 'user', ?)`,
    ).run(createdBy, userId);

    return userId;
  });

  return save();
}

export function setUserActive(userId: number, isActive: boolean, changedBy: number): boolean {
  const save = db.transaction(() => {
    const result = db
      .prepare('UPDATE users SET is_active = ? WHERE user_id = ?')
      .run(isActive ? 1 : 0, userId);

    if (result.changes === 0) return false;

    if (!isActive) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, ?, 'user', ?)`,
    ).run(changedBy, isActive ? 'user.activated' : 'user.deactivated', userId);

    return true;
  });

  return save();
}