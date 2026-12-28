import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createCashSale, SaleError } from '../services/sales.service.js';

export const salesRouter = Router();

salesRouter.use(requireAuth, requirePermission('sales.create'));

salesRouter.post('/', requirePermission('payments.record'), (req, res) => {
  const { items, receivedMinor } = req.body ?? {};

  if (
    !Array.isArray(items) || items.length === 0 ||
    !items.every(
      (item) =>
  Number.isSafeInteger(item?.productId) && item.productId > 0 &&
  Number.isSafeInteger(item.quantity) && item.quantity > 0,
    ) ||
    new Set(items.map((item) => item.productId)).size !== items.length ||
    !Number.isSafeInteger(receivedMinor) || receivedMinor < 0
  ) {
    res.status(400).json({ error: 'List each product once, with a quantity, and give the cash received' });
    return;
  }

  try {
    res.status(201).json(createCashSale(items, receivedMinor, res.locals.user.user_id));
  } catch (err) {
    if (err instanceof SaleError) {
      res.status(409).json({ error: err.message });
      return;
    }
    throw err;
  }
});

salesRouter.get('/:id', (req, res) => {
  const saleId = Number(req.params.id);
  const sale = db
    .prepare(
  `SELECT sale_id, receipt_number, sale_date, subtotal_minor,
          discount_total_minor, total_amount_minor, sale_status
   FROM sales WHERE sale_id = ?`,
)
    .get(saleId) as object | undefined;

  if (!sale) {
    res.status(404).json({ error: 'Sale not found' });
    return;
  }

  const items = db
    .prepare(
  `SELECT COALESCE(i.product_name_snapshot, p.product_name) AS product_name,
          i.quantity, i.unit_price_minor, i.discount_amount_minor, i.line_total_minor
   FROM sale_items i JOIN products p ON p.product_id = i.product_id
   WHERE i.sale_id = ?`,
)
    .all(saleId);

  const payments = db
  .prepare(
    `SELECT payment_method, amount_minor, cash_received_minor,
       cash_received_minor - amount_minor AS change_given_minor
     FROM payments
     WHERE sale_id = ? AND payment_status = 'successful'`,
  )
  .all(saleId);

res.json({ ...sale, items, payments });
});