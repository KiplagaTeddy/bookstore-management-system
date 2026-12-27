import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const usersRouter = Router();

usersRouter.get('/', requireAuth, requirePermission('users.manage'), (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.user_id, u.full_name, u.email, u.is_active, r.role_name
       FROM users u
       JOIN roles r ON r.role_id = u.role_id
       ORDER BY u.full_name`,
    )
    .all();

  res.json(users);
});