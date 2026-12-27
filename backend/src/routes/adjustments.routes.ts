import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { reviewAdjustment } from '../services/adjustments.service.js';

export const adjustmentsRouter = Router();

adjustmentsRouter.post('/', requireAuth, requirePermission('inventory.manage'), (req, res) => {
  const { productId, quantityChange, reason } = req.body ?? {};

  if (
    !Number.isInteger(productId) ||
    !Number.isSafeInteger(quantityChange) || quantityChange === 0 ||
    typeof reason !== 'string' || !reason.trim()
  ) {
    res.status(400).json({ error: 'A product, a non-zero quantity and a reason are required' });
    return;
  }

  try {
    const result = db
      .prepare(
        `INSERT INTO stock_adjustments (product_id, quantity_change, reason, requested_by)
         VALUES (?, ?, ?, ?)`,
      )
      .run(productId, quantityChange, reason.trim(), res.locals.user.user_id);

    res.status(201).json({ adjustmentId: Number(result.lastInsertRowid), status: 'pending' });
  } catch (err) {
    if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      res.status(400).json({ error: 'Unknown product' });
      return;
    }
    throw err;
  }
});

adjustmentsRouter.get('/', requireAuth, requirePermission('inventory.manage'), (_req, res) => {
  const adjustments = db
    .prepare(
      `SELECT a.adjustment_id, p.sku, a.quantity_change, a.reason, a.status, u.full_name AS requested_by
       FROM stock_adjustments a
       JOIN products p ON p.product_id = a.product_id
       JOIN users u ON u.user_id = a.requested_by
       ORDER BY a.adjustment_id DESC`,
    )
    .all();

  res.json(adjustments);
});

const REVIEW_ERRORS = {
  not_found: [404, 'Adjustment not found'],
  already_reviewed: [409, 'This request has already been reviewed'],
  own_request: [403, 'You cannot review your own request'],
} as const;

adjustmentsRouter.patch('/:id', requireAuth, requirePermission('inventory.adjust'), (req, res) => {
  const adjustmentId = Number(req.params.id);
  const { decision } = req.body ?? {};

  if (res.locals.user.role_name !== 'Manager') {
    res.status(403).json({ error: 'Only a Manager can review adjustments' });
    return;
  }

  if (!Number.isInteger(adjustmentId) || (decision !== 'approved' && decision !== 'rejected')) {
    res.status(400).json({ error: 'Decision must be approved or rejected' });
    return;
  }

  try {
    const result = reviewAdjustment(adjustmentId, decision, res.locals.user.user_id);

    if (result !== 'ok') {
      const [status, error] = REVIEW_ERRORS[result];
      res.status(status).json({ error });
      return;
    }

    res.json({ adjustmentId, status: decision });
  } catch (err) {
    if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_CHECK') {
      res.status(409).json({ error: 'Stock cannot go below zero' });
      return;
    }
    throw err;
  }
});