import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { login, logout, SESSION_MS } from '../services/auth.service.js';

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};

  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const token = await login(email, password);

  if (!token) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  res.cookie('session', token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_MS,
  });
  res.json({ message: 'Logged in' });
});

authRouter.get('/me', requireAuth, (_req, res) => {
  res.json(res.locals.user);
});

authRouter.post('/logout', (req, res) => {
  const token = req.cookies.session;
  if (typeof token === 'string') logout(token);
  res.clearCookie('session');
  res.json({ message: 'Logged out' });
});