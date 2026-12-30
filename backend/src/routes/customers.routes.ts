import { Router } from 'express';
import { db } from '../config/database.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const customersRouter = Router();

// Every customer route needs a logged-in user with this permission
customersRouter.use(requireAuth, requirePermission('customers.manage'));

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() || null : null);

type Customer = { full_name: string; phone: string | null; email: string | null };

function audit(userId: number, action: string, customerId: number) {
  db.prepare(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
     VALUES (?, ?, 'customer', ?)`,
  ).run(userId, action, customerId);
}

customersRouter.get('/', (req, res) => {
  const customers = db
    .prepare(
      `SELECT * FROM customers
       WHERE @search IS NULL
          OR instr(lower(full_name), lower(@search))
          OR instr(phone, @search)
          OR instr(lower(email), lower(@search))
       ORDER BY full_name`,
    )
    .all({ search: clean(req.query.search) });

  res.json(customers);
});

customersRouter.post('/', (req, res) => {
  const { fullName, phone, email } = req.body ?? {};
  const name = clean(fullName);

  if (!name) {
    res.status(400).json({ error: 'A customer name is required' });
    return;
  }

  const save = db.transaction(() => {
    const result = db
      .prepare('INSERT INTO customers (full_name, phone, email) VALUES (?, ?, ?)')
      .run(name, clean(phone), clean(email));

    const customerId = Number(result.lastInsertRowid);
    audit(res.locals.user.user_id, 'customer.created', customerId);

    return customerId;
  });

  res.status(201).json({ customerId: save() });
});

customersRouter.patch('/:id', (req, res) => {
  const customerId = Number(req.params.id);
  const existing = db
    .prepare('SELECT full_name, phone, email FROM customers WHERE customer_id = ?')
    .get(customerId) as Customer | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Customer not found' });
    return;
  }

  // A field that was not sent keeps its current value
  const { fullName, phone, email } = req.body ?? {};
  const name = fullName === undefined ? existing.full_name : clean(fullName);

  if (!name) {
    res.status(400).json({ error: 'A customer name is required' });
    return;
  }

  const save = db.transaction(() => {
    db.prepare('UPDATE customers SET full_name = ?, phone = ?, email = ? WHERE customer_id = ?').run(
      name,
      phone === undefined ? existing.phone : clean(phone),
      email === undefined ? existing.email : clean(email),
      customerId,
    );

    audit(res.locals.user.user_id, 'customer.updated', customerId);
  });

  save();
  res.json({ customerId });
});