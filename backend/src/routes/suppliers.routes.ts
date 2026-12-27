import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const suppliersRouter = Router();

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() || null : null);

suppliersRouter.get('/', requireAuth, requirePermission('suppliers.manage'), (_req, res) => {
  const suppliers = db
    .prepare('SELECT * FROM suppliers WHERE is_active = 1 ORDER BY supplier_name')
    .all();

  res.json(suppliers);
});

suppliersRouter.post('/', requireAuth, requirePermission('suppliers.manage'), (req, res) => {
  const { name, contactPerson, phone, email, address } = req.body ?? {};
  const supplierName = clean(name);

  if (!supplierName) {
    res.status(400).json({ error: 'A supplier name is required' });
    return;
  }

  const existing = db
    .prepare('SELECT 1 FROM suppliers WHERE lower(supplier_name) = lower(?)')
    .get(supplierName);

  if (existing) {
    res.status(409).json({ error: 'That supplier already exists' });
    return;
  }

  const save = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO suppliers (supplier_name, contact_person, phone, email, address)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(supplierName, clean(contactPerson), clean(phone), clean(email), clean(address));

    const supplierId = Number(result.lastInsertRowid);

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, 'supplier.created', 'supplier', ?)`,
    ).run(res.locals.user.user_id, supplierId);

    return supplierId;
  });

  res.status(201).json({ supplierId: save() });
});