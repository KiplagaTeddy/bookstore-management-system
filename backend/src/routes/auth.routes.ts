import { Router } from 'express';
import { login, SESSION_MS } from '../services/auth.service.js';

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