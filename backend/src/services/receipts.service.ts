import { db } from '../config/database.js';

export type Delivery = { productId: number; quantity: number };

// Thrown inside the transaction so that everything is rolled back
export class ReceiptError extends Error {}

type OrderItem = { purchase_order_item_id: number; outstanding: number };

export function receiveGoods(orderId: number, reference: string, items: Delivery[], userId: number) {
  const save = db.transaction(() => {
    const order = db
      .prepare('SELECT status FROM purchase_orders WHERE purchase_order_id = ?')
      .get(orderId) as { status: string } | undefined;

    if (!order || !['submitted', 'partially_received'].includes(order.status)) {
      throw new ReceiptError('This order cannot receive goods');
    }

    const receiptId = Number(
      db
        .prepare(
          `INSERT INTO goods_receipts (purchase_order_id, received_by, receipt_reference)
           VALUES (?, ?, ?)`,
        )
        .run(orderId, userId, reference).lastInsertRowid,
    );

    const findItem = db.prepare(
      `SELECT i.purchase_order_item_id,
              i.quantity_ordered - COALESCE(SUM(g.quantity_received), 0) AS outstanding
       FROM purchase_order_items i
       LEFT JOIN goods_receipt_items g ON g.purchase_order_item_id = i.purchase_order_item_id
       WHERE i.purchase_order_id = ? AND i.product_id = ?
       GROUP BY i.purchase_order_item_id`,
    );

    for (const item of items) {
      const line = findItem.get(orderId, item.productId) as OrderItem | undefined;

      if (!line) throw new ReceiptError('A product is not on this order');
      if (item.quantity > line.outstanding) {
        throw new ReceiptError(`Only ${line.outstanding} still expected for product ${item.productId}`);
      }

      const receiptItemId = db
        .prepare(
          `INSERT INTO goods_receipt_items (goods_receipt_id, purchase_order_item_id, quantity_received)
           VALUES (?, ?, ?)`,
        )
        .run(receiptId, line.purchase_order_item_id, item.quantity).lastInsertRowid;

      db.prepare('UPDATE products SET quantity_in_stock = quantity_in_stock + ? WHERE product_id = ?')
        .run(item.quantity, item.productId);

      db.prepare(
        `INSERT INTO stock_movements
           (product_id, performed_by, goods_receipt_item_id, movement_type, quantity_change)
         VALUES (?, ?, ?, 'purchase', ?)`,
      ).run(item.productId, userId, receiptItemId, item.quantity);
    }

    const { remaining } = db
      .prepare(
        `SELECT
           (SELECT SUM(quantity_ordered) FROM purchase_order_items WHERE purchase_order_id = ?) -
           (SELECT SUM(g.quantity_received) FROM goods_receipt_items g
            JOIN purchase_order_items i ON i.purchase_order_item_id = g.purchase_order_item_id
            WHERE i.purchase_order_id = ?) AS remaining`,
      )
      .get(orderId, orderId) as { remaining: number };

    const status = remaining === 0 ? 'received' : 'partially_received';

    db.prepare('UPDATE purchase_orders SET status = ? WHERE purchase_order_id = ?').run(status, orderId);

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
       VALUES (?, 'goods.received', 'goods_receipt', ?)`,
    ).run(userId, receiptId);

    return { receiptId, status };
  });

  return save();
}