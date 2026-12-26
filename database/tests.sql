.headers on
SELECT 'Before' AS step, quantity_in_stock FROM products WHERE sku = 'BOOK-001';

BEGIN;
-- Expected to fail: only 20 in stock
UPDATE products
SET quantity_in_stock = quantity_in_stock - 21
WHERE sku = 'BOOK-001';
ROLLBACK;

SELECT 'After' AS step, quantity_in_stock FROM products WHERE sku = 'BOOK-001';

BEGIN;
INSERT INTO users (role_id, full_name, email, password_hash)
SELECT role_id, 'Test Cashier', 'cashier@test.local', 'not-a-real-hash'
FROM roles WHERE role_name = 'Cashier';

INSERT INTO sales (cashier_id, receipt_number, subtotal_minor, total_amount_minor)
SELECT user_id, 'TEST-001', 3150000, 3150000
FROM users WHERE email = 'cashier@test.local';

UPDATE products SET quantity_in_stock = quantity_in_stock - 21
WHERE sku = 'BOOK-001';

SELECT 'Inside' AS step, COUNT(*) AS test_sales FROM sales WHERE receipt_number = 'TEST-001';
ROLLBACK;
SELECT 'After rollback' AS step, COUNT(*) AS test_sales FROM sales WHERE receipt_number = 'TEST-001';