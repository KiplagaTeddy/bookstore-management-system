import { randomBytes } from 'node:crypto';
import { db } from '../config/database.js';

export type CartItem = { productId: number; quantity: number };

export class SaleError extends Error {}

type Product = { product_name: string; selling_price_minor: number; quantity_in_stock: number };

type Approval = { approvedBy: number; reason: string };

// Checks the cart and prices each line. Call inside a transaction
export function buildLines(items: CartItem[], discountPercent: number) {
  const findProduct = db.prepare(
    `SELECT product_name, selling_price_minor, quantity_in_stock
     FROM products WHERE product_id = ? AND is_active = 1`,
  );

  // Prices come from the database, never from the browser
  return items.map((item) => {
    const product = findProduct.get(item.productId) as Product | undefined;

    if (!product) throw new SaleError(`Product ${item.productId} is not available`);
    if (item.quantity > product.quantity_in_stock) {
      throw new SaleError(`Only ${product.quantity_in_stock} of ${product.product_name} in stock`);
    }

    const gross = item.quantity * product.selling_price_minor;
    // Rounded down, so a discount never exceeds the percentage
    const discount = Math.floor((gross * discountPercent) / 100);

    return {
      ...item,
      name: product.product_name,
      price: product.selling_price_minor,
      gross,
      discount,
      total: gross - discount,
    };
  });
}

// Writes the sale, stock, payment and audit rows. Call inside a transaction
export function recordSale(
  lines: ReturnType<typeof buildLines>,
  receivedMinor: number,
  cashierId: number,
  customerId: number | null,
  discountDetails: object,
  approval: Approval | null = null,
) {
  const subtotal = lines.reduce((sum, line) => sum + line.gross, 0);
  const discountTotal = lines.reduce((sum, line) => sum + line.discount, 0);
  const total = subtotal - discountTotal;

  if (total === 0) throw new SaleError('A sale with a zero total cannot be processed');
  if (receivedMinor < total) throw new SaleError(`Not enough cash. The total is ${total}`);

  const receiptNumber = `R-${randomBytes(5).toString('hex').toUpperCase()}`;
  const saleId = Number(
    db
      .prepare(
        `INSERT INTO sales
           (customer_id, cashier_id, receipt_number, subtotal_minor, discount_total_minor,
            total_amount_minor, sale_status)
         VALUES (?, ?, ?, ?, ?, ?, 'completed')`,
      )
      .run(customerId, cashierId, receiptNumber, subtotal, discountTotal, total).lastInsertRowid,
  );

  for (const line of lines) {
    const saleItemId = db
      .prepare(
        `INSERT INTO sale_items
           (sale_id, product_id, product_name_snapshot, quantity, unit_price_minor,
            discount_amount_minor, line_total_minor, discount_approved_by, discount_reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        saleId, line.productId, line.name, line.quantity, line.price, line.discount, line.total,
        approval?.approvedBy ?? null, approval?.reason ?? null,
      ).lastInsertRowid;

    db.prepare('UPDATE products SET quantity_in_stock = quantity_in_stock - ? WHERE product_id = ?')
      .run(line.quantity, line.productId);

    db.prepare(
      `INSERT INTO stock_movements (product_id, performed_by, sale_item_id, movement_type, quantity_change)
       VALUES (?, ?, ?, 'sale', ?)`,
    ).run(line.productId, cashierId, saleItemId, -line.quantity);
  }

  db.prepare(
    `INSERT INTO payments (sale_id, payment_method, amount_minor, cash_received_minor, payment_status)
     VALUES (?, 'cash', ?, ?, 'successful')`,
  ).run(saleId, total, receivedMinor);

  db.prepare(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
     VALUES (?, 'sale.completed', 'sale', ?)`,
  ).run(cashierId, saleId);

  if (discountTotal > 0) {
    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details)
       VALUES (?, 'discount.applied', 'sale', ?, ?)`,
    ).run(cashierId, saleId, JSON.stringify({ ...discountDetails, discountMinor: discountTotal }));
  }

  return {
    saleId,
    receiptNumber,
    discountMinor: discountTotal,
    totalMinor: total,
    changeMinor: receivedMinor - total,
  };
}

export function createCashSale(
  items: CartItem[],
  receivedMinor: number,
  cashierId: number,
  customerId: number | null,
  discountPercent: number,
) {
  const save = db.transaction(() => {
    if (customerId !== null && !db.prepare('SELECT 1 FROM customers WHERE customer_id = ?').get(customerId)) {
      throw new SaleError('Customer not found');
    }

    // The limit is read only when a discount is asked for
    let limit = 0;
    if (discountPercent > 0) {
      const setting = db
        .prepare('SELECT cashier_discount_limit_percent AS percent FROM system_settings WHERE setting_id = 1')
        .get() as { percent: number };
      limit = setting.percent;

      if (discountPercent > limit) {
        throw new SaleError(`The discount is above the ${limit}% limit`);
      }
    }

    const lines = buildLines(items, discountPercent);
    return recordSale(lines, receivedMinor, cashierId, customerId, { percent: discountPercent, limit });
  });

  return save();
}