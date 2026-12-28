-- Run once on an existing database, after backing it up
BEGIN;

ALTER TABLE payments ADD COLUMN cash_received_minor INTEGER
  CHECK (cash_received_minor IS NULL OR
         (payment_method = 'cash' AND cash_received_minor >= amount_minor));

ALTER TABLE sale_items ADD COLUMN product_name_snapshot TEXT
  CHECK (product_name_snapshot IS NULL OR
         length(trim(product_name_snapshot)) > 0);

UPDATE sale_items
SET product_name_snapshot = (
  SELECT product_name FROM products
  WHERE products.product_id = sale_items.product_id
)
WHERE product_name_snapshot IS NULL;

COMMIT;