import { db } from '../config/database.js';
import { SaleError, type CartItem } from './sales.service.js';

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