import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const settingsRouter = Router();

settingsRouter.use(requireAuth, requirePermission('system.configure'));

function readLimit() {
  const row = db
    .prepare('SELECT cashier_discount_limit_percent AS percent FROM system_settings WHERE setting_id = 1')
    .get() as { percent: number };

  return row.percent;
}

settingsRouter.get('/discount-limit', (_req, res) => {
  res.json({ percent: readLimit() });
});

settingsRouter.put('/discount-limit', (req, res) => {
  const { percent } = req.body ?? {};

  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    res.status(400).json({ error: 'The limit must be a whole number from 0 to 100' });
    return;
  }

  // The new value and its audit entry are saved together
  const save = db.transaction(() => {
    const previous = readLimit();
    if (previous === percent) return;

    db.prepare(
      `UPDATE system_settings
       SET cashier_discount_limit_percent = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE setting_id = 1`,
    ).run(percent, res.locals.user.user_id);

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details)
       VALUES (?, 'discount_limit.changed', 'system_setting', 1, ?)`,
    ).run(res.locals.user.user_id, JSON.stringify({ previous, new: percent }));
  });

  save();
  res.json({ percent });
});