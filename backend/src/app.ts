import express from 'express';
import { notFound, errorHandler } from './middleware/errors.js';
import { db } from './config/database.js';
import { authRouter } from './routes/auth.routes.js';
import cookieParser from 'cookie-parser';
import { usersRouter } from './routes/users.routes.js';

export const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(express.json());

app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  db.prepare('SELECT 1').get();
  res.json({ status: 'ok', database: 'connected' });
});

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);

app.use(notFound);
app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

export default app;