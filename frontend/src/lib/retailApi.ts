import api from '@/lib/api';

/** WMPC Omnichannel POS & Retail client — /api/v1/retail + /api/v1/pos. */

const data = <T,>(p: Promise<{ data: { data: T } }>): Promise<T> => p.then((r) => r.data.data);

export interface RetailStoreRow {
  id: number; name: string; code: string; status: string; pos_enabled: boolean;
  allow_pickup: boolean; allow_delivery: boolean; is_demo: boolean; demo_batch_id: string | null;
  country: string; state: string | null; city: string | null; address: string | null;
  contact_email: string | null; contact_phone: string | null; operating_hours: Record<string, unknown>;
  created_at: string;
  branches?: RetailBranchRow[];
  _count?: { branches: number; terminals: number };
}

export interface RetailBranchRow {
  id: number; store_id: number; name: string; code: string; status: string;
  online_fulfilment: boolean; pickup_enabled: boolean; stockroom: boolean;
  state: string | null; city: string | null; address: string | null;
  is_demo: boolean; demo_batch_id: string | null;
  store?: { id: number; name: string; code: string };
  _count?: { terminals: number; cashiers: number; inventory: number };
}

export interface PosTerminalRow {
  id: number; store_id: number; branch_id: number; name: string; code: string;
  status: string; app_version: string | null; last_seen_at: string | null;
  enable_offline: boolean; offline_credit_limit: number; is_demo: boolean;
  branch?: { id: number; name: string; code: string };
  store?: { id: number; name: string };
  _count?: { cashiers: number; shifts: number };
}

export interface CashierRow {
  id: number; user_id: number; store_id: number; branch_id: number; terminal_id: number | null;
  name: string; code: string; permission_level: string; status: string;
  user?: { id: number; email: string; account_status: string };
  branch?: { id: number; name: string; code: string };
  terminal?: { id: number; name: string; code: string } | null;
  shifts?: Array<{ id: number }>;
}

export interface LocationInventoryRow {
  id: number; branch_id: number; product_id: number;
  on_hand: number; reserved: number; damaged: number; incoming: number;
  cost_price: string | number | null; low_stock_threshold: number;
  available: number; product_name: string;
  branch: { id: number; name: string; code: string; store: { id: number; name: string } };
  product: { id: number; name: string; slug: string; sku: string | null; price: string | number; images: unknown; stock: number } | null;
}

export interface MovementRow {
  id: number; branch_id: number; product_id: number; movement_type: string;
  quantity: number; quantity_before: number; quantity_after: number; field: string;
  reference_type: string | null; reference_id: number | null; reason: string | null;
  // audit_ref is minted for CORRECTION/ADJUSTMENT rows; routine sale/receive
  // rows leave it null.
  audit_ref?: string | null; created_at: string; is_demo: boolean;
  // Shape varies by endpoint: vendor movements nest store.vendor_id, admin
  // audit rows nest store { name, vendor_id }, reporting rows carry code.
  branch: {
    id: number; name: string; code?: string | null;
    store?: { name?: string; vendor_id?: number } | null;
  };
  product: { id: number; name: string; sku: string | null } | null;
}

export interface SupplierRow {
  id: number; name: string; code: string; contact_name: string | null;
  contact_email: string | null; contact_phone: string | null; payment_terms: string;
  status: string; _count?: { purchase_orders: number };
}

export interface PurchaseOrderRow {
  id: number; po_number: string; status: string; subtotal: string | number;
  tax_total: string | number; total: string | number; currency: string;
  notes: string | null; expected_at: string | null; created_at: string;
  supplier: { id: number; name: string; code: string };
  branch: { id: number; name: string; code: string };
  items: Array<{ id: number; product_id: number; product_name: string; quantity_ordered: number; quantity_received: number; unit_cost: string | number; total: string | number }>;
}

export interface TransferRow {
  id: number; transfer_number: string; status: string; notes: string | null;
  created_at: string; from_branch: { id: number; name: string; code: string };
  to_branch: { id: number; name: string; code: string };
  items: Array<{ id: number; product_id: number; product_name: string; quantity: number; quantity_received: number }>;
}

export interface PosTransactionRow {
  id: number; transaction_number: string; status: string; offline: boolean;
  subtotal: string | number; discount_total: string | number; tax_total: string | number;
  total: string | number; amount_paid: string | number; change_given: string | number;
  created_at: string; synced_at: string | null; is_demo: boolean;
  branch: { id: number; name: string; code?: string };
  terminal?: { id: number; name: string; code: string };
  cashier?: { id: number; name: string };
  store?: { id: number; name: string; vendor_id: number };
  items: Array<{ id: number; product_id: number; product_name: string; sku: string | null; barcode: string | null; quantity: number; unit_price: string | number; discount: string | number; tax: string | number; total: string | number; returned_quantity: number }>;
  payments: Array<{ id: number; method: string; amount: string | number; status: string; reference: string | null }>;
  receipt_payload?: Record<string, unknown>;
}

export interface RetailReturnRow {
  id: number; return_number: string; status: string; type: string; reason: string;
  refund_total: string | number; refund_method: string | null; resalable: boolean | null;
  inspection_notes: string | null; created_at: string;
  items: Array<{ id: number; product_id: number; product_name: string; quantity: number; unit_price: string | number; total: string | number; restocked: boolean }>;
}

export interface SalesOverview {
  pos: { transactions: number; gross: number; tax: number; discounts: number };
  online: { orders: number; gross: number; tax: number; discounts: number };
  combined: { gross: number; net: number; refunds: number; taxes: number; discounts: number };
  paymentMix: Array<{ method: string; amount: number }>;
  byBranch: Array<{ branchId: number; gross: number; transactions: number }>;
  byCashier: Array<{ cashierId: number; gross: number; transactions: number }>;
  byTerminal: Array<{ terminalId: number; gross: number; transactions: number }>;
}

const num = (v: unknown): number | undefined => (v === undefined || v === null || v === '' ? undefined : Number(v));

export const retailApi = {
  // Stores & branches
  stores: () => data<RetailStoreRow[]>(api.get('/retail/stores')),
  createStore: (body: Record<string, unknown>) => data<RetailStoreRow>(api.post('/retail/stores', body)),
  updateStore: (id: number, body: Record<string, unknown>) => data<RetailStoreRow>(api.put(`/retail/stores/${id}`, body)),
  branches: (storeId?: number) => data<RetailBranchRow[]>(api.get('/retail/branches', { params: { storeId } })),
  createBranch: (body: Record<string, unknown>) => data<RetailBranchRow>(api.post('/retail/branches', body)),
  updateBranch: (id: number, body: Record<string, unknown>) => data<RetailBranchRow>(api.put(`/retail/branches/${id}`, body)),

  // Terminals
  terminals: (params: { storeId?: number; branchId?: number } = {}) =>
    data<PosTerminalRow[]>(api.get('/retail/terminals', { params })),
  registerTerminal: (body: Record<string, unknown>) =>
    data<{ terminal: PosTerminalRow; deviceToken: string }>(api.post('/retail/terminals', body)),
  setTerminalStatus: (id: number, status: string) =>
    data<PosTerminalRow>(api.patch(`/retail/terminals/${id}/status`, { status })),

  // Cashiers
  cashiers: (params: { storeId?: number; branchId?: number } = {}) =>
    data<CashierRow[]>(api.get('/retail/cashiers', { params })),
  createCashier: (body: Record<string, unknown>) => data<{ user: { id: number; email: string }; profile: CashierRow }>(api.post('/retail/cashiers', body)),
  setCashierStatus: (id: number, status: string) => data<CashierRow>(api.patch(`/retail/cashiers/${id}/status`, { status })),

  // Inventory
  inventory: (params: { branchId?: number; lowStock?: boolean; search?: string } = {}) =>
    data<LocationInventoryRow[]>(api.get('/retail/inventory', { params })),
  movements: (params: { branchId?: number; productId?: number; limit?: number } = {}) =>
    data<MovementRow[]>(api.get('/retail/inventory/movements', { params })),
  setStock: (body: { branchId: number; productId: number; onHand: number; costPrice?: number; reason?: string }) =>
    data<{ changed: boolean; onHand: number }>(api.put('/retail/inventory/stock', body)),

  // Suppliers & POs
  suppliers: () => data<SupplierRow[]>(api.get('/retail/suppliers')),
  createSupplier: (body: Record<string, unknown>) => data<SupplierRow>(api.post('/retail/suppliers', body)),
  purchaseOrders: (params: { status?: string } = {}) => data<PurchaseOrderRow[]>(api.get('/retail/purchase-orders', { params })),
  createPurchaseOrder: (body: Record<string, unknown>) => data<PurchaseOrderRow>(api.post('/retail/purchase-orders', body)),
  advancePurchaseOrder: (id: number, action: string) => data<PurchaseOrderRow>(api.post(`/retail/purchase-orders/${id}/advance`, { action })),
  receivePurchaseOrder: (id: number, body: { receipts: Array<{ productId: number; quantity: number; unitCost?: number }>; note?: string }) =>
    data<{ po: PurchaseOrderRow; anyShortage: boolean; fullyReceived: boolean }>(api.post(`/retail/purchase-orders/${id}/receive`, body)),

  // Transfers
  transfers: (params: { status?: string } = {}) => data<TransferRow[]>(api.get('/retail/transfers', { params })),
  createTransfer: (body: Record<string, unknown>) => data<TransferRow>(api.post('/retail/transfers', body)),
  advanceTransfer: (id: number, action: string, extra: Record<string, unknown> = {}) =>
    data<TransferRow>(api.post(`/retail/transfers/${id}/advance`, { action, ...extra })),

  // Reports
  transactions: (params: Record<string, unknown> = {}) => data<PosTransactionRow[]>(api.get('/retail/transactions', { params })),
  returns: () => data<RetailReturnRow[]>(api.get('/retail/returns')),
  salesOverview: (params: Record<string, unknown> = {}) => data<SalesOverview>(api.get('/retail/reports/sales', { params })),
  productPerformance: (params: Record<string, unknown> = {}) =>
    data<Array<{ productId: number; name: string; posQty: number; posRevenue: number; onlineQty: number; onlineRevenue: number; totalQty: number; totalRevenue: number; unitCost: number | null; grossProfit: number | null }>>(
      api.get('/retail/reports/products', { params })),
  valuation: () => data<{ totalValue: number; currency: string; lines: number; productsMissingCost: number; byBranch: Array<{ branchId: number; name: string; value: number; units: number }> }>(
    api.get('/retail/reports/valuation')),
  discrepancies: () => data<MovementRow[]>(api.get('/retail/reports/discrepancies')),
  shifts: (params: Record<string, unknown> = {}) =>
    data<Array<{ id: number; status: string; opening_float: string | number; expected_closing: string | number | null; actual_closing: string | number | null; difference: string | number | null; opened_at: string; closed_at: string | null; cashier: { id: number; name: string; code: string }; branch: { id: number; name: string }; _count?: { transactions: number } }>>(
      api.get('/retail/shifts', { params })),

  // Demo
  seedDemo: () => data<{ demoBatchId: string; store: RetailStoreRow; branches: RetailBranchRow[]; terminals: PosTerminalRow[]; cashiers: Array<{ userId: number; email: string; name: string }>; products: Array<{ id: number; name: string; sku: string; barcode: string }> }>(
    api.post('/retail/demo/seed')),

  // POS session
  me: () => data<CashierRow | null>(api.get('/pos/me')),
  lookup: (q: { productId?: number; sku?: string; barcode?: string; terminalId?: number }) =>
    data<{ productId: number; name: string; sku: string | null; barcode: string | null; unitPrice: number; salePrice: number | null; stockAvailable: number | null; taxClass: string; barcodeFormat: string | null }>(
      api.get('/pos/lookup', { params: q })),
  checkout: (body: unknown) =>
    data<{ transaction: PosTransactionRow; replay: boolean }>(api.post('/pos/checkout', body)),
  syncOffline: (terminalId: number) => data<{ synced: number[]; needsReview: number[]; pendingCount: number }>(api.post('/pos/sync', { terminalId })),
  myTransactions: () => data<PosTransactionRow[]>(api.get('/pos/transactions')),
  openShift: (body: { terminalId?: number; openingFloat: number }) => data<{ id: number }>(api.post('/pos/shifts/open', body)),
  closeShift: (body: { shiftId: number; actualClosing: number; notes?: string }) =>
    data<{ shift: { id: number }; expected: number; difference: number; balanced: boolean }>(api.post('/pos/shifts/close', body)),
  myShifts: () => data<Array<{ id: number; status: string; opening_float: string | number; opened_at: string }>>(api.get('/pos/shifts')),
  heartbeat: (terminalId: number) => api.post('/pos/heartbeat', { terminalId }),
  searchReceipts: (params: Record<string, unknown>) => data<PosTransactionRow[]>(api.get('/pos/receipts', { params })),
  createReturn: (body: unknown) => data<RetailReturnRow>(api.post('/pos/returns', body)),
  approveReturn: (id: number, approve = true, note?: string) => data<RetailReturnRow>(api.post(`/pos/returns/${id}/approve`, { approve, note })),
  inspectReturn: (id: number, resalable: boolean, inspectionNotes?: string) =>
    data<RetailReturnRow>(api.post(`/pos/returns/${id}/inspect`, { resalable, inspectionNotes })),
  refundReturn: (id: number, body: { method: string; simulatedConfirm?: boolean; providerReference?: string }) =>
    data<{ id: number; status: string; refund_number: string }>(api.post(`/pos/returns/${id}/refund`, body)),
  hardwareList: (params: { vendorId?: number; terminalId?: number } = {}) =>
    data<Array<{ id: number; device_kind: string; connection: string; status: string; brand: string | null; model: string | null; last_test_at: string | null; guidance: { check: string; troubleshooting: string[] } }>>(
      api.get('/pos/hardware', { params })),
  // vendorId is optional: the server resolves it from the cashier profile when
  // a vendor manager doesn't supply one.
  hardwareTest: (body: { vendorId?: number; terminalId: number; deviceKind: string; connection?: string; brand?: string; model?: string; result: { ok: boolean; detail?: string } }) =>
    data<{ status: string; guidance: { check: string; troubleshooting: string[] } }>(api.post('/pos/hardware/test', body)),
  hardwareGuidance: (kind: string) =>
    data<{ deviceKind: string; check: string; troubleshooting: string[] }>(api.get(`/pos/hardware/${kind}/guidance`)),

  // Admin console
  adminOverview: () =>
    data<Record<string, unknown>>(api.get('/admin/retail/overview')),
  adminTerminals: () => data<PosTerminalRow[]>(api.get('/admin/retail/terminals')),
  adminSetTerminalStatus: (id: number, status: string) => api.post(`/admin/retail/terminals/${id}/status`, { status }),
  adminTransactions: (params: Record<string, unknown> = {}) => data<PosTransactionRow[]>(api.get('/admin/retail/transactions', { params })),
  adminAuditMovements: (params: Record<string, unknown> = {}) => data<MovementRow[]>(api.get('/admin/retail/audit-movements', { params })),
  adminReconcile: () => data<{ productsReconciled: number; reservationsExpired: number; driftFound: number }>(api.post('/admin/retail/reconcile', {})),
  adminDemoBatches: () => data<Array<{ demoBatchId: string; stores: number }>>(api.get('/admin/retail/demo-batches')),
  adminDemoPurge: (body: { demoBatchId?: string; all?: boolean }) => data<Record<string, number>>(api.post('/admin/retail/demo/purge', body)),
};

export const naira = (v: string | number | null | undefined): string => {
  const n = Number(v ?? 0);
  return `₦${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const when = (v: string | null | undefined): string => (v ? new Date(v).toLocaleString() : '—');

void num;
