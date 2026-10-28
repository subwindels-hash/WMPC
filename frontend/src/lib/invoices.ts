import api from './api';

export interface InvoiceLineItem {
  id: number;
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  tax_rate: number;
  amount: number;
}

export interface InvoicePayment {
  id: number;
  gateway: string;
  amount: number;
  currency: string;
  gateway_reference: string;
  status: string;
  created_at: string;
}

export interface Invoice {
  id: number;
  vendor_id: number;
  customer_id: number | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  customer_address: string | null;
  invoice_number: string;
  issue_date: string;
  due_date: string | null;
  currency: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  fee_amount: number;
  total_amount: number;
  amount_paid: number;
  balance_amount: number;
  status: string;
  payment_terms: string | null;
  notes: string | null;
  vendor_business_name: string;
  vendor_contact: string | null;
  vendor_address: string | null;
  sent_at: string | null;
  viewed_at: string | null;
  paid_at: string | null;
  created_at: string;
  items?: InvoiceLineItem[];
  payments?: InvoicePayment[];
}

export interface InvoiceListResponse {
  items: Invoice[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface CreateInvoicePayload {
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  customerAddress?: string | null;
  invoiceNumber?: string;
  issueDate?: string;
  dueDate?: string | null;
  currency?: string;
  paymentTerms?: string | null;
  notes?: string | null;
  discountAmount?: number;
  taxAmount?: number;
  feeAmount?: number;
  items: Array<{ description: string; quantity: number; unit_price: number; discount_amount?: number; tax_rate?: number }>;
}

export const invoiceStatusLabels: Record<string, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  VIEWED: 'Viewed',
  PARTIALLY_PAID: 'Partially Paid',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
};

export function invoiceStatusClass(status: string): string {
  switch (status) {
    case 'PAID': return 'bg-emerald-100 text-emerald-700';
    case 'PARTIALLY_PAID': return 'bg-blue-100 text-blue-700';
    case 'SENT': return 'bg-indigo-100 text-indigo-700';
    case 'VIEWED': return 'bg-violet-100 text-violet-700';
    case 'OVERDUE': return 'bg-red-100 text-red-700';
    case 'CANCELLED': return 'bg-gray-200 text-gray-600';
    case 'DRAFT': return 'bg-gray-100 text-gray-500';
    case 'REFUNDED': return 'bg-amber-100 text-amber-700';
    default: return 'bg-gray-100 text-gray-600';
  }
}

export function formatMoney(value: number, currency: string): string {
  const symbols: Record<string, string> = { NGN: '₦', USD: '$', EUR: '€', GBP: '£' };
  const symbol = symbols[currency] ?? currency + ' ';
  return `${symbol}${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(date: string | Date | null): string {
  if (!date) return '—';
  return new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// ---- Vendor API ----

// The list endpoints answer `{ success, data: Invoice[], meta }`. Callers of this
// module expect `{ items, meta }`, so unwrap here. Returning the raw envelope made
// `items` undefined, and the vendor and customer invoice pages crashed on render.
export function unwrapInvoiceList(body: { data?: Invoice[]; meta?: InvoiceListResponse['meta'] }): InvoiceListResponse {
  return {
    items: Array.isArray(body?.data) ? body.data : [],
    meta: body?.meta ?? { page: 1, limit: 0, total: 0, totalPages: 0 },
  };
}

export async function listVendorInvoices(params: { page?: number; limit?: number; status?: string } = {}): Promise<InvoiceListResponse> {
  const { data } = await api.get('/invoices', { params });
  return unwrapInvoiceList(data);
}

export async function getVendorInvoice(id: number): Promise<Invoice> {
  const { data } = await api.get(`/invoices/${id}`);
  return data.data;
}

export async function createVendorInvoice(payload: CreateInvoicePayload): Promise<Invoice> {
  const { data } = await api.post('/invoices', payload);
  return data.data;
}

export async function updateVendorInvoice(id: number, payload: CreateInvoicePayload): Promise<Invoice> {
  const { data } = await api.put(`/invoices/${id}`, payload);
  return data.data;
}

export async function issueVendorInvoice(id: number): Promise<{ invoice: Invoice; accessToken: string }> {
  const { data } = await api.post(`/invoices/${id}/issue`);
  return data.data;
}

/**
 * (Re)send an invoice to the customer. A DRAFT is issued; an already-issued
 * invoice gets a fresh secure link and a reminder. `delivery` reports what
 * actually left the server (in-app copy and/or email) instead of assuming the
 * customer received it.
 */
export async function sendVendorInvoice(id: number): Promise<{
  invoice: Invoice;
  accessToken: string;
  delivery?: { inApp: boolean; emailed: boolean };
}> {
  const { data } = await api.post(`/invoices/${id}/send`);
  return data.data;
}

export async function cancelVendorInvoice(id: number): Promise<Invoice> {
  const { data } = await api.post(`/invoices/${id}/cancel`);
  return data.data;
}

/**
 * Record a refund that was issued at the payment provider. The API flips the
 * invoice PAID -> REFUNDED and cancels (or reverses, when the payout already
 * completed) the vendor receivable — it never moves money itself.
 */
export async function refundVendorInvoice(
  id: number,
  input: { reason: string; providerReference?: string | null },
): Promise<{ invoice: Invoice; settlement: string }> {
  const { data } = await api.post(`/invoices/${id}/refund`, input);
  return data.data;
}

export async function getInvoiceReceipt(id: number) {
  const { data } = await api.get(`/invoices/${id}/receipt`);
  return data.data;
}

export function vendorInvoicePdfUrl(id: number): string {
  return `/api/v1/invoices/${id}/pdf`;
}

// ---- Customer API ----

export async function listCustomerInvoices(params: { page?: number; limit?: number; status?: string } = {}): Promise<InvoiceListResponse> {
  const { data } = await api.get('/customer/invoices', { params });
  return unwrapInvoiceList(data);
}

export async function getCustomerInvoice(id: number): Promise<Invoice> {
  const { data } = await api.get(`/customer/invoices/${id}`);
  return data.data;
}

export function customerInvoicePdfUrl(id: number): string {
  return `/api/v1/customer/invoices/${id}/pdf`;
}

export async function payCustomerInvoice(id: number, gateway: string) {
  const { data } = await api.post(`/customer/invoices/${id}/pay`, { gateway });
  return data.data;
}

// ---- Public (secure link) API ----

export async function getInvoiceByToken(token: string): Promise<Invoice> {
  const { data } = await api.get(`/public/invoices/${token}`);
  return data.data;
}

export function publicInvoicePdfUrl(token: string): string {
  return `/api/v1/public/invoices/${token}/pdf`;
}

