import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createUser, setUserActive } from '../services/users.service.js';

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

const MIN_PASSWORD_LENGTH = 8;

usersRouter.post('/', requireAuth, requirePermission('users.manage'), async (req, res) => {
  const { fullName, email, password, roleName } = req.body ?? {};

  if (
    typeof fullName !== 'string' || !fullName.trim() ||
    typeof email !== 'string' || !email.includes('@') ||
    typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH ||
    typeof roleName !== 'string'
  ) {
    res.status(400).json({ error: 'Check the name, email, role and password (8+ characters)' });
    return;
  }

  try {
    const userId = await createUser({ fullName, email, password, roleName }, res.locals.user.user_id);

    if (userId === null) {
      res.status(400).json({ error: 'Unknown role' });
      return;
    }

    res.status(201).json({ userId });
  } catch (err) {
    if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'That email is already in use' });
      return;
    }
    throw err;
  }
});

usersRouter.patch('/:id/active', requireAuth, requirePermission('users.manage'), (req, res) => {
  const userId = Number(req.params.id);
  const { isActive } = req.body ?? {};

  if (!Number.isInteger(userId) || typeof isActive !== 'boolean') {
    res.status(400).json({ error: 'A user ID and isActive (true or false) are required' });
    return;
  }

  if (userId === res.locals.user.user_id) {
    res.status(400).json({ error: 'You cannot change your own status' });
    return;
  }

  if (!setUserActive(userId, isActive, res.locals.user.user_id)) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({ userId, isActive });
});