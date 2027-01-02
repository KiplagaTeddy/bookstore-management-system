import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import {
  createDiscountRequest,
  listDiscountRequests,
  reviewDiscountRequest,
  completeDiscountRequest
} from '../services/discount-requests.service.js';
import { SaleError, type CartItem } from '../services/sales.service.js';

export const discountRequestsRouter = Router();

discountRequestsRouter.use(requireAuth);

discountRequestsRouter.post(
  '/',
  requirePermission('sales.create'),
  requirePermission('discounts.apply'),
  (req, res) => {
    const { items, discountPercent, reason, customerId = null } = req.body ?? {};

    if (
      !Array.isArray(items) || items.length === 0 ||
      !items.every(
        (item) =>
          Number.isSafeInteger(item?.productId) && item.productId > 0 &&
          Number.isSafeInteger(item.quantity) && item.quantity > 0,
      ) ||
      new Set(items.map((item: CartItem) => item.productId)).size !== items.length
    ) {
      res.status(400).json({ error: 'List each product once, with a quantity' });
      return;
    }

    if (!Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 100) {
      res.status(400).json({ error: 'The discount must be a whole number from 1 to 100' });
      return;
    }

    if (typeof reason !== 'string' || reason.trim() === '') {
      res.status(400).json({ error: 'Give a reason for the discount' });
      return;
    }

    if (customerId !== null && !(Number.isSafeInteger(customerId) && customerId > 0)) {
      res.status(400).json({ error: 'The customer ID must be a positive whole number' });
      return;
    }

    try {
      res.status(201).json(
        createDiscountRequest(items, discountPercent, reason, res.locals.user.user_id, customerId),
      );
    } catch (err) {
      if (err instanceof SaleError) {
        res.status(409).json({ error: err.message });
        return;
      }
      throw err;
    }
  },
);

discountRequestsRouter.patch('/:id', requirePermission('discounts.approve'), (req, res) => {
  const requestId = Number(req.params.id);
  const { decision } = req.body ?? {};

  if (res.locals.user.role_name !== 'Manager') {
    res.status(403).json({ error: 'Only a Manager can review discount requests' });
    return;
  }

  if (!Number.isSafeInteger(requestId) || (decision !== 'approved' && decision !== 'rejected')) {
    res.status(400).json({ error: 'Decision must be approved or rejected' });
    return;
  }

  try {
    const result = reviewDiscountRequest(requestId, decision, res.locals.user.user_id);

    if (!result) {
      res.status(404).json({ error: 'Discount request not found' });
      return;
    }

    res.json(result);
  } catch (err) {
    if (err instanceof SaleError) {
      res.status(409).json({ error: err.message });
      return;
    }
    throw err;
  }
});

discountRequestsRouter.get('/', requirePermission('discounts.apply'), (_req, res) => {
  const { user_id, role_name } = res.locals.user;

  // Only a Manager sees other people's requests
  res.json(listDiscountRequests(role_name === 'Manager' ? null : user_id));
});

discountRequestsRouter.post(
  '/:id/complete',
  requirePermission('sales.create'),
  requirePermission('discounts.apply'),
  (req, res) => {
    const requestId = Number(req.params.id);
    const { receivedMinor } = req.body ?? {};

    if (!Number.isSafeInteger(requestId) || !Number.isSafeInteger(receivedMinor) || receivedMinor < 0) {
      res.status(400).json({ error: 'Give the cash received' });
      return;
    }

    try {
      const sale = completeDiscountRequest(requestId, receivedMinor, res.locals.user.user_id);

      if (!sale) {
        res.status(404).json({ error: 'Discount request not found' });
        return;
      }

      res.status(201).json(sale);
    } catch (err) {
      if (err instanceof SaleError) {
        res.status(409).json({ error: err.message });
        return;
      }
      throw err;
    }
  },
);