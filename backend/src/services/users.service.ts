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