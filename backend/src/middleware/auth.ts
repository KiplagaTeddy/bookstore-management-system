import type { RequestHandler } from 'express';
import { findSessionUser } from '../services/auth.service.js';
import { db } from '../config/database.js';

export const requireAuth: RequestHandler = (req, res, next) => {
  const token = req.cookies.session;
  const user = typeof token === 'string' ? findSessionUser(token) : undefined;

  if (!user) {
    res.status(401).json({ error: 'Please log in' });
    return;
  }

  res.locals.user = user;
  next();
};

export function requirePermission(permission: string): RequestHandler {
  return (_req, res, next) => {
    const allowed = db
      .prepare(
        `SELECT 1
         FROM users u
         JOIN role_permissions rp ON rp.role_id = u.role_id
         JOIN permissions p ON p.permission_id = rp.permission_id
         WHERE u.user_id = ? AND p.permission_name = ?`,
      )
      .get(res.locals.user.user_id, permission);

    if (!allowed) {
      res.status(403).json({ error: 'You do not have permission' });
      return;
    }

    next();
  };
}