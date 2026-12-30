-- FR-055: requests for above-limit discounts
BEGIN;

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

COMMIT;