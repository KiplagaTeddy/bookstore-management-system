import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const productsRouter = Router();

const PRODUCT_TYPES = ['book', 'stationery', 'school_supply', 'office_supply'];

productsRouter.get('/', requireAuth, (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const pattern = `%${search}%`;

  const products = db
    .prepare(
      `SELECT product_id, category_id, sku, product_name, selling_price_minor, quantity_in_stock
       FROM products
       WHERE is_active = 1 AND (product_name LIKE ? OR sku LIKE ?)
       ORDER BY product_name`,
    )
    .all(pattern, pattern);

  res.json(products);
});

productsRouter.get('/low-stock', requireAuth, requirePermission('inventory.reports.view'), (_req, res) => {
  const products = db
    .prepare(
      `SELECT product_id, sku, product_name, quantity_in_stock, reorder_level
       FROM products
       WHERE is_active = 1 AND quantity_in_stock <= reorder_level
       ORDER BY quantity_in_stock`,
    )
    .all();

  res.json(products);
});

productsRouter.get('/:id/movements', requireAuth, requirePermission('inventory.reports.view'), (req, res) => {
  const movements = db
    .prepare(
      `SELECT m.movement_date, m.movement_type, m.quantity_change, m.reason, u.full_name AS performed_by
       FROM stock_movements m
       JOIN users u ON u.user_id = m.performed_by
       WHERE m.product_id = ?
       ORDER BY m.stock_movement_id DESC`,
    )
    .all(Number(req.params.id));

  res.json(movements);
});

productsRouter.post('/', requireAuth, requirePermission('products.manage'), (req, res) => {
  const { categoryId, sku, name, type, priceMinor } = req.body ?? {};

  if (
    !Number.isInteger(categoryId) ||
    typeof sku !== 'string' || !sku.trim() ||
    typeof name !== 'string' || !name.trim() ||
    !PRODUCT_TYPES.includes(type) ||
    !Number.isSafeInteger(priceMinor) || priceMinor < 0
  ) {
    res.status(400).json({ error: 'Check the category, SKU, name, type and price' });
    return;
  }

  const save = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO products (category_id, sku, product_name, product_type, selling_price_minor)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(categoryId, sku.trim().toUpperCase(), name.trim(), type, priceMinor);

    const productId = Number(result.lastInsertRowid);

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, 'product.created', 'product', ?)`,
    ).run(res.locals.user.user_id, productId);

    return productId;
  });

  try {
    res.status(201).json({ productId: save() });
  } catch (err) {
    const code = (err as { code?: string }).code;

    if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'That SKU is already in use' });
      return;
    }
    if (code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      res.status(400).json({ error: 'Unknown category' });
      return;
    }
    throw err;
  }
});
productsRouter.patch('/:id', requireAuth, requirePermission('products.manage'), (req, res) => {
  const productId = Number(req.params.id);
  const { name, priceMinor, isActive } = req.body ?? {};

  if (
    !Number.isInteger(productId) ||
    (name !== undefined && (typeof name !== 'string' || !name.trim())) ||
    (priceMinor !== undefined && (!Number.isSafeInteger(priceMinor) || priceMinor < 0)) ||
    (isActive !== undefined && typeof isActive !== 'boolean')
  ) {
    res.status(400).json({ error: 'Check the product ID, name, price and status' });
    return;
  }

  const save = db.transaction(() => {
    const before = db
      .prepare('SELECT product_name, selling_price_minor, is_active FROM products WHERE product_id = ?')
      .get(productId);

    if (!before) return false;

    // COALESCE keeps the old value when a field was not sent
    db.prepare(
      `UPDATE products
       SET product_name = COALESCE(?, product_name),
           selling_price_minor = COALESCE(?, selling_price_minor),
           is_active = COALESCE(?, is_active)
       WHERE product_id = ?`,
    ).run(
      name?.trim() ?? null,
      priceMinor ?? null,
      isActive === undefined ? null : Number(isActive),
      productId,
    );

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details)
       VALUES (?, 'product.updated', 'product', ?, ?)`,
    ).run(res.locals.user.user_id, productId, JSON.stringify({ before, changes: { name, priceMinor, isActive } }));

    return true;
  });

  if (!save()) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  res.json({ productId });
});