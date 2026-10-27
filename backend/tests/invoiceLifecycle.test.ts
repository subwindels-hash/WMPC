import crypto from 'node:crypto';
import { describe, expect, it, vi, beforeEach } from 'vitest';

/** invoices store access_token HASHED (sha256) — the raw token lives only in the link. */
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

// ============================================================
// Vendor invoicing — lifecycle regressions
//
// These tests cover the parts of the invoice lifecycle that had no automated
// coverage and that were broken in the merged feature:
//   • sendInvoice was a bare alias of issueInvoice, so "re-send" 409'd on any
//     invoice the customer had already been sent;
//   • a GUEST invoice (customer_id NULL — the normal case) notified user 0,
//     which the notification worker drops, so the customer was never told;
//   • opening a secure link never performed the SENT -> VIEWED transition
//     (markInvoiceViewed existed but no route called it);
//   • nothing ever wrote OVERDUE even though the enum and due_date/
//     overdue_notified_at columns exist.
// ============================================================

const { store, makeDbtx, createError, notifySpy, sendEmailSpy } = vi.hoisted(() => {
  function createError(status: number, code: string, message: string) {
    const err = new Error(message) as Error & { status: number; code: string };
    err.status = status;
    err.code = code;
    return err;
  }

  const store = {
    invoices: new Map<number, Record<string, unknown>>(),
    vendors: new Map<number, { id: number; user_id: number; tenant_id: number | null; business_name: string; is_verified: boolean }>(),
    users: new Map<number, { id: number; email: string; phone: string | null; tenant_id: number | null }>(),
    // Settlement bookkeeping: the financial-domain event is the exactly-once
    // guard for applying a gateway payment to an invoice.
    events: new Map<string, Record<string, unknown>>(),
    recons: new Map<string, Record<string, unknown>>(),
    transactions: [] as Array<Record<string, unknown>>,
    settlementUpserts: [] as Array<Record<string, unknown>>,
    settlements: new Map<string, Record<string, unknown>>(),
    nextInvoiceId: 1,
  };

  const notifySpy = vi.fn(async () => undefined);
  const sendEmailSpy = vi.fn(async () => true);

  const matches = (row: Record<string, unknown>, where: Record<string, unknown> | undefined): boolean => {
    if (!where) return true;
    return Object.entries(where).every(([key, condition]) => {
      const value = row[key];
      if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
        const c = condition as Record<string, unknown>;
        if ('in' in c) return (c.in as unknown[]).includes(value);
        if ('not' in c) return value !== c.not;
        if ('lt' in c) return value instanceof Date && (c.lt as Date).getTime() !== undefined && (value as Date).getTime() < (c.lt as Date).getTime();
        if ('lte' in c) return value instanceof Date && (value as Date).getTime() <= (c.lte as Date).getTime();
        if ('contains' in c) return String(value ?? '').toLowerCase().includes(String(c.contains).toLowerCase());
        return false;
      }
      return value === condition;
    });
  };

  function makeDbtx() {
    return {
      vendorProfile: {
        findUnique: async ({ where }: { where: { user_id: number } }) => store.vendors.get(where.user_id) ?? null,
      },
      user: {
        findUnique: async ({ where }: { where: { id: number } }) => store.users.get(where.id) ?? null,
        findFirst: async ({ where }: { where: { email: string } }) =>
          Array.from(store.users.values()).find((u) => u.email === where.email) ?? null,
      },
      invoice: {
        findUnique: async ({ where }: { where: { id?: number; access_token?: string } }) => {
          if (where.id !== undefined) {
            const inv = store.invoices.get(where.id);
            return inv ? { ...inv, items: inv.items ?? [], payments: [] } : null;
          }
          const found = Array.from(store.invoices.values()).find((i) => i.access_token === where.access_token);
          return found ? { ...found, items: found.items ?? [], payments: [] } : null;
        },
        findMany: async ({ where, orderBy, take }: { where?: Record<string, unknown>; orderBy?: unknown; take?: number } = {}) => {
          let rows = Array.from(store.invoices.values()).filter((row) => matches(row, where));
          if (orderBy && typeof orderBy === 'object' && 'due_date' in (orderBy as Record<string, unknown>)) {
            rows = rows.sort((a, b) => Number(a.due_date) - Number(b.due_date));
          }
          if (typeof take === 'number') rows = rows.slice(0, take);
          return rows.map((row) => ({ ...row }));
        },
        count: async ({ where }: { where?: Record<string, unknown> } = {}) =>
          Array.from(store.invoices.values()).filter((row) => matches(row, where)).length,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const id = store.nextInvoiceId++;
          const inv = {
            id,
            amount_paid: 0,
            paid_at: null,
            sent_at: null,
            viewed_at: null,
            overdue_notified_at: null,
            items: [],
            payments: [],
            ...data,
          } as Record<string, unknown>;
          store.invoices.set(id, inv);
          return { ...inv };
        },
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          const inv = store.invoices.get(where.id);
          if (!inv) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
          Object.assign(inv, data);
          return { ...inv };
        },
        updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
          let count = 0;
          for (const inv of store.invoices.values()) {
            if (matches(inv, where)) {
              Object.assign(inv, data);
              count += 1;
            }
          }
          return { count };
        },
      },
      invoiceItem: {
        createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
          for (const item of data) {
            const inv = store.invoices.get(item.invoice_id as number);
            if (inv) (inv.items as unknown[]).push({ ...item });
          }
          return { count: data.length };
        },
        deleteMany: async () => ({ count: 0 }),
      },
      vendorSettlement: {
        upsert: async ({ create, update }: { create: Record<string, unknown>; update: Record<string, unknown> }) => {
          store.settlementUpserts.push({ create, update });
          const row = { id: store.settlementUpserts.length, status: 'PENDING', ...create };
          store.settlements.set(String(create.settlement_key), row);
          return { ...row };
        },
        findUnique: async ({ where }: { where: { settlement_key: string } }) =>
          store.settlements.get(where.settlement_key) ?? null,
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          const row = Array.from(store.settlements.values()).find((r) => r.id === where.id);
          if (!row) throw createError(404, 'NOT_FOUND', 'Settlement not found');
          Object.assign(row, data);
          return { ...row };
        },
      },
      financialDomainEvent: {
        findUnique: async ({ where }: { where: { event_key: string } }) => store.events.get(where.event_key) ?? null,
        findMany: async ({ where }: { where: { event_key: { in: string[] } } }) =>
          where.event_key.in.filter((key) => store.events.has(key)).map((key) => ({ event_key: key })),
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const key = String(data.event_key);
          // Mirror the (event_key) unique constraint: a replay must lose here.
          if (store.events.has(key)) throw createError(409, 'P2002', 'Unique constraint failed on event_key');
          store.events.set(key, { ...data });
          return { ...data };
        },
      },
      reconciliationRecord: {
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          Array.from(store.recons.values()).find((row) => Object.entries(where).every(([k, v]) => row[k] === v)) ?? null,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const id = store.recons.size + 1;
          store.recons.set(String(id), { id, ...data });
          return { id, ...data };
        },
      },
      paymentTransaction: {
        findMany: async ({ where, take }: { where?: Record<string, unknown>; take?: number } = {}) => {
          const rows = store.transactions.filter((row) => matches(row, where));
          return (typeof take === 'number' ? rows.slice(0, take) : rows).map((row) => ({ ...row }));
        },
      },
      auditLog: { create: async () => ({}) },
      // The scoped transaction client does NOT expose $transaction. Any code
      // that calls it is a bug (it threw on every invoice edit before this).
      $transaction: undefined,
    };
  }

  return { store, makeDbtx, createError, notifySpy, sendEmailSpy };
});

vi.mock('@prisma/client', () => ({ PrismaClient: class { constructor() {} } }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: vi.fn(async () => undefined) }));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));
vi.mock('../src/services/notification.service.js', () => ({ notify: notifySpy }));
vi.mock('../src/utils/email.js', () => ({ sendEmail: sendEmailSpy }));
vi.mock('../src/services/paymentGateway.service.js', () => ({
  gateways: { PAYSTACK: { isConfigured: () => true } },
  initializePayment: vi.fn(async () => ({ authorizationUrl: 'https://pay.example/auth', reference: 'REF-1' })),
}));
vi.mock('../src/services/invoices/invoicePdf.js', () => ({
  generateInvoicePdf: vi.fn(async () => Buffer.from('%PDF-1.4 test')),
}));
vi.mock('../src/middleware/errorHandler.js', () => ({ createError }));
vi.mock('../src/config/database.js', () => ({
  withTenantId: (data: Record<string, unknown>) => data,
  withTenantContext: async (_ctx: unknown, fn: (dbtx: unknown) => Promise<unknown>) => fn(makeDbtx()),
  getServiceContext: () => ({}),
  withFreshTenantContext: async (_ctx: unknown, fn: (dbtx: unknown) => Promise<unknown>) => fn(makeDbtx()),
}));

import * as invoiceService from '../src/services/invoices/invoice.service.js';

function seedVendor(userId: number, businessName: string, verified = true) {
  store.vendors.set(userId, { id: userId, user_id: userId, tenant_id: null, business_name: businessName, is_verified: verified });
  store.users.set(userId, { id: userId, email: `vendor${userId}@example.com`, phone: '+2348000000000', tenant_id: null });
}

function seedInvoice(overrides: Record<string, unknown> = {}) {
  const id = store.nextInvoiceId++;
  const invoice = {
    id,
    tenant_id: null,
    vendor_id: 10,
    customer_id: null,
    customer_name: 'Jane Doe',
    customer_email: 'jane@example.com',
    customer_phone: null,
    customer_address: null,
    invoice_number: `INV-10-2026-${id}`,
    issue_date: new Date('2026-10-01'),
    due_date: new Date('2026-10-10'),
    currency: 'NGN',
    subtotal: 100,
    discount_amount: 0,
    tax_amount: 0,
    fee_amount: 0,
    total_amount: 100,
    amount_paid: 0,
    balance_amount: 100,
    status: 'DRAFT',
    payment_terms: null,
    notes: null,
    vendor_business_name: 'Acme Clinic',
    vendor_contact: '+2348000000000',
    vendor_address: null,
    access_token: null,
    sent_at: null,
    viewed_at: null,
    paid_at: null,
    overdue_notified_at: null,
    pdf_generated_at: null,
    metadata: null,
    created_at: new Date('2026-10-01'),
    updated_at: new Date('2026-10-01'),
    items: [],
    payments: [],
    ...overrides,
  } as Record<string, unknown>;
  store.invoices.set(id, invoice);
  return invoice;
}

beforeEach(() => {
  store.invoices.clear();
  store.vendors.clear();
  store.users.clear();
  store.nextInvoiceId = 1;
  store.events.clear();
  store.recons.clear();
  store.transactions.length = 0;
  store.settlementUpserts.length = 0;
  store.settlements.clear();
  notifySpy.mockClear();
  sendEmailSpy.mockClear();
});

describe('invoice delivery', () => {
  it('emails a GUEST invoice and never notifies user 0', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'DRAFT' });

    const result = await invoiceService.issueInvoice(10, invoice.id);

    expect(result.invoice?.status).toBe('SENT');
    expect(notifySpy).not.toHaveBeenCalled(); // no linked customer -> no user notification
    expect(sendEmailSpy).toHaveBeenCalledTimes(1);
    const mail = sendEmailSpy.mock.calls[0][0] as unknown as { to: string; text: string };
    expect(mail.to).toBe('jane@example.com');
    expect(mail.text).toContain(`/invoice/${result.accessToken}`);
    expect(result.delivery).toEqual({ inApp: false, emailed: true });
  });

  it('notifies the linked customer in-app and still emails the secure link', async () => {
    seedVendor(10, 'Acme Clinic');
    store.users.set(77, { id: 77, email: 'jane@example.com', phone: null, tenant_id: null });
    const invoice = seedInvoice({ customer_id: 77 });

    const result = await invoiceService.issueInvoice(10, invoice.id);

    expect(notifySpy).toHaveBeenCalledTimes(1);
    const [userId, payload] = notifySpy.mock.calls[0] as unknown as [number, { channels: string[] }];
    expect(userId).toBe(77);
    expect(payload.channels).toEqual(['IN_APP']);
    expect(sendEmailSpy).toHaveBeenCalledTimes(1);
    expect(result.delivery).toEqual({ inApp: true, emailed: true });
  });
});

describe('sendInvoice (re-send)', () => {
  it('re-sends an already-issued invoice and rotates the secure link', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'SENT', access_token: 'old-hash', sent_at: new Date('2026-10-02') });

    const result = await invoiceService.sendInvoice(10, invoice.id);

    expect(result.invoice?.status).toBe('SENT'); // a sent invoice stays SENT
    expect(result.accessToken).toMatch(/^[a-f0-9]{64}$/);
    const stored = store.invoices.get(invoice.id)!;
    expect(stored.access_token).not.toBe('old-hash');
    expect(sendEmailSpy).toHaveBeenCalledTimes(1);
    expect((sendEmailSpy.mock.calls[0][0] as unknown as { subject: string }).subject).toMatch(/Reminder/);
  });

  it('preserves a partially paid invoice status when re-sending', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'PARTIALLY_PAID', amount_paid: 40, balance_amount: 60, access_token: 'old-hash' });

    const result = await invoiceService.sendInvoice(10, invoice.id);
    expect(result.invoice?.status).toBe('PARTIALLY_PAID');
  });

  it('issues a DRAFT instead of failing', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'DRAFT' });

    const result = await invoiceService.sendInvoice(10, invoice.id);
    expect(result.invoice?.status).toBe('SENT');
  });

  it('refuses to send a cancelled or paid invoice', async () => {
    seedVendor(10, 'Acme Clinic');
    const cancelled = seedInvoice({ status: 'CANCELLED' });
    const paid = seedInvoice({ status: 'PAID', amount_paid: 100, balance_amount: 0 });

    await expect(invoiceService.sendInvoice(10, cancelled.id)).rejects.toThrow(/cannot be sent/);
    await expect(invoiceService.sendInvoice(10, paid.id)).rejects.toThrow(/cannot be sent/);
  });
});

describe('secure-link view', () => {
  it('moves SENT -> VIEWED and returns the updated row', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'SENT', access_token: hashToken('raw-token') });

    const viewed = await invoiceService.viewInvoiceByToken('raw-token');

    expect(viewed?.status).toBe('VIEWED');
    expect(viewed?.viewed_at).toBeInstanceOf(Date);
    expect(store.invoices.get(invoice.id)!.status).toBe('VIEWED');
  });

  it('never regresses a partially paid invoice', async () => {
    seedVendor(10, 'Acme Clinic');
    seedInvoice({ status: 'PARTIALLY_PAID', amount_paid: 40, balance_amount: 60, access_token: hashToken('raw-token') });

    const viewed = await invoiceService.viewInvoiceByToken('raw-token');
    expect(viewed?.status).toBe('PARTIALLY_PAID');
  });

  it('rejects an unknown token', async () => {
    await expect(invoiceService.viewInvoiceByToken('nope')).rejects.toThrow(/invalid or has expired/);
  });
});

describe('overdue sweep', () => {
  it('marks overdue invoices and notifies the vendor exactly once', async () => {
    seedVendor(10, 'Acme Clinic');
    const overdue = seedInvoice({ status: 'SENT', due_date: new Date('2026-10-01') });
    const notDue = seedInvoice({ status: 'SENT', due_date: new Date('2030-01-01') });
    const paid = seedInvoice({ status: 'PAID', due_date: new Date('2026-09-01') });

    const first = await invoiceService.markOverdueInvoices(new Date('2026-10-27T00:00:00Z'));
    expect(first).toEqual({ scanned: 1, marked: 1, notified: 1 });
    expect(store.invoices.get(overdue.id)!.status).toBe('OVERDUE');
    expect(store.invoices.get(overdue.id)!.overdue_notified_at).toBeInstanceOf(Date);
    expect(store.invoices.get(notDue.id)!.status).toBe('SENT');
    expect(store.invoices.get(paid.id)!.status).toBe('PAID');
    expect(notifySpy).toHaveBeenCalledTimes(1);
    expect((notifySpy.mock.calls[0] as unknown as [number])[0]).toBe(10);

    // Idempotent: nothing left to mark, no second reminder.
    notifySpy.mockClear();
    const second = await invoiceService.markOverdueInvoices(new Date('2026-10-27T01:00:00Z'));
    expect(second).toEqual({ scanned: 0, marked: 0, notified: 0 });
    expect(notifySpy).not.toHaveBeenCalled();
  });

  it('also reminds a linked customer', async () => {
    seedVendor(10, 'Acme Clinic');
    store.users.set(77, { id: 77, email: 'jane@example.com', phone: null, tenant_id: null });
    seedInvoice({ status: 'VIEWED', customer_id: 77, due_date: new Date('2026-10-01') });

    await invoiceService.markOverdueInvoices(new Date('2026-10-27T00:00:00Z'));
    const recipients = notifySpy.mock.calls.map((call) => (call as unknown as [number])[0]);
    expect(recipients.sort()).toEqual([10, 77]);
  });
});

describe('payer authorization', () => {
  it('lets the account that matches the invoiced email pay a guest invoice', async () => {
    seedVendor(10, 'Acme Clinic');
    store.users.set(77, { id: 77, email: 'Jane@Example.com', phone: null, tenant_id: null });
    const invoice = seedInvoice({ status: 'SENT', customer_email: 'jane@example.com' });

    const result = await invoiceService.initiateInvoicePayment(77, invoice.id, 'PAYSTACK');
    expect(result.invoiceId).toBe(invoice.id);
    expect(result.authorizationUrl).toBe('https://pay.example/auth');
  });

  it('refuses a guest invoice for any other account (id enumeration)', async () => {
    seedVendor(10, 'Acme Clinic');
    store.users.set(88, { id: 88, email: 'someone-else@example.com', phone: null, tenant_id: null });
    const invoice = seedInvoice({ status: 'SENT', customer_email: 'jane@example.com' });

    await expect(invoiceService.initiateInvoicePayment(88, invoice.id, 'PAYSTACK'))
      .rejects.toThrow(/different email address/);
  });

  it('refuses an invoice addressed to another customer', async () => {
    seedVendor(10, 'Acme Clinic');
    store.users.set(77, { id: 77, email: 'jane@example.com', phone: null, tenant_id: null });
    seedInvoice({ status: 'SENT', customer_id: 99 });

    await expect(invoiceService.initiateInvoicePayment(77, 1, 'PAYSTACK'))
      .rejects.toThrow(/not addressed to you/);
  });
});

describe('invoice payment settlement', () => {
  const payment = (invoiceId: number, id: number, amount = 100) => ({
    invoiceId,
    paymentTransactionId: id,
    amount,
    currency: 'NGN',
    gateway: 'PAYSTACK',
    reference: `REF-${id}`,
  });

  it('applies a verified payment once and never twice on replay', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'SENT', total_amount: 100, balance_amount: 100, amount_paid: 0 });

    expect(await invoiceService.settleInvoicePayment(payment(invoice.id, 501))).toEqual({ applied: true });
    expect(store.invoices.get(invoice.id)!.status).toBe('PAID');
    expect(store.invoices.get(invoice.id)!.balance_amount).toBe(0);
    expect(store.settlementUpserts).toHaveLength(1);

    // Webhook retry / verify+webhook race: the second application is a no-op.
    expect(await invoiceService.settleInvoicePayment(payment(invoice.id, 501))).toEqual({ applied: true });
    expect(store.invoices.get(invoice.id)!.amount_paid).toBe(100);
    expect(store.settlementUpserts).toHaveLength(1);
  });

  it('accumulates the vendor receivable across partial payments', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'SENT', total_amount: 100, balance_amount: 100, amount_paid: 0 });

    await invoiceService.settleInvoicePayment(payment(invoice.id, 601, 40));
    expect(store.invoices.get(invoice.id)!.status).toBe('PARTIALLY_PAID');
    await invoiceService.settleInvoicePayment(payment(invoice.id, 602, 60));
    expect(store.invoices.get(invoice.id)!.status).toBe('PAID');

    // The second instalment increments the ledger row instead of overwriting it.
    const second = store.settlementUpserts[1]!.update as Record<string, unknown>;
    expect(second.gross_amount).toEqual({ increment: 60 });
    expect(second.net_amount).toEqual({ increment: 60 });
  });

  it('records a reconciliation row instead of swallowing a failed settlement', async () => {
    const result = await invoiceService.settleInvoicePayment(payment(9999, 701));
    expect(result.applied).toBe(false);
    expect(store.recons.size).toBe(1);
    const recon = Array.from(store.recons.values())[0]!;
    expect(recon.status).toBe('OPEN');
    expect(String(recon.provider_transaction_id)).toBe('invoice-payment:701');
    expect(String(recon.notes)).toMatch(/invoice settlement failed/);
  });

  it('reconciles a stranded payment sweep and leaves applied ones alone', async () => {
    seedVendor(10, 'Acme Clinic');
    const stranded = seedInvoice({ status: 'SENT', total_amount: 100, balance_amount: 100, amount_paid: 0 });
    const settled = seedInvoice({ status: 'PAID', total_amount: 50, balance_amount: 0, amount_paid: 50 });
    store.transactions.push(
      { id: 801, invoice_id: stranded.id, amount: 100, currency: 'NGN', gateway: 'PAYSTACK', gateway_reference: 'REF-801', status: 'SUCCESS', updated_at: new Date('2026-10-27') },
      { id: 802, invoice_id: settled.id, amount: 50, currency: 'NGN', gateway: 'PAYSTACK', gateway_reference: 'REF-802', status: 'SUCCESS', updated_at: new Date('2026-10-27') },
    );
    store.events.set(`invoice:${settled.id}:payment:802`, { event_key: `invoice:${settled.id}:payment:802` });

    const result = await invoiceService.reconcileInvoicePayments();
    expect(result).toEqual({ scanned: 2, applied: 1, failed: 0 });
    expect(store.invoices.get(stranded.id)!.status).toBe('PAID');
    expect(store.settlementUpserts).toHaveLength(1);

    // Second tick: the applied payment now has its event, nothing to retry.
    const again = await invoiceService.reconcileInvoicePayments();
    expect(again).toEqual({ scanned: 2, applied: 0, failed: 0 });
  });
});

describe('invoice refunds', () => {
  it('reverses a paid invoice and cancels the vendor receivable', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'SENT', total_amount: 100, balance_amount: 100, amount_paid: 0 });
    await invoiceService.settleInvoicePayment({
      invoiceId: invoice.id, paymentTransactionId: 901, amount: 100, currency: 'NGN', gateway: 'PAYSTACK', reference: 'REF-901',
    });
    expect(store.invoices.get(invoice.id)!.status).toBe('PAID');

    const result = await invoiceService.refundInvoicePayment({
      invoiceId: invoice.id, actorUserId: 10, actorRole: 'VENDOR', reason: 'Customer returned the work',
    });
    expect(result.settlement).toBe('CANCELLED');
    expect(store.invoices.get(invoice.id)!.status).toBe('REFUNDED');
    const receivable = store.settlements.get(`invoice:${invoice.id}`)!;
    expect(receivable.status).toBe('CANCELLED');
    expect(Number(receivable.net_amount)).toBe(0);
    expect(store.events.has(`invoice:${invoice.id}:refund`)).toBe(true);
  });

  it('marks an already-paid-out receivable REVERSED for recovery', async () => {
    seedVendor(10, 'Acme Clinic');
    const invoice = seedInvoice({ status: 'SENT', total_amount: 100, balance_amount: 100, amount_paid: 0 });
    await invoiceService.settleInvoicePayment({
      invoiceId: invoice.id, paymentTransactionId: 902, amount: 100, currency: 'NGN', gateway: 'PAYSTACK', reference: 'REF-902',
    });
    store.settlements.get(`invoice:${invoice.id}`)!.status = 'COMPLETED';

    const result = await invoiceService.refundInvoicePayment({
      invoiceId: invoice.id, actorUserId: null as unknown as number, actorRole: 'SUPER_ADMIN', reason: 'Chargeback accepted',
    });
    expect(result.settlement).toBe('REVERSED');
    const receivable = store.settlements.get(`invoice:${invoice.id}`)!;
    expect(receivable.status).toBe('REVERSED');
    expect(receivable.review_flag).toBe('INVOICE_REFUND');
  });

  it('refuses to refund an unpaid invoice or another vendor\'s invoice', async () => {
    seedVendor(10, 'Acme Clinic');
    const unpaid = seedInvoice({ status: 'SENT', total_amount: 100, balance_amount: 100 });
    await expect(invoiceService.refundInvoicePayment({
      invoiceId: unpaid.id, actorUserId: 10, actorRole: 'VENDOR', reason: 'no money received',
    })).rejects.toThrow(/Only a fully paid invoice/);

    const paid = seedInvoice({ status: 'PAID', total_amount: 100, balance_amount: 0, amount_paid: 100 });
    await expect(invoiceService.refundInvoicePayment({
      invoiceId: paid.id, actorUserId: 99, actorRole: 'VENDOR', reason: 'not mine',
    })).rejects.toThrow(/another vendor/);
  });
});
