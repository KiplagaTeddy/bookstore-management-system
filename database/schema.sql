
-- =====================================================
-- BOOKSTORE MANAGEMENT SYSTEM
-- Database: SQLite
-- File: database/schema.sql
-- =====================================================

PRAGMA foreign_keys = ON;

-- -----------------------------------------------------
-- 1. ACCESS CONTROL
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS roles (
    role_id INTEGER PRIMARY KEY AUTOINCREMENT,
    role_name TEXT NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE IF NOT EXISTS permissions (
    permission_id INTEGER PRIMARY KEY AUTOINCREMENT,
    permission_name TEXT NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL,
    permission_id INTEGER NOT NULL,

    PRIMARY KEY (role_id, permission_id),

    FOREIGN KEY (role_id) REFERENCES roles(role_id),
    FOREIGN KEY (permission_id) REFERENCES permissions(permission_id)
);

CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    role_id INTEGER NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (role_id) REFERENCES roles(role_id)
);

-- -----------------------------------------------------
-- 2. PRODUCTS AND CATEGORIES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS categories (
    category_id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_name TEXT NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE IF NOT EXISTS products (
    product_id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL,
    sku TEXT NOT NULL UNIQUE,
    barcode TEXT,
    product_name TEXT NOT NULL,

    product_type TEXT NOT NULL
        CHECK (product_type IN (
            'book',
            'stationery',
            'school_supply',
            'office_supply'
        )),

    isbn TEXT,
    author TEXT,
    publisher TEXT,

    selling_price_minor INTEGER NOT NULL
        CHECK (selling_price_minor >= 0),

    quantity_in_stock INTEGER NOT NULL DEFAULT 0
        CHECK (quantity_in_stock >= 0),

    reorder_level INTEGER NOT NULL DEFAULT 5
        CHECK (reorder_level >= 0),

    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (category_id) REFERENCES categories(category_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode
ON products(barcode)
WHERE barcode IS NOT NULL;

-- -----------------------------------------------------
-- 3. CUSTOMERS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS customers (
    customer_id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------
-- 4. SALES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS sales (
    sale_id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER,
    cashier_id INTEGER NOT NULL,

    receipt_number TEXT NOT NULL UNIQUE,

    subtotal_minor INTEGER NOT NULL
        CHECK (subtotal_minor >= 0),

    discount_total_minor INTEGER NOT NULL DEFAULT 0
        CHECK (discount_total_minor >= 0),

    total_amount_minor INTEGER NOT NULL
        CHECK (total_amount_minor >= 0),

    sale_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (sale_status IN (
            'pending',
            'completed',
            'cancelled'
        )),

    sale_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (discount_total_minor <= subtotal_minor),
    CHECK (total_amount_minor = subtotal_minor - discount_total_minor),

    FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    FOREIGN KEY (cashier_id) REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS sale_items (
    sale_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,

    quantity INTEGER NOT NULL CHECK (quantity > 0),

    unit_price_minor INTEGER NOT NULL
        CHECK (unit_price_minor >= 0),

    discount_amount_minor INTEGER NOT NULL DEFAULT 0
        CHECK (discount_amount_minor >= 0),

    discount_approved_by INTEGER,
    discount_reason TEXT,
        product_name_snapshot TEXT
        CHECK (product_name_snapshot IS NULL OR
               length(trim(product_name_snapshot)) > 0),
    line_total_minor INTEGER NOT NULL
        CHECK (line_total_minor >= 0),

    CHECK (
        discount_amount_minor <= quantity * unit_price_minor
    ),

    CHECK (
        line_total_minor =
        (quantity * unit_price_minor) - discount_amount_minor
    ),

    FOREIGN KEY (sale_id) REFERENCES sales(sale_id),
    FOREIGN KEY (product_id) REFERENCES products(product_id),
    FOREIGN KEY (discount_approved_by) REFERENCES users(user_id)
);

-- -----------------------------------------------------
-- 5. PAYMENTS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS payments (
    payment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL,

    payment_method TEXT NOT NULL
        CHECK (payment_method IN ('cash', 'mpesa')),

    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),

    payment_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (payment_status IN (
            'pending',
            'successful',
            'failed',
            'reversed'
        )),

    mpesa_reference TEXT,
    provider_transaction_id TEXT,
        cash_received_minor INTEGER
        CHECK (cash_received_minor IS NULL OR
               (payment_method = 'cash' AND cash_received_minor >= amount_minor)),

    payment_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (sale_id) REFERENCES sales(sale_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_mpesa_reference
ON payments(mpesa_reference)
WHERE mpesa_reference IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_provider_transaction
ON payments(provider_transaction_id)
WHERE provider_transaction_id IS NOT NULL;

-- -----------------------------------------------------
-- 6. SUPPLIERS AND PURCHASE ORDERS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS suppliers (
    supplier_id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_name TEXT NOT NULL,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    address TEXT,
    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1))
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    purchase_order_id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER NOT NULL,
    created_by INTEGER NOT NULL,

    order_number TEXT NOT NULL UNIQUE,

    total_amount_minor INTEGER NOT NULL DEFAULT 0
        CHECK (total_amount_minor >= 0),

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'submitted',
            'partially_received',
            'received',
            'cancelled'
        )),

    order_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id),
    FOREIGN KEY (created_by) REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
    purchase_order_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,

    quantity_ordered INTEGER NOT NULL
        CHECK (quantity_ordered > 0),

    unit_cost_minor INTEGER NOT NULL
        CHECK (unit_cost_minor >= 0),

    FOREIGN KEY (purchase_order_id)
        REFERENCES purchase_orders(purchase_order_id),

    FOREIGN KEY (product_id)
        REFERENCES products(product_id),

    UNIQUE (purchase_order_id, product_id)
);

-- -----------------------------------------------------
-- 7. GOODS RECEIPTS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS goods_receipts (
    goods_receipt_id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_order_id INTEGER NOT NULL,
    received_by INTEGER NOT NULL,

    receipt_reference TEXT NOT NULL UNIQUE,

    received_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (purchase_order_id)
        REFERENCES purchase_orders(purchase_order_id),

    FOREIGN KEY (received_by)
        REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS goods_receipt_items (
    goods_receipt_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    goods_receipt_id INTEGER NOT NULL,
    purchase_order_item_id INTEGER NOT NULL,

    quantity_received INTEGER NOT NULL
        CHECK (quantity_received > 0),

    FOREIGN KEY (goods_receipt_id)
        REFERENCES goods_receipts(goods_receipt_id),

    FOREIGN KEY (purchase_order_item_id)
        REFERENCES purchase_order_items(purchase_order_item_id)
);

-- -----------------------------------------------------
-- 8. RETURNS AND REFUNDS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS returns (
    return_id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL,
    processed_by INTEGER NOT NULL,
    approved_by INTEGER,

    return_reference TEXT NOT NULL UNIQUE,

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'approved',
            'rejected',
            'completed'
        )),

    reason TEXT,
    return_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (sale_id) REFERENCES sales(sale_id),
    FOREIGN KEY (processed_by) REFERENCES users(user_id),
    FOREIGN KEY (approved_by) REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS return_items (
    return_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    return_id INTEGER NOT NULL,
    sale_item_id INTEGER NOT NULL,

    quantity_returned INTEGER NOT NULL
        CHECK (quantity_returned > 0),

    restock_approved INTEGER NOT NULL DEFAULT 0
        CHECK (restock_approved IN (0, 1)),

    condition_notes TEXT,

    FOREIGN KEY (return_id) REFERENCES returns(return_id),
    FOREIGN KEY (sale_item_id) REFERENCES sale_items(sale_item_id)
);

CREATE TABLE IF NOT EXISTS refunds (
    refund_id INTEGER PRIMARY KEY AUTOINCREMENT,
    return_id INTEGER NOT NULL,
    recorded_by INTEGER NOT NULL,
    approved_by INTEGER,

    refund_method TEXT NOT NULL
        CHECK (refund_method IN ('cash', 'mpesa')),

    refund_amount_minor INTEGER NOT NULL
        CHECK (refund_amount_minor > 0),

    refund_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (refund_status IN (
            'pending',
            'successful',
            'failed'
        )),

    mpesa_reference TEXT,
    refund_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (return_id) REFERENCES returns(return_id),
    FOREIGN KEY (recorded_by) REFERENCES users(user_id),
    FOREIGN KEY (approved_by) REFERENCES users(user_id)
);

-- -----------------------------------------------------
-- 9. STOCK MOVEMENTS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS stock_movements (
    stock_movement_id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    performed_by INTEGER NOT NULL,

    sale_item_id INTEGER,
    goods_receipt_item_id INTEGER,
    return_item_id INTEGER,

    movement_type TEXT NOT NULL
        CHECK (movement_type IN (
            'initial',
            'sale',
            'purchase',
            'return',
            'adjustment'
        )),

    quantity_change INTEGER NOT NULL
        CHECK (quantity_change != 0),

    reason TEXT,
    movement_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (
        (movement_type = 'sale' AND quantity_change < 0)
        OR (movement_type = 'purchase' AND quantity_change > 0)
        OR (movement_type = 'return' AND quantity_change > 0)
        OR (movement_type = 'initial' AND quantity_change > 0)
        OR (movement_type = 'adjustment')
    ),

    CHECK (
        (sale_item_id IS NOT NULL) +
        (goods_receipt_item_id IS NOT NULL) +
        (return_item_id IS NOT NULL) <= 1
    ),

    FOREIGN KEY (product_id) REFERENCES products(product_id),
    FOREIGN KEY (performed_by) REFERENCES users(user_id),
    FOREIGN KEY (sale_item_id) REFERENCES sale_items(sale_item_id),
    FOREIGN KEY (goods_receipt_item_id)
        REFERENCES goods_receipt_items(goods_receipt_item_id),
    FOREIGN KEY (return_item_id) REFERENCES return_items(return_item_id)
);

-- -----------------------------------------------------
-- 10. AUDIT LOGS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS audit_logs (
    audit_log_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,

    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,

    details TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- -----------------------------------------------------
-- 11. INDEXES
-- -----------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_sales_cashier
ON sales(cashier_id);

CREATE INDEX IF NOT EXISTS idx_sales_date
ON sales(sale_date);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale
ON sale_items(sale_id);

CREATE INDEX IF NOT EXISTS idx_products_category
ON products(category_id);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product
ON stock_movements(product_id);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier
ON purchase_orders(supplier_id);

CREATE INDEX IF NOT EXISTS idx_returns_sale
ON returns(sale_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user
ON audit_logs(user_id);

-- -----------------------------------------------------
-- 12. INITIAL ROLES
-- -----------------------------------------------------

INSERT OR IGNORE INTO roles (role_name, description)
VALUES
    ('Administrator', 'Manages users, permissions and system settings'),
    ('Manager', 'Oversees bookstore operations and approvals'),
    ('Cashier', 'Processes customer sales and payments'),
    ('Inventory Staff', 'Manages products, stock and purchasing');

CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE stock_adjustments (
    adjustment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(product_id),
    quantity_change INTEGER NOT NULL CHECK (quantity_change <> 0),
    reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    requested_by INTEGER NOT NULL REFERENCES users(user_id),
    reviewed_by INTEGER REFERENCES users(user_id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TEXT,
    CHECK (reviewed_by IS NULL OR reviewed_by <> requested_by)
);

CREATE TABLE IF NOT EXISTS system_settings (
    setting_id INTEGER PRIMARY KEY CHECK (setting_id = 1),
    cashier_discount_limit_percent INTEGER NOT NULL DEFAULT 0
        CHECK (typeof(cashier_discount_limit_percent) = 'integer'
               AND cashier_discount_limit_percent BETWEEN 0 AND 100),
    updated_by INTEGER REFERENCES users(user_id),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- FR-055: requests for above-limit discounts

CREATE TABLE discount_requests (
    request_id INTEGER PRIMARY KEY AUTOINCREMENT,
    requested_by INTEGER NOT NULL REFERENCES users(user_id),
    customer_id INTEGER REFERENCES customers(customer_id),
    discount_percent INTEGER NOT NULL
        CHECK (typeof(discount_percent) = 'integer'
               AND discount_percent BETWEEN 1 AND 100),
    reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
    reviewed_by INTEGER REFERENCES users(user_id),
    reviewed_at TEXT,
    expires_at TEXT NOT NULL,
    sale_id INTEGER UNIQUE REFERENCES sales(sale_id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (reviewed_by <> requested_by),
    CHECK ((status = 'pending') = (reviewed_by IS NULL)),
    CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL)),
    CHECK ((status = 'completed') = (sale_id IS NOT NULL))
);

CREATE TABLE discount_request_items (
    request_id INTEGER NOT NULL REFERENCES discount_requests(request_id),
    product_id INTEGER NOT NULL REFERENCES products(product_id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),

    PRIMARY KEY (request_id, product_id)
);

CREATE TRIGGER discount_request_details_locked
BEFORE UPDATE OF requested_by, customer_id, discount_percent, reason, created_at
ON discount_requests
BEGIN
    SELECT RAISE(ABORT, 'Request details cannot be changed');
END;

CREATE TRIGGER discount_request_status_order
BEFORE UPDATE OF status ON discount_requests
WHEN NOT (
    (OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected'))
    OR (OLD.status = 'approved' AND NEW.status = 'completed')
)
BEGIN
    SELECT RAISE(ABORT, 'Invalid status change');
END;

CREATE TRIGGER discount_items_no_late_insert
BEFORE INSERT ON discount_request_items
WHEN (SELECT status FROM discount_requests
      WHERE request_id = NEW.request_id) <> 'pending'
BEGIN
    SELECT RAISE(ABORT, 'The cart cannot be changed');
END;

CREATE TRIGGER discount_items_no_update
BEFORE UPDATE ON discount_request_items
BEGIN
    SELECT RAISE(ABORT, 'The cart cannot be changed');
END;

CREATE TRIGGER discount_items_no_delete
BEFORE DELETE ON discount_request_items
BEGIN
    SELECT RAISE(ABORT, 'The cart cannot be changed');
END;
-- =====================================================
-- END OF SCHEMA
-- =====================================================
