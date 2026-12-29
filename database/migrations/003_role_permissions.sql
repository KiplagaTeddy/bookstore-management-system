-- Aligns role permissions with the RBAC decisions
BEGIN;

DELETE FROM role_permissions
WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'Administrator')
  AND permission_id IN (
    SELECT permission_id FROM permissions
    WHERE permission_name IN (
      'sales.create', 'sales.cancel', 'payments.record', 'returns.process',
      'discounts.approve', 'refunds.approve', 'inventory.adjust'
    )
  );

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r, permissions p
WHERE r.role_name = 'Manager' AND p.permission_name = 'inventory.manage';

COMMIT;