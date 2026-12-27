import type { RequestHandler } from 'express';
import { findSessionUser } from '../services/auth.service.js';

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