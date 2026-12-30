-- Stores the Cashier discount limit and removes Administrator discount application
BEGIN;

CREATE TABLE IF NOT EXISTS system_settings (
    setting_id INTEGER PRIMARY KEY CHECK (setting_id = 1),
    cashier_discount_limit_percent INTEGER NOT NULL DEFAULT 0
        CHECK (typeof(cashier_discount_limit_percent) = 'integer'
               AND cashier_discount_limit_percent BETWEEN 0 AND 100),
    updated_by INTEGER REFERENCES users(user_id),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO system_settings (setting_id) VALUES (1);

DELETE FROM role_permissions
WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'Administrator')
  AND permission_id = (SELECT permission_id FROM permissions WHERE permission_name = 'discounts.apply');

COMMIT;