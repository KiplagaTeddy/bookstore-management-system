import { db } from '../config/database.js';

type Adjustment = {
  product_id: number;
  quantity_change: number;
  reason: string;
  status: string;
  requested_by: number;
};

export type ReviewResult = 'ok' | 'not_found' | 'already_reviewed' | 'own_request';

export function reviewAdjustment(
  adjustmentId: number,
  decision: 'approved' | 'rejected',
  reviewerId: number,
): ReviewResult {
  const save = db.transaction((): ReviewResult => {
    const adjustment = db
      .prepare('SELECT * FROM stock_adjustments WHERE adjustment_id = ?')
      .get(adjustmentId) as Adjustment | undefined;

    if (!adjustment) return 'not_found';
    if (adjustment.status !== 'pending') return 'already_reviewed';
    if (adjustment.requested_by === reviewerId) return 'own_request';

    db.prepare(
      `UPDATE stock_adjustments
       SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
       WHERE adjustment_id = ?`,
    ).run(decision, reviewerId, adjustmentId);

    if (decision === 'approved') {
      db.prepare(
        'UPDATE products SET quantity_in_stock = quantity_in_stock + ? WHERE product_id = ?',
      ).run(adjustment.quantity_change, adjustment.product_id);

      db.prepare(
        `INSERT INTO stock_movements (product_id, performed_by, movement_type, quantity_change, reason)
         VALUES (?, ?, 'adjustment', ?, ?)`,
      ).run(adjustment.product_id, reviewerId, adjustment.quantity_change, adjustment.reason);
    }

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, ?, 'stock_adjustment', ?)`,
    ).run(reviewerId, `adjustment.${decision}`, adjustmentId);

    return 'ok';
  });

  return save();
}