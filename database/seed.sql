
-- =====================================================
-- BOOKSTORE MANAGEMENT SYSTEM
-- SEED DATA
-- =====================================================

PRAGMA foreign_keys = ON;

BEGIN TRANSACTION;

-- -----------------------------------------------------
-- 1. PERMISSIONS
-- -----------------------------------------------------

INSERT OR IGNORE INTO permissions
(permission_name, description)
VALUES
('users.manage', 'Create, update and deactivate user accounts'),
('roles.manage', 'Manage roles and role permissions'),
('system.configure', 'Configure system settings'),

('products.manage', 'Create and update products'),
('categories.manage', 'Manage product categories'),
('inventory.manage', 'View and manage inventory'),
('inventory.adjust', 'Approve and record stock adjustments'),
('inventory.reports.view', 'View inventory reports'),

('sales.create', 'Create customer sales'),
('sales.cancel', 'Cancel completed or pending sales when authorized'),
('payments.record', 'Record customer payments'),
('discounts.apply', 'Apply discounts within the permitted limit'),
('discounts.approve', 'Approve discounts requiring manager authorization'),

('customers.manage', 'Register and update customer records'),

('suppliers.manage', 'Manage supplier records'),
('purchase_orders.manage', 'Create and manage purchase orders'),
('goods_receipts.record', 'Record supplier deliveries'),

('returns.process', 'Create and process return requests'),
('refunds.approve', 'Approve customer refunds'),

('reports.sales.view', 'View sales reports'),
('reports.purchases.view', 'View purchasing reports'),
('reports.export', 'Export authorized reports'),

('audit.view', 'View system audit records');

-- -----------------------------------------------------
-- 2. ADMINISTRATOR PERMISSIONS
-- Administrator receives no sales or approval permissions.
-- -----------------------------------------------------
INSERT OR IGNORE INTO role_permissions
(role_id, permission_id)
SELECT
    r.role_id,
    p.permission_id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_name = 'Administrator'
  AND p.permission_name NOT IN (
    'sales.create', 'sales.cancel', 'payments.record', 'returns.process',
    'discounts.approve', 'refunds.approve', 'inventory.adjust', 'discounts.apply'
  );
-- -----------------------------------------------------
-- 3. MANAGER PERMISSIONS
-- -----------------------------------------------------

INSERT OR IGNORE INTO role_permissions
(role_id, permission_id)
SELECT
    r.role_id,
    p.permission_id
FROM roles r
JOIN permissions p
ON p.permission_name IN (
    'inventory.manage',
    'inventory.reports.view',
    'inventory.adjust',
    'sales.create',
    'sales.cancel',
    'payments.record',
    'discounts.apply',
    'discounts.approve',
    'customers.manage',
    'suppliers.manage',
    'purchase_orders.manage',
    'goods_receipts.record',
    'returns.process',
    'refunds.approve',
    'reports.sales.view',
    'reports.purchases.view',
    'reports.export',
    'audit.view'
)
WHERE r.role_name = 'Manager';

-- -----------------------------------------------------
-- 4. CASHIER PERMISSIONS
-- -----------------------------------------------------

INSERT OR IGNORE INTO role_permissions
(role_id, permission_id)
SELECT
    r.role_id,
    p.permission_id
FROM roles r
JOIN permissions p
ON p.permission_name IN (
    'sales.create',
    'payments.record',
    'discounts.apply',
    'customers.manage',
    'returns.process'
)
WHERE r.role_name = 'Cashier';

-- -----------------------------------------------------
-- 5. INVENTORY STAFF PERMISSIONS
-- -----------------------------------------------------

INSERT OR IGNORE INTO role_permissions
(role_id, permission_id)
SELECT
    r.role_id,
    p.permission_id
FROM roles r
JOIN permissions p
ON p.permission_name IN (
    'products.manage',
    'categories.manage',
    'inventory.manage',
    'suppliers.manage',
    'purchase_orders.manage',
    'goods_receipts.record'
)
WHERE r.role_name = 'Inventory Staff';

-- -----------------------------------------------------
-- 6. PRODUCT CATEGORIES
-- -----------------------------------------------------

INSERT OR IGNORE INTO categories
(category_name, description)
VALUES
('Fiction', 'Novels and fictional literature'),
('Textbooks', 'School and academic textbooks'),
('Programming', 'Computer science and programming books'),
('Children Books', 'Books for children'),
('Religious', 'Religious and inspirational books'),
('Stationery', 'Pens, pencils and writing materials'),
('School Supplies', 'Exercise books and school equipment'),
('Office Supplies', 'Office and administrative supplies');

-- -----------------------------------------------------
-- 7. SAMPLE PRODUCTS
-- Prices are stored in minor currency units.
-- Example: KSh 1,500 = 150000
-- -----------------------------------------------------

INSERT OR IGNORE INTO products
(category_id, sku, product_name, product_type,
 selling_price_minor, quantity_in_stock, reorder_level)
SELECT
    category_id,
    'BOOK-001',
    'Introduction to Programming',
    'book',
    150000,
    20,
    5
FROM categories
WHERE category_name = 'Programming';

INSERT OR IGNORE INTO products
(category_id, sku, product_name, product_type,
 selling_price_minor, quantity_in_stock, reorder_level)
SELECT
    category_id,
    'BOOK-002',
    'Basic Mathematics',
    'book',
    95000,
    15,
    5
FROM categories
WHERE category_name = 'Textbooks';

INSERT OR IGNORE INTO products
(category_id, sku, product_name, product_type,
 selling_price_minor, quantity_in_stock, reorder_level)
SELECT
    category_id,
    'STAT-001',
    'Blue Ballpoint Pen',
    'stationery',
    2000,
    100,
    20
FROM categories
WHERE category_name = 'Stationery';

INSERT OR IGNORE INTO products
(category_id, sku, product_name, product_type,
 selling_price_minor, quantity_in_stock, reorder_level)
SELECT
    category_id,
    'SCHOOL-001',
    'A4 Exercise Book',
    'school_supply',
    5000,
    50,
    10
FROM categories
WHERE category_name = 'School Supplies';

-- -----------------------------------------------------
-- 8. SAMPLE SUPPLIER
-- -----------------------------------------------------

INSERT OR IGNORE INTO suppliers
(supplier_name, contact_person, phone, email, address)
VALUES
(
    'Demo Educational Suppliers',
    'Sample Contact',
    '0700000000',
    'demo@example.com',
    'Nairobi, Kenya'
);

-- Default Cashier discount limit is 0%
INSERT OR IGNORE INTO system_settings (setting_id) VALUES (1);

COMMIT;

-- =====================================================
-- END OF SEED DATA
-- =====================================================
