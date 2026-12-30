import { randomBytes } from 'node:crypto';
import { db } from '../config/database.js';

export type CartItem = { productId: number; quantity: number };

export class SaleError extends Error {}

type Product = { product_name: string; selling_price_minor: number; quantity_in_stock: number };

export function createCashSale(items: CartItem[], receivedMinor: number, cashierId: number, customerId: number | null) {
  const save = db.transaction(() => {
    const findProduct = db.prepare(
      `SELECT product_name, selling_price_minor, quantity_in_stock
       FROM products WHERE product_id = ? AND is_active = 1`,
    );

        if (customerId !== null && !db.prepare('SELECT 1 FROM customers WHERE customer_id = ?').get(customerId)) {
      throw new SaleError('Customer not found');
    }

    // Prices come from the database, never from the browser
    const lines = items.map((item) => {
      const product = findProduct.get(item.productId) as Product | undefined;

      if (!product) throw new SaleError(`Product ${item.productId} is not available`);
      if (item.quantity > product.quantity_in_stock) {
        throw new SaleError(`Only ${product.quantity_in_stock} of ${product.product_name} in stock`);
      }

      return {
  ...item,
  name: product.product_name,
  price: product.selling_price_minor,
  total: item.quantity * product.selling_price_minor,
};
    });

    const total = lines.reduce((sum, line) => sum + line.total, 0);
    if (total === 0) throw new SaleError('A sale with a zero total cannot be processed');
    if (receivedMinor < total) throw new SaleError(`Not enough cash. The total is ${total}`);

    const receiptNumber = `R-${randomBytes(5).toString('hex').toUpperCase()}`;
    const saleId = Number(
      db
        .prepare(
                    `INSERT INTO sales (customer_id, cashier_id, receipt_number, subtotal_minor, total_amount_minor, sale_status)
           VALUES (?, ?, ?, ?, ?, 'completed')`,
        )
                .run(customerId, cashierId, receiptNumber, total, total).lastInsertRowid,
    );

    for (const line of lines) {
      const saleItemId = db
        .prepare(
             `INSERT INTO sale_items
     (sale_id, product_id, product_name_snapshot, quantity, unit_price_minor, line_total_minor)
   VALUES (?, ?, ?, ?, ?, ?)`,
)
.run(saleId, line.productId, line.name, line.quantity, line.price, line.total).lastInsertRowid;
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

    return { saleId, receiptNumber, totalMinor: total, changeMinor: receivedMinor - total };
  });

  return save();
}