import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { receiveGoods, ReceiptError } from '../services/receipts.service.js';

export const purchaseOrdersRouter = Router();

purchaseOrdersRouter.use(requireAuth, requirePermission('purchase_orders.manage'));

type Item = { productId: number; quantity: number; unitCostMinor: number };

function isItem(item: any): item is Item {
  return (
    Number.isInteger(item?.productId) &&
    Number.isSafeInteger(item.quantity) && item.quantity > 0 &&
    Number.isSafeInteger(item.unitCostMinor) && item.unitCostMinor >= 0
  );
}

purchaseOrdersRouter.post('/', (req, res) => {
  const { supplierId, items } = req.body ?? {};

  if (!Number.isInteger(supplierId) || !Array.isArray(items) || items.length === 0 || !items.every(isItem)) {
    res.status(400).json({ error: 'A supplier and at least one valid item are required' });
    return;
  }

  if (!db.prepare('SELECT 1 FROM suppliers WHERE supplier_id = ? AND is_active = 1').get(supplierId)) {
    res.status(400).json({ error: 'Unknown or inactive supplier' });
    return;
  }

  // The server works out the total, never the browser
  const total = items.reduce((sum, item) => sum + item.quantity * item.unitCostMinor, 0);
  const orderNumber = `PO-${randomBytes(4).toString('hex').toUpperCase()}`;

  const save = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO purchase_orders (supplier_id, created_by, order_number, total_amount_minor)
         VALUES (?, ?, ?, ?)`,
      )
      .run(supplierId, res.locals.user.user_id, orderNumber, total);

    const orderId = Number(result.lastInsertRowid);
    const addItem = db.prepare(
      `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity_ordered, unit_cost_minor)
       VALUES (?, ?, ?, ?)`,
    );

    for (const item of items) {
      addItem.run(orderId, item.productId, item.quantity, item.unitCostMinor);
    }

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, 'purchase_order.created', 'purchase_order', ?)`,
    ).run(res.locals.user.user_id, orderId);

    return orderId;
  });

  try {
    res.status(201).json({ purchaseOrderId: save(), orderNumber, totalMinor: total });
  } catch (err) {
    const code = (err as { code?: string }).code;

    if (code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      res.status(400).json({ error: 'Unknown product' });
      return;
    }
    if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(400).json({ error: 'List each product only once' });
      return;
    }
    throw err;
  }
});

purchaseOrdersRouter.get('/', (_req, res) => {
  const orders = db
    .prepare(
      `SELECT o.purchase_order_id, o.order_number, s.supplier_name, o.status, o.total_amount_minor
       FROM purchase_orders o
       JOIN suppliers s ON s.supplier_id = o.supplier_id
       ORDER BY o.purchase_order_id DESC`,
    )
    .all();

  res.json(orders);
});

purchaseOrdersRouter.patch('/:id/submit', (req, res) => {
  const orderId = Number(req.params.id);

  const save = db.transaction(() => {
    const result = db
      .prepare(`UPDATE purchase_orders SET status = 'submitted' WHERE purchase_order_id = ? AND status = 'draft'`)
      .run(orderId);

    if (result.changes === 0) return false;

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, 'purchase_order.submitted', 'purchase_order', ?)`,
    ).run(res.locals.user.user_id, orderId);

    return true;
  });

  if (!save()) {
    res.status(409).json({ error: 'Only an existing draft order can be submitted' });
    return;
  }

  res.json({ purchaseOrderId: orderId, status: 'submitted' });
});

purchaseOrdersRouter.post('/:id/receipts', requirePermission('goods_receipts.record'), (req, res) => {
  const orderId = Number(req.params.id);
  const { reference, items } = req.body ?? {};

  if (
    !Number.isInteger(orderId) ||
    typeof reference !== 'string' || !reference.trim() ||
    !Array.isArray(items) || items.length === 0 ||
    !items.every(
      (item) => Number.isInteger(item?.productId) && Number.isSafeInteger(item.quantity) && item.quantity > 0,
    )
  ) {
    res.status(400).json({ error: 'A delivery note number and valid items are required' });
    return;
  }

  try {
    res.status(201).json(receiveGoods(orderId, reference.trim(), items, res.locals.user.user_id));
  } catch (err) {
    if (err instanceof ReceiptError) {
      res.status(409).json({ error: err.message });
      return;
    }
    if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'That delivery note is already recorded' });
      return;
    }
    throw err;
  }
});