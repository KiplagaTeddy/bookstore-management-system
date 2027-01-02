import { db } from '../config/database.js';
import { buildLines, recordSale, SaleError, type CartItem } from './sales.service.js';

type Product = { product_name: string; selling_price_minor: number; quantity_in_stock: number };

export function createDiscountRequest(
  items: CartItem[],
  discountPercent: number,
  reason: string,
  requesterId: number,
  customerId: number | null,
) {
  const save = db.transaction(() => {
    if (customerId !== null && !db.prepare('SELECT 1 FROM customers WHERE customer_id = ?').get(customerId)) {
      throw new SaleError('Customer not found');
    }

    const setting = db
      .prepare('SELECT cashier_discount_limit_percent AS percent FROM system_settings WHERE setting_id = 1')
      .get() as { percent: number };

    if (discountPercent <= setting.percent) {
      throw new SaleError(`A discount within the ${setting.percent}% limit needs no approval`);
    }

    const findProduct = db.prepare(
      `SELECT product_name, selling_price_minor, quantity_in_stock
       FROM products WHERE product_id = ? AND is_active = 1`,
    );

    let totalMinor = 0;

    // Stock is only checked here, not reserved
    const lines = items.map((item) => {
      const product = findProduct.get(item.productId) as Product | undefined;

      if (!product) throw new SaleError(`Product ${item.productId} is not available`);
      if (item.quantity > product.quantity_in_stock) {
        throw new SaleError(`Only ${product.quantity_in_stock} of ${product.product_name} in stock`);
      }

      const gross = item.quantity * product.selling_price_minor;
      totalMinor += gross - Math.floor((gross * discountPercent) / 100);

      return { ...item, price: product.selling_price_minor };
    });

    if (totalMinor === 0) throw new SaleError('A sale with a zero total cannot be processed');

    const request = db
      .prepare(
        `INSERT INTO discount_requests (requested_by, customer_id, discount_percent, reason, expires_at)
         VALUES (?, ?, ?, ?, datetime('now', '+24 hours'))
         RETURNING request_id AS requestId, status, expires_at AS expiresAt`,
      )
      .get(requesterId, customerId, discountPercent, reason.trim()) as {
      requestId: number;
      status: string;
      expiresAt: string;
    };

    const addItem = db.prepare(
      `INSERT INTO discount_request_items (request_id, product_id, quantity, unit_price_minor)
       VALUES (?, ?, ?, ?)`,
    );

    for (const line of lines) {
      addItem.run(request.requestId, line.productId, line.quantity, line.price);
    }

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details)
       VALUES (?, 'discount.requested', 'discount_request', ?, ?)`,
    ).run(requesterId, request.requestId, JSON.stringify({ percent: discountPercent, limit: setting.percent }));

    return { ...request, totalMinor };
  });

  return save();
}

export type Decision = 'approved' | 'rejected';

// Returns null when there is no such request
export function reviewDiscountRequest(requestId: number, decision: Decision, reviewerId: number) {
  const save = db.transaction(() => {
    const request = db
      .prepare(
        `SELECT requested_by, status, expires_at <= datetime('now') AS expired
         FROM discount_requests WHERE request_id = ?`,
      )
      .get(requestId) as { requested_by: number; status: string; expired: number } | undefined;

    if (!request) return null;
    if (request.status !== 'pending') throw new SaleError(`This request is already ${request.status}`);
    if (request.expired) throw new SaleError('This request has expired');
    if (request.requested_by === reviewerId) throw new SaleError('You cannot review your own request');

    // Approval starts a new 24 hours for completing the sale
    const reviewed = db
      .prepare(
        `UPDATE discount_requests
         SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'),
             expires_at = CASE WHEN ? = 'approved' THEN datetime('now', '+24 hours') ELSE expires_at END
         WHERE request_id = ? AND status = 'pending'
         RETURNING request_id AS requestId, status, expires_at AS expiresAt`,
      )
      .get(decision, reviewerId, decision, requestId) as {
      requestId: number;
      status: Decision;
      expiresAt: string;
    };

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, ?, 'discount_request', ?)`,
    ).run(reviewerId, `discount.${decision}`, requestId);

    return reviewed;
  });

  return save();
}

// A requesterId limits the list to that user's requests; null lists all
export function listDiscountRequests(requesterId: number | null) {
  const requests = db
    .prepare(
      `SELECT r.request_id AS requestId, r.requested_by AS requestedById, u.full_name AS requestedBy,
              c.full_name AS customerName, r.discount_percent AS discountPercent, r.reason,
              CASE WHEN r.status IN ('pending', 'approved') AND r.expires_at <= datetime('now')
                   THEN 'expired' ELSE r.status END AS status,
              m.full_name AS reviewedBy, r.reviewed_at AS reviewedAt,
              r.expires_at AS expiresAt, r.sale_id AS saleId, r.created_at AS createdAt
       FROM discount_requests r
       JOIN users u ON u.user_id = r.requested_by
       LEFT JOIN users m ON m.user_id = r.reviewed_by
       LEFT JOIN customers c ON c.customer_id = r.customer_id
       WHERE ? IS NULL OR r.requested_by = ?
       ORDER BY r.request_id DESC`,
    )
    .all(requesterId, requesterId) as { requestId: number }[];

  const findItems = db.prepare(
    `SELECT i.product_id AS productId, p.product_name AS productName,
            i.quantity, i.unit_price_minor AS unitPriceMinor
     FROM discount_request_items i
     JOIN products p ON p.product_id = i.product_id
     WHERE i.request_id = ?`,
  );

  return requests.map((request) => ({ ...request, items: findItems.all(request.requestId) }));
}

// Returns null when there is no such request
export function completeDiscountRequest(requestId: number, receivedMinor: number, userId: number) {
  const save = db.transaction(() => {
    const request = db
      .prepare(
        `SELECT requested_by, customer_id, discount_percent, reason, status, reviewed_by,
                expires_at <= datetime('now') AS expired
         FROM discount_requests WHERE request_id = ?`,
      )
      .get(requestId) as
      | {
          requested_by: number;
          customer_id: number | null;
          discount_percent: number;
          reason: string;
          status: string;
          reviewed_by: number;
          expired: number;
        }
      | undefined;

    if (!request) return null;
    if (request.requested_by !== userId) throw new SaleError('Only the requester can complete this sale');
    if (request.status !== 'approved') throw new SaleError(`This request is ${request.status}, not approved`);
    if (request.expired) throw new SaleError('This approval has expired');

    // The cart comes from the approved request, never from the browser
    const items = db
      .prepare(
        `SELECT product_id AS productId, quantity, unit_price_minor AS approvedPrice
         FROM discount_request_items WHERE request_id = ?`,
      )
      .all(requestId) as (CartItem & { approvedPrice: number })[];

    const lines = buildLines(items, request.discount_percent);

    for (const [index, line] of lines.entries()) {
      if (line.price !== items[index]!.approvedPrice) {
        throw new SaleError(`The price of ${line.name} has changed. Submit a new request`);
      }
    }

    const sale = recordSale(
      lines,
      receivedMinor,
      userId,
      request.customer_id,
      { percent: request.discount_percent, requestId, approvedBy: request.reviewed_by },
      { approvedBy: request.reviewed_by, reason: request.reason },
    );

    db.prepare(
      `UPDATE discount_requests SET status = 'completed', sale_id = ?
       WHERE request_id = ? AND status = 'approved'`,
    ).run(sale.saleId, requestId);

    return sale;
  });

  return save();
}