import express from 'express';
import { notFound, errorHandler } from './middleware/errors.js';
import { db } from './config/database.js';
import { authRouter } from './routes/auth.routes.js';
import cookieParser from 'cookie-parser';
import { usersRouter } from './routes/users.routes.js';
import { categoriesRouter } from './routes/categories.routes.js';
import { productsRouter } from './routes/products.routes.js';
import { adjustmentsRouter } from './routes/adjustments.routes.js';
import { suppliersRouter } from './routes/suppliers.routes.js';
import { purchaseOrdersRouter } from './routes/purchase-orders.routes.js';
import { salesRouter } from './routes/sales.routes.js';
import { customersRouter } from './routes/customers.routes.js';
import { settingsRouter } from './routes/settings.routes.js';
import { discountRequestsRouter } from './routes/discount-requests.routes.js';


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
app.use('/api/categories', categoriesRouter);
app.use('/api/products', productsRouter);
app.use('/api/adjustments', adjustmentsRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/purchase-orders', purchaseOrdersRouter);
app.use('/api/sales', salesRouter);
app.use('/api/customers', customersRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/discount-requests', discountRequestsRouter);
app.use(notFound);
app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

export default app;