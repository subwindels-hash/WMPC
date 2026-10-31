-- ============================================================
-- WMPC Omnichannel POS & Retail Management (2026-10-31)
--
-- Additive and idempotent. No existing product, order, vendor,
-- customer or warehouse row is rewritten. Every new column is
-- nullable or defaulted and every new table starts empty.
--
-- Adds the location-level authoritative inventory layer that
-- connects physical supermarket branches and POS terminals to
-- the WMPC online marketplace (one catalogue, one inventory).
-- ============================================================

-- ---------- 1. RoleName: CASHIER ----------
-- ADD VALUE cannot be used in the same transaction it is added in;
-- no statement below references the new value.
ALTER TYPE "RoleName" ADD VALUE IF NOT EXISTS 'CASHIER';

-- ---------- 2. Retail stores ----------
CREATE TABLE IF NOT EXISTS "retail_stores" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "logo_url" TEXT,
  "cover_image_url" TEXT,
  "manager_user_id" INTEGER,
  "contact_email" TEXT,
  "contact_phone" TEXT,
  "country" TEXT NOT NULL DEFAULT 'NG',
  "state" TEXT,
  "city" TEXT,
  "address" TEXT,
  "latitude" DECIMAL(10,7),
  "longitude" DECIMAL(10,7),
  "operating_hours" JSONB NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "pos_enabled" BOOLEAN NOT NULL DEFAULT true,
  "allow_pickup" BOOLEAN NOT NULL DEFAULT true,
  "allow_delivery" BOOLEAN NOT NULL DEFAULT true,
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_stores_vendor_id_code_key"
  ON "retail_stores" ("vendor_id", "code");
CREATE INDEX IF NOT EXISTS "retail_stores_vendor_id_idx" ON "retail_stores" ("vendor_id");
CREATE INDEX IF NOT EXISTS "retail_stores_status_idx" ON "retail_stores" ("status");
CREATE INDEX IF NOT EXISTS "retail_stores_tenant_id_idx" ON "retail_stores" ("tenant_id");
CREATE INDEX IF NOT EXISTS "retail_stores_demo_batch_id_idx" ON "retail_stores" ("demo_batch_id");

-- ---------- 3. Store branches (stock locations) ----------
CREATE TABLE IF NOT EXISTS "retail_branches" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "store_id" INTEGER NOT NULL REFERENCES "retail_stores"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "manager_user_id" INTEGER,
  "contact_email" TEXT,
  "contact_phone" TEXT,
  "country" TEXT NOT NULL DEFAULT 'NG',
  "state" TEXT,
  "city" TEXT,
  "address" TEXT,
  "latitude" DECIMAL(10,7),
  "longitude" DECIMAL(10,7),
  "operating_hours" JSONB NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  -- A branch flagged online_fulfilment is eligible to fulfil online orders.
  "online_fulfilment" BOOLEAN NOT NULL DEFAULT true,
  "pickup_enabled" BOOLEAN NOT NULL DEFAULT true,
  "stockroom" BOOLEAN NOT NULL DEFAULT false,
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_branches_store_id_code_key"
  ON "retail_branches" ("store_id", "code");
CREATE INDEX IF NOT EXISTS "retail_branches_store_id_idx" ON "retail_branches" ("store_id");
CREATE INDEX IF NOT EXISTS "retail_branches_status_idx" ON "retail_branches" ("status");
CREATE INDEX IF NOT EXISTS "retail_branches_online_fulfilment_idx" ON "retail_branches" ("online_fulfilment");
CREATE INDEX IF NOT EXISTS "retail_branches_tenant_id_idx" ON "retail_branches" ("tenant_id");
CREATE INDEX IF NOT EXISTS "retail_branches_demo_batch_id_idx" ON "retail_branches" ("demo_batch_id");

-- ---------- 4. POS terminals ----------
CREATE TABLE IF NOT EXISTS "pos_terminals" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "store_id" INTEGER NOT NULL REFERENCES "retail_stores"("id") ON DELETE CASCADE,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  -- One-time registration secret (hashed). Used by the offline sync client.
  "device_token_hash" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "app_version" TEXT,
  "last_seen_at" TIMESTAMP(3),
  "enable_offline" BOOLEAN NOT NULL DEFAULT true,
  -- Hard cap on queued offline sale value; beyond this the POS must go online.
  "offline_credit_limit" INTEGER NOT NULL DEFAULT 50,
  "registered_by" INTEGER,
  "revoked_at" TIMESTAMP(3),
  "revoked_by" INTEGER,
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "pos_terminals_code_key" ON "pos_terminals" ("code");
CREATE INDEX IF NOT EXISTS "pos_terminals_store_id_idx" ON "pos_terminals" ("store_id");
CREATE INDEX IF NOT EXISTS "pos_terminals_branch_id_idx" ON "pos_terminals" ("branch_id");
CREATE INDEX IF NOT EXISTS "pos_terminals_status_idx" ON "pos_terminals" ("status");
CREATE INDEX IF NOT EXISTS "pos_terminals_tenant_id_idx" ON "pos_terminals" ("tenant_id");
CREATE INDEX IF NOT EXISTS "pos_terminals_demo_batch_id_idx" ON "pos_terminals" ("demo_batch_id");

-- ---------- 5. Cashier profiles ----------
CREATE TABLE IF NOT EXISTS "cashier_profiles" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "store_id" INTEGER NOT NULL REFERENCES "retail_stores"("id") ON DELETE CASCADE,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE CASCADE,
  "terminal_id" INTEGER REFERENCES "pos_terminals"("id") ON DELETE SET NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  -- Optional quick PIN hash for fast terminal unlock (never the account password).
  "pin_hash" TEXT,
  "permission_level" TEXT NOT NULL DEFAULT 'CASHIER',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "cashier_profiles_user_id_key" ON "cashier_profiles" ("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "cashier_profiles_code_key" ON "cashier_profiles" ("code");
CREATE INDEX IF NOT EXISTS "cashier_profiles_store_id_idx" ON "cashier_profiles" ("store_id");
CREATE INDEX IF NOT EXISTS "cashier_profiles_branch_id_idx" ON "cashier_profiles" ("branch_id");
CREATE INDEX IF NOT EXISTS "cashier_profiles_status_idx" ON "cashier_profiles" ("status");
CREATE INDEX IF NOT EXISTS "cashier_profiles_tenant_id_idx" ON "cashier_profiles" ("tenant_id");

-- ---------- 6. Shifts + cash ledger ----------
CREATE TABLE IF NOT EXISTS "pos_shifts" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "cashier_id" INTEGER NOT NULL REFERENCES "cashier_profiles"("id") ON DELETE CASCADE,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE CASCADE,
  "terminal_id" INTEGER REFERENCES "pos_terminals"("id") ON DELETE SET NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "opening_float" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "expected_closing" DECIMAL(12,2),
  "actual_closing" DECIMAL(12,2),
  "difference" DECIMAL(12,2),
  "closed_at" TIMESTAMP(3),
  "closed_by" INTEGER,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "pos_shifts_cashier_id_idx" ON "pos_shifts" ("cashier_id");
CREATE INDEX IF NOT EXISTS "pos_shifts_branch_id_status_idx" ON "pos_shifts" ("branch_id", "status");
CREATE INDEX IF NOT EXISTS "pos_shifts_status_idx" ON "pos_shifts" ("status");
CREATE INDEX IF NOT EXISTS "pos_shifts_tenant_id_idx" ON "pos_shifts" ("tenant_id");

CREATE TABLE IF NOT EXISTS "pos_cash_movements" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "shift_id" INTEGER REFERENCES "pos_shifts"("id") ON DELETE SET NULL,
  "transaction_id" INTEGER,
  "type" TEXT NOT NULL,
  -- OPENING_FLOAT | SALE | REFUND | WITHDRAWAL | CLOSING | VARIANCE
  "amount" DECIMAL(12,2) NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'CASH',
  "reason" TEXT,
  "authorized_by" INTEGER,
  "actor_user_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "pos_cash_movements_shift_id_idx" ON "pos_cash_movements" ("shift_id");
CREATE INDEX IF NOT EXISTS "pos_cash_movements_transaction_id_idx" ON "pos_cash_movements" ("transaction_id");
CREATE INDEX IF NOT EXISTS "pos_cash_movements_type_idx" ON "pos_cash_movements" ("type");
CREATE INDEX IF NOT EXISTS "pos_cash_movements_tenant_id_idx" ON "pos_cash_movements" ("tenant_id");

-- ---------- 7. Location inventory (authoritative per-branch stock) ----------
CREATE TABLE IF NOT EXISTS "location_inventory" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE CASCADE,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "on_hand" INTEGER NOT NULL DEFAULT 0,
  "reserved" INTEGER NOT NULL DEFAULT 0,
  "damaged" INTEGER NOT NULL DEFAULT 0,
  "incoming" INTEGER NOT NULL DEFAULT 0,
  "cost_price" DECIMAL(12,2),
  "low_stock_threshold" INTEGER NOT NULL DEFAULT 5,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "location_inventory_branch_id_product_id_key"
  ON "location_inventory" ("branch_id", "product_id");
CREATE INDEX IF NOT EXISTS "location_inventory_product_id_idx" ON "location_inventory" ("product_id");
CREATE INDEX IF NOT EXISTS "location_inventory_branch_id_idx" ON "location_inventory" ("branch_id");
CREATE INDEX IF NOT EXISTS "location_inventory_tenant_id_idx" ON "location_inventory" ("tenant_id");

-- ---------- 8. Location inventory movement ledger ----------
CREATE TABLE IF NOT EXISTS "location_inventory_movements" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE CASCADE,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "movement_type" TEXT NOT NULL,
  -- INITIAL_STOCK | PURCHASE_RECEIVED | POS_SALE | ONLINE_SALE | RESERVATION |
  -- RESERVATION_RELEASE | CUSTOMER_RETURN | SUPPLIER_RETURN | DAMAGED |
  -- ADJUSTMENT | TRANSFER_OUT | TRANSFER_IN | EXPIRED | CORRECTION
  "quantity" INTEGER NOT NULL,
  "quantity_before" INTEGER NOT NULL,
  "quantity_after" INTEGER NOT NULL,
  "field" TEXT NOT NULL DEFAULT 'on_hand',
  "reference_type" TEXT,
  "reference_id" INTEGER,
  "actor_user_id" INTEGER,
  "reason" TEXT,
  "audit_ref" TEXT NOT NULL,
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "location_inventory_movements_branch_id_product_id_idx"
  ON "location_inventory_movements" ("branch_id", "product_id", "created_at");
CREATE INDEX IF NOT EXISTS "location_inventory_movements_product_id_idx"
  ON "location_inventory_movements" ("product_id");
CREATE INDEX IF NOT EXISTS "location_inventory_movements_movement_type_idx"
  ON "location_inventory_movements" ("movement_type");
CREATE INDEX IF NOT EXISTS "location_inventory_movements_reference_idx"
  ON "location_inventory_movements" ("reference_type", "reference_id");
CREATE INDEX IF NOT EXISTS "location_inventory_movements_audit_ref_idx"
  ON "location_inventory_movements" ("audit_ref");
CREATE INDEX IF NOT EXISTS "location_inventory_movements_tenant_id_idx"
  ON "location_inventory_movements" ("tenant_id");
CREATE INDEX IF NOT EXISTS "location_inventory_movements_demo_batch_id_idx"
  ON "location_inventory_movements" ("demo_batch_id");

-- ---------- 9. Stock reservations (online checkout holds) ----------
CREATE TABLE IF NOT EXISTS "stock_reservations" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE CASCADE,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "order_id" INTEGER,
  "pos_transaction_id" INTEGER,
  "quantity" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RESERVED',
  -- RESERVED | COMMITTED | RELEASED | EXPIRED
  "expires_at" TIMESTAMP(3),
  "released_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "stock_reservations_order_id_idx" ON "stock_reservations" ("order_id");
CREATE INDEX IF NOT EXISTS "stock_reservations_status_idx" ON "stock_reservations" ("status");
CREATE INDEX IF NOT EXISTS "stock_reservations_branch_id_product_id_idx"
  ON "stock_reservations" ("branch_id", "product_id", "status");
CREATE INDEX IF NOT EXISTS "stock_reservations_expires_at_idx" ON "stock_reservations" ("expires_at");
CREATE INDEX IF NOT EXISTS "stock_reservations_tenant_id_idx" ON "stock_reservations" ("tenant_id");

-- ---------- 10. POS transactions ----------
CREATE TABLE IF NOT EXISTS "pos_transactions" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "transaction_number" TEXT NOT NULL,
  -- Client-supplied UUID: offline queue replay + online double-tap guard.
  "idempotency_key" TEXT NOT NULL,
  "store_id" INTEGER NOT NULL REFERENCES "retail_stores"("id") ON DELETE RESTRICT,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE RESTRICT,
  "terminal_id" INTEGER NOT NULL REFERENCES "pos_terminals"("id") ON DELETE RESTRICT,
  "cashier_id" INTEGER NOT NULL REFERENCES "cashier_profiles"("id") ON DELETE RESTRICT,
  "shift_id" INTEGER REFERENCES "pos_shifts"("id") ON DELETE SET NULL,
  "customer_user_id" INTEGER,
  "order_id" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  -- COMPLETED | REFUNDED | PARTIALLY_REFUNDED | CANCELLED | OFFLINE_PENDING | NEEDS_REVIEW
  "offline" BOOLEAN NOT NULL DEFAULT false,
  "synced_at" TIMESTAMP(3),
  "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "discount_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tax_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "amount_paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "change_given" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "receipt_payload" JSONB NOT NULL DEFAULT '{}',
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "pos_transactions_transaction_number_key"
  ON "pos_transactions" ("transaction_number");
CREATE UNIQUE INDEX IF NOT EXISTS "pos_transactions_idempotency_key"
  ON "pos_transactions" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "pos_transactions_branch_id_created_at_idx"
  ON "pos_transactions" ("branch_id", "created_at");
CREATE INDEX IF NOT EXISTS "pos_transactions_terminal_id_idx" ON "pos_transactions" ("terminal_id");
CREATE INDEX IF NOT EXISTS "pos_transactions_cashier_id_idx" ON "pos_transactions" ("cashier_id");
CREATE INDEX IF NOT EXISTS "pos_transactions_shift_id_idx" ON "pos_transactions" ("shift_id");
CREATE INDEX IF NOT EXISTS "pos_transactions_status_idx" ON "pos_transactions" ("status");
CREATE INDEX IF NOT EXISTS "pos_transactions_order_id_idx" ON "pos_transactions" ("order_id");
CREATE INDEX IF NOT EXISTS "pos_transactions_tenant_id_idx" ON "pos_transactions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "pos_transactions_demo_batch_id_idx" ON "pos_transactions" ("demo_batch_id");

CREATE TABLE IF NOT EXISTS "pos_transaction_items" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "transaction_id" INTEGER NOT NULL REFERENCES "pos_transactions"("id") ON DELETE CASCADE,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "product_name" TEXT NOT NULL,
  "sku" TEXT,
  "barcode" TEXT,
  "quantity" INTEGER NOT NULL,
  "unit_price" DECIMAL(12,2) NOT NULL,
  "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tax" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "returned_quantity" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "pos_transaction_items_transaction_id_idx" ON "pos_transaction_items" ("transaction_id");
CREATE INDEX IF NOT EXISTS "pos_transaction_items_product_id_idx" ON "pos_transaction_items" ("product_id");
CREATE INDEX IF NOT EXISTS "pos_transaction_items_tenant_id_idx" ON "pos_transaction_items" ("tenant_id");

CREATE TABLE IF NOT EXISTS "pos_payments" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "transaction_id" INTEGER NOT NULL REFERENCES "pos_transactions"("id") ON DELETE CASCADE,
  "method" TEXT NOT NULL,
  -- CASH | CARD | BANK_TRANSFER | WALLET | OTHER
  "amount" DECIMAL(12,2) NOT NULL,
  "reference" TEXT,
  "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
  -- CONFIRMED | PENDING | FAILED
  "confirmed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "pos_payments_transaction_id_idx" ON "pos_payments" ("transaction_id");
CREATE INDEX IF NOT EXISTS "pos_payments_status_idx" ON "pos_payments" ("status");
CREATE INDEX IF NOT EXISTS "pos_payments_method_idx" ON "pos_payments" ("method");
CREATE INDEX IF NOT EXISTS "pos_payments_tenant_id_idx" ON "pos_payments" ("tenant_id");

-- ---------- 11. Retail suppliers & purchase orders ----------
CREATE TABLE IF NOT EXISTS "retail_suppliers" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "contact_name" TEXT,
  "contact_email" TEXT,
  "contact_phone" TEXT,
  "address" TEXT,
  "country" TEXT DEFAULT 'NG',
  "payment_terms" TEXT DEFAULT 'NET_30',
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_suppliers_vendor_id_code_key"
  ON "retail_suppliers" ("vendor_id", "code");
CREATE INDEX IF NOT EXISTS "retail_suppliers_vendor_id_idx" ON "retail_suppliers" ("vendor_id");
CREATE INDEX IF NOT EXISTS "retail_suppliers_status_idx" ON "retail_suppliers" ("status");
CREATE INDEX IF NOT EXISTS "retail_suppliers_tenant_id_idx" ON "retail_suppliers" ("tenant_id");
CREATE INDEX IF NOT EXISTS "retail_suppliers_demo_batch_id_idx" ON "retail_suppliers" ("demo_batch_id");

CREATE TABLE IF NOT EXISTS "retail_purchase_orders" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "po_number" TEXT NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "supplier_id" INTEGER NOT NULL REFERENCES "retail_suppliers"("id") ON DELETE RESTRICT,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE RESTRICT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  -- DRAFT | SUBMITTED | APPROVED | PARTIALLY_RECEIVED | RECEIVED | CANCELLED
  "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tax_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "notes" TEXT,
  "expected_at" TIMESTAMP(3),
  "submitted_at" TIMESTAMP(3),
  "approved_at" TIMESTAMP(3),
  "received_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "created_by" INTEGER,
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_purchase_orders_po_number_key"
  ON "retail_purchase_orders" ("po_number");
CREATE INDEX IF NOT EXISTS "retail_purchase_orders_vendor_id_status_idx"
  ON "retail_purchase_orders" ("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "retail_purchase_orders_supplier_id_idx"
  ON "retail_purchase_orders" ("supplier_id");
CREATE INDEX IF NOT EXISTS "retail_purchase_orders_branch_id_idx"
  ON "retail_purchase_orders" ("branch_id");
CREATE INDEX IF NOT EXISTS "retail_purchase_orders_tenant_id_idx" ON "retail_purchase_orders" ("tenant_id");
CREATE INDEX IF NOT EXISTS "retail_purchase_orders_demo_batch_id_idx" ON "retail_purchase_orders" ("demo_batch_id");

CREATE TABLE IF NOT EXISTS "retail_purchase_order_items" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "purchase_order_id" INTEGER NOT NULL REFERENCES "retail_purchase_orders"("id") ON DELETE CASCADE,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "product_name" TEXT NOT NULL,
  "quantity_ordered" INTEGER NOT NULL,
  "quantity_received" INTEGER NOT NULL DEFAULT 0,
  "unit_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tax" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "retail_purchase_order_items_purchase_order_id_idx"
  ON "retail_purchase_order_items" ("purchase_order_id");
CREATE INDEX IF NOT EXISTS "retail_purchase_order_items_product_id_idx"
  ON "retail_purchase_order_items" ("product_id");
CREATE INDEX IF NOT EXISTS "retail_purchase_order_items_tenant_id_idx"
  ON "retail_purchase_order_items" ("tenant_id");

-- ---------- 12. Branch stock transfers ----------
CREATE TABLE IF NOT EXISTS "stock_transfers" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "transfer_number" TEXT NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "from_branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE RESTRICT,
  "to_branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE RESTRICT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  -- PENDING | APPROVED | IN_TRANSIT | RECEIVED | PARTIALLY_RECEIVED | CANCELLED
  "initiated_by" INTEGER,
  "approved_by" INTEGER,
  "approved_at" TIMESTAMP(3),
  "dispatched_at" TIMESTAMP(3),
  "received_at" TIMESTAMP(3),
  "notes" TEXT,
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "stock_transfers_transfer_number_key"
  ON "stock_transfers" ("transfer_number");
CREATE INDEX IF NOT EXISTS "stock_transfers_vendor_id_status_idx"
  ON "stock_transfers" ("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "stock_transfers_from_branch_id_idx" ON "stock_transfers" ("from_branch_id");
CREATE INDEX IF NOT EXISTS "stock_transfers_to_branch_id_idx" ON "stock_transfers" ("to_branch_id");
CREATE INDEX IF NOT EXISTS "stock_transfers_tenant_id_idx" ON "stock_transfers" ("tenant_id");
CREATE INDEX IF NOT EXISTS "stock_transfers_demo_batch_id_idx" ON "stock_transfers" ("demo_batch_id");

CREATE TABLE IF NOT EXISTS "stock_transfer_items" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "transfer_id" INTEGER NOT NULL REFERENCES "stock_transfers"("id") ON DELETE CASCADE,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "product_name" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "quantity_received" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "stock_transfer_items_transfer_id_idx" ON "stock_transfer_items" ("transfer_id");
CREATE INDEX IF NOT EXISTS "stock_transfer_items_product_id_idx" ON "stock_transfer_items" ("product_id");
CREATE INDEX IF NOT EXISTS "stock_transfer_items_tenant_id_idx" ON "stock_transfer_items" ("tenant_id");

-- ---------- 13. Unified retail returns & refunds ----------
CREATE TABLE IF NOT EXISTS "retail_returns" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "return_number" TEXT NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "branch_id" INTEGER NOT NULL REFERENCES "retail_branches"("id") ON DELETE RESTRICT,
  "pos_transaction_id" INTEGER REFERENCES "pos_transactions"("id") ON DELETE SET NULL,
  "order_id" INTEGER,
  "requested_by" INTEGER,
  "type" TEXT NOT NULL DEFAULT 'RETURN',
  -- RETURN | EXCHANGE
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  -- REQUESTED | APPROVED | REJECTED | INSPECTED | RESTOCKED | REFUNDED | EXCHANGED
  "inspection_notes" TEXT,
  "resalable" BOOLEAN,
  "refund_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "refund_method" TEXT,
  "approved_by" INTEGER,
  "approved_at" TIMESTAMP(3),
  "refunded_at" TIMESTAMP(3),
  "audit_history" JSONB NOT NULL DEFAULT '[]',
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_returns_return_number_key" ON "retail_returns" ("return_number");
CREATE INDEX IF NOT EXISTS "retail_returns_pos_transaction_id_idx" ON "retail_returns" ("pos_transaction_id");
CREATE INDEX IF NOT EXISTS "retail_returns_order_id_idx" ON "retail_returns" ("order_id");
CREATE INDEX IF NOT EXISTS "retail_returns_vendor_id_status_idx" ON "retail_returns" ("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "retail_returns_branch_id_idx" ON "retail_returns" ("branch_id");
CREATE INDEX IF NOT EXISTS "retail_returns_tenant_id_idx" ON "retail_returns" ("tenant_id");
CREATE INDEX IF NOT EXISTS "retail_returns_demo_batch_id_idx" ON "retail_returns" ("demo_batch_id");

CREATE TABLE IF NOT EXISTS "retail_return_items" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "return_id" INTEGER NOT NULL REFERENCES "retail_returns"("id") ON DELETE CASCADE,
  "pos_transaction_item_id" INTEGER REFERENCES "pos_transaction_items"("id") ON DELETE SET NULL,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT,
  "product_name" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "restocked" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "retail_return_items_return_id_idx" ON "retail_return_items" ("return_id");
CREATE INDEX IF NOT EXISTS "retail_return_items_product_id_idx" ON "retail_return_items" ("product_id");
CREATE INDEX IF NOT EXISTS "retail_return_items_tenant_id_idx" ON "retail_return_items" ("tenant_id");

CREATE TABLE IF NOT EXISTS "retail_refunds" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "refund_number" TEXT NOT NULL,
  "return_id" INTEGER REFERENCES "retail_returns"("id") ON DELETE SET NULL,
  "pos_transaction_id" INTEGER REFERENCES "pos_transactions"("id") ON DELETE SET NULL,
  "order_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "branch_id" INTEGER,
  "method" TEXT NOT NULL DEFAULT 'CASH',
  -- CASH | CARD | BANK_TRANSFER | WALLET | GIFT_CARD
  "amount" DECIMAL(12,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  -- PENDING | CONFIRMED | FAILED
  "provider_reference" TEXT,
  "confirmed_at" TIMESTAMP(3),
  "processed_by" INTEGER,
  "notes" TEXT,
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "demo_batch_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "retail_refunds_refund_number_key" ON "retail_refunds" ("refund_number");
CREATE INDEX IF NOT EXISTS "retail_refunds_return_id_idx" ON "retail_refunds" ("return_id");
CREATE INDEX IF NOT EXISTS "retail_refunds_pos_transaction_id_idx" ON "retail_refunds" ("pos_transaction_id");
CREATE INDEX IF NOT EXISTS "retail_refunds_order_id_idx" ON "retail_refunds" ("order_id");
CREATE INDEX IF NOT EXISTS "retail_refunds_vendor_id_status_idx" ON "retail_refunds" ("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "retail_refunds_tenant_id_idx" ON "retail_refunds" ("tenant_id");
CREATE INDEX IF NOT EXISTS "retail_refunds_demo_batch_id_idx" ON "retail_refunds" ("demo_batch_id");

-- ---------- 14. Hardware integrations ----------
CREATE TABLE IF NOT EXISTS "hardware_integrations" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "terminal_id" INTEGER NOT NULL REFERENCES "pos_terminals"("id") ON DELETE CASCADE,
  "device_kind" TEXT NOT NULL,
  -- SCANNER | THERMAL_PRINTER | CASH_DRAWER | CUSTOMER_DISPLAY | SCALE | TERMINAL
  "connection" TEXT NOT NULL DEFAULT 'BROWSER',
  -- USB | BLUETOOTH | NETWORK | BROWSER | BRIDGE
  "brand" TEXT,
  "model" TEXT,
  "status" TEXT NOT NULL DEFAULT 'UNKNOWN',
  -- CONNECTED | DISCONNECTED | ERROR | UNKNOWN
  "config" JSONB NOT NULL DEFAULT '{}',
  "last_test_at" TIMESTAMP(3),
  "last_test_result" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "hardware_integrations_terminal_id_device_kind_key"
  ON "hardware_integrations" ("terminal_id", "device_kind");
CREATE INDEX IF NOT EXISTS "hardware_integrations_terminal_id_idx" ON "hardware_integrations" ("terminal_id");
CREATE INDEX IF NOT EXISTS "hardware_integrations_status_idx" ON "hardware_integrations" ("status");
CREATE INDEX IF NOT EXISTS "hardware_integrations_tenant_id_idx" ON "hardware_integrations" ("tenant_id");

-- ---------- 15. Tenant RLS + FORCE RLS (same pattern as every marketplace table) ----------
-- The omnichannel POS tables are tenant-bound (every one carries tenant_id),
-- so they install the same posture as every other tenant table: ENABLE + FORCE
-- RLS, a tenant_isolation policy for wmpc_runtime, and runtime grants. This
-- satisfies the repository invariant asserted by
-- tests/tenantRlsMigrationIntegrity.test.ts ("every tenant-bound table is
-- covered by a tenant_isolation policy"). Additive and idempotent.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'cashier_profiles',
    'hardware_integrations',
    'location_inventory',
    'location_inventory_movements',
    'pos_cash_movements',
    'pos_payments',
    'pos_shifts',
    'pos_terminals',
    'pos_transaction_items',
    'pos_transactions',
    'retail_branches',
    'retail_purchase_order_items',
    'retail_purchase_orders',
    'retail_refunds',
    'retail_return_items',
    'retail_returns',
    'retail_stores',
    'retail_suppliers',
    'stock_reservations',
    'stock_transfer_items',
    'stock_transfers'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($policy$
      CREATE POLICY tenant_isolation ON %I FOR ALL TO wmpc_runtime
        USING (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
          OR app_is_super_admin()
        )
        WITH CHECK (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR (app_is_super_admin())
        )
    $policy$, t);
  END LOOP;
END $$;

-- ---------- Grants (align with existing tables) ----------
DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON
    "cashier_profiles",
    "hardware_integrations",
    "location_inventory",
    "location_inventory_movements",
    "pos_cash_movements",
    "pos_payments",
    "pos_shifts",
    "pos_terminals",
    "pos_transaction_items",
    "pos_transactions",
    "retail_branches",
    "retail_purchase_order_items",
    "retail_purchase_orders",
    "retail_refunds",
    "retail_return_items",
    "retail_returns",
    "retail_stores",
    "retail_suppliers",
    "stock_reservations",
    "stock_transfer_items",
    "stock_transfers"
  TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE
    "cashier_profiles_id_seq",
    "hardware_integrations_id_seq",
    "location_inventory_id_seq",
    "location_inventory_movements_id_seq",
    "pos_cash_movements_id_seq",
    "pos_payments_id_seq",
    "pos_shifts_id_seq",
    "pos_terminals_id_seq",
    "pos_transaction_items_id_seq",
    "pos_transactions_id_seq",
    "retail_branches_id_seq",
    "retail_purchase_order_items_id_seq",
    "retail_purchase_orders_id_seq",
    "retail_refunds_id_seq",
    "retail_return_items_id_seq",
    "retail_returns_id_seq",
    "retail_stores_id_seq",
    "retail_suppliers_id_seq",
    "stock_reservations_id_seq",
    "stock_transfer_items_id_seq",
    "stock_transfers_id_seq"
  TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
