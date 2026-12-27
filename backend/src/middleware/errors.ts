import type { ErrorRequestHandler, RequestHandler } from 'express';

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Route not found' });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  console.error(err);

  if (res.headersSent) {
    next(err);
    return;
  }

  const status =
    typeof err.status === 'number' && err.status >= 400 && err.status < 500
      ? err.status
      : 500;

  res.status(status).json({
    error: status === 500 ? 'Something went wrong' : 'Invalid request',
  });
};