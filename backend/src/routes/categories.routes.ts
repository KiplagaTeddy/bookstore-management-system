import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', requireAuth, (_req, res) => {
  const categories = db
    .prepare('SELECT category_id, category_name, description FROM categories ORDER BY category_name')
    .all();

  res.json(categories);
});

categoriesRouter.post('/', requireAuth, requirePermission('categories.manage'), (req, res) => {
  const { name, description } = req.body ?? {};

  if (typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'A category name is required' });
    return;
  }

  try {
    const result = db
      .prepare('INSERT INTO categories (category_name, description) VALUES (?, ?)')
      .run(name.trim(), typeof description === 'string' ? description.trim() : null);

    res.status(201).json({ categoryId: Number(result.lastInsertRowid) });
  } catch (err) {
    if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'That category already exists' });
      return;
    }
    throw err;
  }
});