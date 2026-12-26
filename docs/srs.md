# Software Requirements Specification (SRS)

## Bookstore Management System (BMS)

**Document version:** 1.1\
**Status:** Baseline for design and implementation\
**Date:** 27 December 2026

------------------------------------------------------------------------

## 1. Introduction

### 1.1 Purpose

This document defines the functional and non-functional requirements for
the Bookstore Management System (BMS). It provides a shared reference
for the project owner, developers, testers, and other stakeholders.

### 1.2 Project scope

The BMS is a web-based application for managing the daily operations of
a single physical bookstore. It will manage books and related products,
stock, sales, payments, customers, suppliers, purchase orders, goods
received, returns, refunds, users, and reports.

The initial release will support one branch. The design should avoid
unnecessary assumptions that would prevent future expansion to multiple
branches, but multi-branch operations are not part of the initial
release.

### 1.3 Intended users

-   **Administrator:** manages users, roles, permissions, and system
    configuration.
-   **Manager:** oversees bookstore operations, approvals, and
    management reports.
-   **Cashier:** processes sales and payments, manages basic customer
    records, and applies permitted discounts.
-   **Inventory Staff:** manages products, stock records, suppliers,
    purchase orders, and goods receipts.
-   **Customer:** may be recorded against a sale but does not need an
    account to purchase.
-   **M-Pesa service:** external payment service used to confirm M-Pesa
    transactions.

### 1.4 Definitions

-   **SKU:** unique internal product code.
-   **Goods receipt:** record confirming that ordered stock has
    physically been received.
-   **Stock movement:** recorded increase or decrease in product
    quantity.
-   **Walk-in customer:** a customer who makes a purchase without
    registering an account.
-   **RBAC:** role-based access control.
-   **M-Pesa reference:** transaction identifier returned by the M-Pesa
    payment process.

------------------------------------------------------------------------

## 2. Overall description

### 2.1 Product perspective

The BMS will use a client-server architecture: - Frontend: React,
TypeScript, and Tailwind CSS. - Backend: Node.js, Express, and
TypeScript. - Database: SQLite for the initial implementation. - API:
REST endpoints exchanging JSON. - Testing: Postman and automated
tests. - Version control: Git and GitHub.

The frontend will communicate with the backend through the REST API. The
backend will validate requests, enforce permissions, apply business
rules, and access the database. The frontend must not connect directly
to the database.

### 2.2 Product functions

The system will provide: 1. User authentication and access control. 2.
User, role, and permission management. 3. Product and category
management. 4. Inventory and stock movement management. 5. Sales
processing and receipt records. 6. Cash and M-Pesa payment recording. 7.
Customer record management, with walk-in sales supported. 8. Discount
application and approval. 9. Supplier management. 10. Purchase order
management and goods receipt recording. 11. Returns and refunds. 12.
Sales, inventory, and purchasing reports. 13. Audit logging.

### 2.3 User characteristics

Users are expected to have basic computer skills and be able to use a
browser-based business application. The interface should use clear
labels, predictable navigation, validation messages, and
role-appropriate functionality.

### 2.4 Operating environment

The application will run in a modern desktop or tablet web browser. The
initial deployment is expected to use a single bookstore's operational
environment. The backend and database must be hosted in an environment
accessible to authorized staff.

### 2.5 Constraints

-   The initial release supports one bookstore branch.
-   The initial database is SQLite.
-   The application uses a REST/JSON API.
-   Payment methods in scope are cash and M-Pesa.
-   Backend authorization is mandatory; hiding a button in the frontend
    is not sufficient security.
-   Monetary values must be stored using integer minor units rather than
    floating-point values.
-   Passwords must never be stored in plain text.
-   M-Pesa payments must not be treated as successful until verified.
-   The system must preserve historical transaction records.

### 2.6 Assumptions and dependencies

-   Staff members will be assigned the appropriate roles by an
    administrator.
-   The bookstore will provide accurate product, opening-stock,
    supplier, and pricing information.
-   M-Pesa confirmation depends on the availability and integration
    requirements of the relevant payment service.
-   Users will have access to a supported browser and the bookstore's
    network.
-   Backups will be stored securely and tested periodically.

------------------------------------------------------------------------

## 3. Functional requirements

Requirements are identified with stable IDs so they can be referenced in
implementation tasks and test cases.

### 3.1 Authentication and account security

-   **FR-001:** The system shall allow registered staff to log in using
    their credentials.
-   **FR-002:** The system shall validate login credentials before
    granting access.
-   **FR-003:** The system shall prevent inactive accounts from logging
    in.
-   **FR-004:** The system shall allow authenticated users to log out.
-   **FR-005:** The system shall store passwords using a secure one-way
    password-hashing algorithm.
-   **FR-006:** The system shall restrict protected pages and API
    operations to authenticated users with the required permissions.

### 3.2 User, role, and permission management

-   **FR-007:** The administrator shall be able to create staff
    accounts.
-   **FR-008:** The administrator shall be able to update staff account
    details.
-   **FR-009:** The administrator shall be able to activate or
    deactivate staff accounts.
-   **FR-010:** The administrator shall be able to assign roles to staff
    accounts.
-   **FR-011:** The system shall enforce role permissions on the backend
    for every protected operation.

### 3.3 Product and category management

-   **FR-012:** Authorized staff shall be able to create product
    categories.
-   **FR-013:** Authorized staff shall be able to update product
    categories.
-   **FR-014:** Authorized staff shall be able to create products.
-   **FR-015:** Authorized staff shall be able to update product
    details, including name, SKU, category, description, and selling
    price.
-   **FR-016:** The system shall assign or record a unique SKU for each
    product.
-   **FR-017:** The system shall support product types including books,
    stationery, school supplies, and office supplies.
-   **FR-018:** The system shall allow authorized staff to search for
    products by name, SKU, or barcode where available.
-   **FR-019:** The system shall allow authorized staff to filter and
    view product lists by category and product type.
-   **FR-020:** The system shall allow authorized staff to deactivate
    products that should no longer be sold.
-   **FR-021:** The system shall prevent deactivated products from being
    added to new sales.
-   **FR-022:** The system shall retain product references required by
    historical sales, purchases, returns, and stock records.

### 3.4 Inventory management

-   **FR-023:** Authorized staff shall be able to view current product
    stock quantities.
-   **FR-024:** The system shall record stock increases and decreases as
    stock movements.
-   **FR-025:** The system shall record the movement type, product,
    quantity, date, responsible user, and relevant source transaction
    where applicable.
-   **FR-026:** The system shall prevent stock quantities from becoming
    negative.
-   **FR-027:** The system shall allow authorized staff to record stock
    adjustments with a reason.
-   **FR-028:** The system shall restrict inventory reports to Managers
    and Administrators.

### 3.5 Sales processing

-   **FR-029:** Cashiers shall be able to create a sale containing one
    or more products.
-   **FR-030:** The system shall calculate line totals, discounts, and
    the sale total.
-   **FR-031:** The system shall check available stock before completing
    a sale.
-   **FR-032:** The system shall prevent a sale from being completed
    when the requested quantity exceeds available stock.
-   **FR-033:** The system shall reduce stock when a sale is
    successfully completed.
-   **FR-034:** The system shall generate a unique transaction reference
    for each sale.
-   **FR-035:** The system shall retain sale details, sale items,
    payment records, and the responsible cashier.

### 3.6 Customer management and walk-in sales

-   **FR-036:** Authorized staff shall be able to create customer
    records.
-   **FR-037:** Authorized staff shall be able to update customer
    records.
-   **FR-038:** Staff shall be able to search for and associate an
    existing customer with a sale.
-   **FR-039:** The system shall allow a sale to be completed without a
    registered customer.

### 3.7 Reports and dashboard

-   **FR-040:** The system shall provide a dashboard appropriate to the
    authenticated user's role.
-   **FR-041:** The system shall provide sales reports for authorized
    users.
-   **FR-042:** The system shall provide inventory reports for Managers
    and Administrators only.
-   **FR-043:** The system shall provide purchasing reports for
    authorized management users.
-   **FR-044:** Reports shall support relevant date-range filtering.
-   **FR-045:** The system shall allow authorized users to export
    supported reports.

### 3.8 Payments

-   **FR-046:** The system shall support cash payments.
-   **FR-047:** The system shall support M-Pesa payments.
-   **FR-048:** The system shall record the payment method, amount,
    status, date, and related sale.
-   **FR-049:** The system shall record an M-Pesa transaction reference
    when supplied.
-   **FR-050:** The system shall verify an M-Pesa transaction before
    marking the payment successful.
-   **FR-051:** The system shall prevent an unverified or failed M-Pesa
    payment from being treated as a successful payment.
-   **FR-052:** The system shall retain payment records for transaction
    history and reporting.

### 3.9 Discounts

-   **FR-053:** Authorized staff shall be able to apply discounts to
    sales within their permitted limits.
-   **FR-054:** The system shall enforce a configurable discount limit
    for Cashiers.
-   **FR-055:** Discounts exceeding the Cashier limit shall require
    Manager approval.
-   **FR-056:** The system shall record the discount amount or rate, the
    user applying it, and the approving Manager where approval is
    required.
-   **FR-057:** The system shall prevent users without the required
    permission from applying or approving discounts.

### 3.10 Suppliers

-   **FR-059:** Authorized staff shall be able to create supplier
    records.
-   **FR-060:** Authorized staff shall be able to update supplier
    records.
-   **FR-061:** Authorized staff shall be able to view and search
    supplier records.
-   **FR-062:** The system shall retain supplier references associated
    with purchase orders and purchasing history.

### 3.11 Purchase orders and goods receipts

-   **FR-063:** Authorized staff shall be able to create purchase orders
    for a supplier.
-   **FR-064:** A purchase order shall contain one or more products and
    their ordered quantities and costs.
-   **FR-065:** Authorized staff shall be able to update a purchase
    order before it is finalized or submitted.
-   **FR-066:** The system shall track purchase order status, including
    draft, submitted, partially received, received, and cancelled.
-   **FR-067:** Authorized staff shall be able to record goods received
    against a purchase order.
-   **FR-068:** The system shall support partial deliveries against a
    purchase order.
-   **FR-069:** The system shall increase stock only for quantities
    confirmed as received.

### 3.12 Returns and refunds

-   **FR-070:** Cashiers shall be able to initiate a return against a
    completed sale.
-   **FR-071:** The system shall record the returned products and
    quantities.
-   **FR-072:** The system shall require returned items to be inspected
    before they are added back to sellable stock.
-   **FR-073:** A Manager shall approve or reject a return requiring a
    refund.
-   **FR-074:** Only a Manager or Administrator with the required
    permission shall approve a refund.
-   **FR-075:** The system shall record refund amount, method, status,
    approver, and related return and sale.
-   **FR-076:** The system shall update stock only when the returned
    item is approved for restocking and the return workflow is
    completed.

### 3.13 Additional transaction and audit requirements

-   **FR-058:** The system shall support walk-in sales without requiring
    customer registration.
-   **FR-077:** The system shall maintain an audit log for sensitive
    operations, including user and permission changes, stock
    adjustments, discount approvals, refunds, and relevant transaction
    status changes.
-   **FR-078:** The system shall record the user responsible for each
    audited action, the action performed, and its date and time.
-   **FR-079:** Authorized users shall be able to view relevant audit
    records according to their permissions.

------------------------------------------------------------------------

## 4. User roles and access control

The following is the initial permission baseline. All permissions must
be checked by the backend.

  -----------------------------------------------------------------------------
  Function        Administrator   Manager         Cashier        Inventory
                                                                 Staff
  --------------- --------------- --------------- -------------- --------------
  Manage users    Yes             No              No             No
  and roles                                                      

  Manage system   Yes             No              No             No
  configuration                                                  

  Manage products Yes             Yes, as         No             Yes
  and categories                  authorized                     

  View current    Yes             Yes             Sale-related   Yes
  stock                                           availability   

  Adjust stock    Yes             Yes, with       No             Authorized
                                  authorization                  workflow

  View inventory  Yes             Yes             No             No
  reports                                                        

  Process sales   Yes, if         Yes             Yes            No
                  assigned                                       

  Record payments Yes, if         Yes             Yes            No
                  assigned                                       

  Apply permitted Yes             Yes             Limited        No
  discounts                                                      

  Approve         Yes             Yes             No             No
  exceptional                                                    
  discounts                                                      

  Manage customer Yes             Yes             Yes            No
  records                                                        

  Manage          Yes             Yes             No             Yes
  suppliers and                                                  
  purchase orders                                                

  Record goods    Yes             Yes             No             Yes
  receipts                                                       

  Initiate        Yes, if         Yes             Yes            No
  returns         assigned                                       

  Approve refunds Yes             Yes             No             No

  View sales      Yes             Yes             No, unless     No
  reports                                         separately     
                                                  authorized     

  View purchasing Yes             Yes             No             No
  reports                                                        

  View audit      Yes             Authorized      No             No
  records                                                        
  -----------------------------------------------------------------------------

A role may be granted additional permissions by an Administrator where
the business requires it. The system must not infer authorization merely
because a user can see a frontend control.

------------------------------------------------------------------------

## 5. Business rules

-   **BR-001:** Every product must have a unique SKU.
-   **BR-002:** Product stock quantity must never be negative.
-   **BR-003:** A sale must not be completed if available stock is
    insufficient.
-   **BR-004:** Every sale must have a unique transaction reference.
-   **BR-005:** Deactivated products must not be available for new
    sales.
-   **BR-006:** Stock changes must be traceable through stock movement
    records.
-   **BR-007:** Only authorized users may perform stock adjustments, and
    each adjustment must have a recorded reason.
-   **BR-008:** A refund must be linked to an existing completed sale
    and an approved return.
-   **BR-009:** Refund approval is restricted to a Manager or an
    Administrator with the required permission.
-   **BR-010:** Inventory reports are restricted to Managers and
    Administrators.
-   **BR-011:** Cashiers may apply discounts only within the configured
    limit. Discounts above that limit require Manager approval.
-   **BR-012:** M-Pesa payments must be verified before being marked
    successful.
-   **BR-013:** A purchase order must reference a valid supplier.
-   **BR-014:** Stock must increase only after goods have been confirmed
    as received.
-   **BR-015:** A return must be inspected before returned goods are
    added back to sellable stock.
-   **BR-016:** Customer registration is optional; walk-in sales are
    permitted.
-   **BR-017:** Historical sales, payments, purchases, returns, refunds,
    and stock movements must be retained for audit and reporting.
-   **BR-018:** Sensitive operations must be recorded in the audit log.

------------------------------------------------------------------------

## 6. Non-functional requirements

-   **NFR-001 Security:** The system shall hash passwords securely and
    shall not store plain-text passwords.
-   **NFR-002 Authorization:** The backend shall enforce role-based
    permissions for all protected operations.
-   **NFR-003 Data integrity:** Related transaction operations,
    including sale completion and stock updates, shall be performed
    atomically so partial failures do not leave inconsistent records.
-   **NFR-004 Validation:** The system shall validate user input on the
    backend and provide clear, useful validation errors.
-   **NFR-005 Performance:** Common product searches and routine sales
    operations should respond within an acceptable time under the
    expected workload of a single bookstore.
-   **NFR-006 Usability:** The interface shall be clear and consistent
    for staff with basic computer skills.
-   **NFR-007 Responsiveness:** The interface shall support common
    desktop and tablet screen sizes.
-   **NFR-008 Reliability and recovery:** The database shall be backed
    up regularly, and the project shall document a recovery procedure.
-   **NFR-009 Maintainability:** The codebase shall use a clear
    separation between frontend, backend, business logic, and database
    access.
-   **NFR-010 Compatibility:** The application shall operate in current
    mainstream browsers.
-   **NFR-011 Auditability:** Important business actions shall be
    traceable to an authenticated user and timestamp.
-   **NFR-012 Extensibility:** The design should allow future expansion,
    including possible multi-branch support, without making multi-branch
    functionality a requirement of the initial release.
-   **NFR-013 Financial accuracy:** Monetary values shall use integer
    minor units or another exact decimal representation; floating-point
    arithmetic shall not be used for financial calculations.
-   **NFR-014 Privacy:** Customer and staff information shall be
    accessible only to users with a legitimate business permission.

------------------------------------------------------------------------

## 7. Data requirements

The initial database design is expected to include the following core
entities:

-   Roles, permissions, role-permission assignments, and users.
-   Categories and products.
-   Customers.
-   Sales, sale items, and payments.
-   Suppliers and purchase orders.
-   Purchase order items, goods receipts, and goods receipt items.
-   Returns, return items, and refunds.
-   Stock movements.
-   Audit logs.

### 7.1 Data integrity expectations

-   Primary keys shall uniquely identify records.
-   Foreign keys shall preserve valid relationships.
-   SKU and transaction references shall be unique where required.
-   Quantities and monetary values shall be validated.
-   Transactional records should generally be retained rather than
    physically deleted.
-   Deactivation or status changes should be used where historical
    references must remain valid.
-   Stock updates and corresponding stock movement records must be
    committed together.

### 7.2 Financial data

The system shall store money in integer minor units. For example, KSh
1,500.00 shall be represented as 150000 minor units. Display formatting
shall convert the stored value into a readable KSh amount.

------------------------------------------------------------------------

## 8. External interface requirements

### 8.1 User interface

The user interface shall provide role-appropriate navigation and screens
for authentication, dashboard, products, inventory, sales, payments,
customers, suppliers, purchase orders, goods receipts, returns, refunds,
and reports.

### 8.2 Software interface

The frontend shall communicate with the backend through REST endpoints
using JSON. The backend shall own business rules, authorization,
validation, and database operations.

### 8.3 Payment interface

The M-Pesa integration shall support the required payment initiation and
transaction verification workflow. The exact integration method and
credentials depend on the payment provider's approved API and deployment
arrangements. Secrets shall be stored outside source control.

------------------------------------------------------------------------

## 9. Acceptance criteria

The initial release will be considered ready for demonstration when the
following can be shown:

1.  Authorized staff can log in, and inactive or unauthorized users are
    blocked.
2.  Backend permission checks prevent users from performing restricted
    actions.
3.  Authorized staff can create, update, search, and deactivate
    products.
4.  The system blocks sales when stock is insufficient.
5.  A completed sale records its items and payment and updates stock
    consistently.
6.  Cash payments can be recorded.
7.  M-Pesa payments remain pending until verified.
8.  Cashier discounts within the configured limit work, while discounts
    above the limit require Manager approval.
9.  Customer registration is optional during sales.
10. Authorized staff can create supplier records and purchase orders.
11. Goods receipts support partial deliveries and update stock only for
    confirmed quantities.
12. Returns are linked to completed sales and follow the approval and
    inspection workflow.
13. Refund approval is restricted to authorized Managers or
    Administrators.
14. Inventory reports are unavailable to Cashiers and Inventory Staff.
15. Important sensitive actions appear in the audit log.
16. Automated tests cover the main successful and rejected workflows.

------------------------------------------------------------------------

## 10. Out of scope for the initial release

The following are not required for the first release unless formally
approved through a requirements change: - Multi-branch stock transfers
and branch-specific reporting. - A customer-facing online bookstore or
e-commerce checkout. - Customer self-service accounts and loyalty
programmes. - Supplier portals. - Payroll, accounting, and full
financial management. - Automated integration with multiple payment
providers beyond the agreed cash and M-Pesa workflows. - Native Android
or iOS applications.

------------------------------------------------------------------------

## 11. Requirements change management

Any change to this SRS shall be reviewed before implementation. A change
should identify: 1. The requirement being added, changed, or removed. 2.
The business reason. 3. The effect on roles, workflows, database design,
API design, and tests. 4. Whether the change affects the project
schedule or scope.

The approved SRS version shall remain the baseline for implementation
until a newer version is accepted.

------------------------------------------------------------------------

## 12. Approval

  Role                      Name             Approval
  ------------------------- ---------------- ----------
  Project owner             Ted              Pending
  Business representative   To be assigned   Pending
  Technical reviewer        To be assigned   Pending

**End of document**
