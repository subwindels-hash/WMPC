import { describe, expect, it, vi, beforeEach } from 'vitest';

// ---- Shared mock state + helpers (hoisted so vi.mock factories can use them) ----

const { store, makeDbtx, createError } = vi.hoisted(() => {
  function createError(status: number, code: string, message: string) {
    const err = new Error(message) as Error & { status: number; code: string };
    err.status = status;
    err.code = code;
    return err;
  }

  const store = {
    invoices: new Map<number, Record<string, unknown>>(),
    vendors: new Map<number, { id: number; user_id: number; tenant_id: number | null; business_name: string; is_verified: boolean }>(),
    users: new Map<number, { id: number; email: string; tenant_id: number | null }>(),
    settlements: new Map<string, Record<string, unknown>>(),
    events: new Map<string, Record<string, unknown>>(),
    nextInvoiceId: 1,
    nextItemId: 1,
  };

  // Minimal Prisma `where` matcher: equality plus the `{ not: value }` filter
  // the customer invoice list uses to exclude drafts.
  function matchesWhere(row: Record<string, unknown>, where?: Record<string, unknown>) {
    if (!where) return true;
    return Object.entries(where).every(([key, expected]) => {
      const actual = row[key];
      if (expected && typeof expected === 'object' && !Array.isArray(expected) && 'not' in (expected as object)) {
        return actual !== (expected as { not: unknown }).not;
      }
      return actual === expected;
    });
  }

  function makeDbtx() {
    return {
      vendorProfile: {
        findUnique: async ({ where }: { where: { user_id: number } }) => store.vendors.get(where.user_id) ?? null,
      },
      user: {
        findFirst: async ({ where }: { where: { email: string } }) => {
          const found = Array.from(store.users.values()).find((u) => u.email === where.email);
          return found ?? null;
        },
        findUnique: async ({ where }: { where: { id: number } }) => store.users.get(where.id) ?? null,
      },
      invoice: {
        findUnique: async ({ where }: { where: { id: number } }) => {
          const inv = store.invoices.get(where.id);
          return inv ? { ...inv } : null;
        },
        // Honour the `where` shape the service actually sends, so a filter the
        // service relies on (e.g. "never list drafts") is genuinely exercised
        // instead of being silently ignored by the stub.
        findMany: async ({ where }: { where?: Record<string, unknown> } = {}) => {
          const rows = Array.from(store.invoices.values()).filter((invoice) => matchesWhere(invoice, where));
          return rows.map((invoice) => ({ ...invoice }));
        },
        count: async ({ where }: { where?: Record<string, unknown> } = {}) =>
          Array.from(store.invoices.values()).filter((invoice) => matchesWhere(invoice, where)).length,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const id = store.nextInvoiceId++;
          const inv = { id, ...data, amount_paid: data.amount_paid ?? 0, paid_at: data.paid_at ?? null, sent_at: data.sent_at ?? null, viewed_at: data.viewed_at ?? null, items: [], payments: [] };
          store.invoices.set(id, inv);
          return { ...inv };
        },
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          const inv = store.invoices.get(where.id);
          if (!inv) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
          Object.assign(inv, data);
          return { ...inv };
        },
        updateMany: async () => ({ count: 0 }),
      },
      invoiceItem: {
        findMany: async () => [],
        createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
          for (const item of data) {
            const id = store.nextItemId++;
            item.id = id;
            const inv = store.invoices.get(item.invoice_id as number);
            if (inv) (inv.items as unknown[]).push({ ...item });
          }
          return { count: data.length };
        },
        deleteMany: async () => ({ count: 0 }),
      },
      paymentTransaction: { findUnique: async () => null, create: async () => ({ id: 999 }) },
      vendorSettlement: {
        upsert: async ({ where, create, update }: { where: { settlement_key: string }; create: Record<string, unknown>; update?: Record<string, unknown> }) => {
          const existing = store.settlements.get(where.settlement_key);
          const record = existing ?? create;
          if (update) Object.assign(record, update);
          store.settlements.set(where.settlement_key, record);
          return { ...record };
        },
      },
      financialDomainEvent: {
        // applyInvoicePayment claims the (invoice, payment transaction) pair by
        // event_key before touching money; a replay must find the existing row
        // and become a no-op rather than reducing the balance twice.
        findUnique: async ({ where }: { where: { event_key: string } }) => store.events.get(where.event_key) ?? null,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const key = String(data.event_key);
          if (store.events.has(key)) throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
          store.events.set(key, data);
          return { ...data };
        },
      },
      auditLog: { create: async () => ({}) },
      $transaction: async (fn: (tx: ReturnType<typeof makeDbtx>) => Promise<unknown>) => fn(makeDbtx()),
    };
  }

  return { store, makeDbtx, createError };
});

// ---- Mock the Prisma + service dependencies ----

vi.mock('@prisma/client', () => ({ PrismaClient: class { constructor() {} } }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: vi.fn() }));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));
vi.mock('../src/services/notification.service.js', () => ({ notify: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../src/services/paymentGateway.service.js', () => ({
  gateways: { PAYSTACK: { isConfigured: () => true }, FLUTTERWAVE: { isConfigured: () => true } },
  initializePayment: vi.fn().mockResolvedValue({ authorizationUrl: 'https://pay.example/auth', reference: 'REF-1' }),
}));
vi.mock('../src/middleware/errorHandler.js', () => ({ createError }));
vi.mock('../src/config/database.js', () => ({
  withTenantId: (data: Record<string, unknown>) => data,
  withTenantContext: async (_ctx: unknown, fn: (dbtx: unknown) => Promise<unknown>) => fn(makeDbtx()),
  getServiceContext: () => ({}),
  withFreshTenantContext: async (_ctx: unknown, fn: (dbtx: unknown) => Promise<unknown>) => fn(makeDbtx()),
}));

import * as invoiceService from '../src/services/invoices/invoice.service.js';

function seedVendor(user_id: number, business_name: string, is_verified = true) {
  store.vendors.set(user_id, { id: user_id, user_id, tenant_id: null, business_name, is_verified });
}
function seedUser(id: number, email: string) {
  store.users.set(id, { id, email, tenant_id: null });
}

beforeEach(() => {
  store.invoices.clear();
  store.vendors.clear();
  store.users.clear();
  store.settlements.clear();
  store.events.clear();
  store.nextInvoiceId = 1;
  store.nextItemId = 1;
});

describe('invoice.service — create / issue / payment / isolation', () => {
  it('creates an invoice with computed totals and items', async () => {
    seedVendor(10, 'Acme Clinic');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe',
      customerEmail: 'jane@example.com',
      currency: 'NGN',
      items: [
        { description: 'Consultation', quantity: 2, unit_price: 50, tax_rate: 10 },
        { description: 'Report', quantity: 1, unit_price: 80, discount_amount: 10, tax_rate: 0 },
      ],
      feeAmount: 5,
    });
    expect(inv.status).toBe('DRAFT');
    expect(inv.currency).toBe('NGN');
    expect(inv.subtotal).toBe(170);
    expect(inv.tax_amount).toBe(10);
    expect(inv.total_amount).toBe(185);
    expect(inv.balance_amount).toBe(185);
    expect(inv.items).toHaveLength(2);
    expect(inv.vendor_business_name).toBe('Acme Clinic');
    expect(inv.invoice_number).toMatch(/^INV-10-/);
  });

  it('links a matching registered customer by email', async () => {
    seedVendor(10, 'Acme Clinic');
    seedUser(77, 'jane@example.com');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe',
      customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 10 }],
    });
    expect(inv.customer_id).toBe(77);
  });

  it('issues a draft invoice → SENT with a secure token', async () => {
    seedVendor(10, 'Acme Clinic');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 10 }],
    });
    const result = await invoiceService.issueInvoice(10, inv.id);
    expect(result.invoice.status).toBe('SENT');
    expect(result.invoice.sent_at).toBeInstanceOf(Date);
    expect(result.accessToken).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects issuing from a non-approved vendor', async () => {
    seedVendor(10, 'Acme Clinic', false);
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 10 }],
    });
    await expect(invoiceService.issueInvoice(10, inv.id)).rejects.toThrow(/approved/);
  });

  it('applies a verified payment → PAID and records a settlement', async () => {
    seedVendor(10, 'Acme Clinic');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 100 }],
    });
    await invoiceService.applyInvoicePayment({
      invoiceId: inv.id, paymentTransactionId: 1, amount: 100, currency: 'NGN', gateway: 'PAYSTACK', reference: 'REF-1', paidAt: new Date(),
    });
    const after = await invoiceService.getInvoiceForVendor(10, inv.id);
    expect(after.status).toBe('PAID');
    expect(after.amount_paid).toBe(100);
    expect(after.balance_amount).toBe(0);
    expect(after.paid_at).toBeInstanceOf(Date);
    expect(store.settlements.has(`invoice:${inv.id}`)).toBe(true);
    expect(store.events.has(`invoice:${inv.id}:payment:1`)).toBe(true);
  });

  it('supports partial payment → PARTIALLY_PAID with remaining balance', async () => {
    seedVendor(10, 'Acme Clinic');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 100 }],
    });
    await invoiceService.applyInvoicePayment({ invoiceId: inv.id, paymentTransactionId: 1, amount: 40, currency: 'NGN', gateway: 'PAYSTACK', reference: 'REF-1', paidAt: new Date() });
    const after = await invoiceService.getInvoiceForVendor(10, inv.id);
    expect(after.status).toBe('PARTIALLY_PAID');
    expect(after.amount_paid).toBe(40);
    expect(after.balance_amount).toBe(60);
    expect(after.paid_at).toBeNull();
  });

  it('enforces vendor isolation — another vendor cannot read the invoice', async () => {
    seedVendor(10, 'Acme Clinic');
    seedVendor(20, 'Other Vendor');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 10 }],
    });
    await expect(invoiceService.getInvoiceForVendor(20, inv.id)).rejects.toThrow(/another vendor/);
  });

  it('enforces customer isolation — another customer cannot read the invoice', async () => {
    seedVendor(10, 'Acme Clinic');
    seedUser(77, 'jane@example.com');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 10 }],
    });
    // The invoice must be issued first: a draft is not customer-visible at all.
    await invoiceService.issueInvoice(10, inv.id);
    await expect(invoiceService.getInvoiceForCustomer(99, inv.id)).rejects.toThrow(/not addressed to you/);
    expect((await invoiceService.getInvoiceForCustomer(77, inv.id)).id).toBe(inv.id);
  });

  it('hides draft invoices from the customer and refuses to charge them', async () => {
    seedVendor(10, 'Acme Clinic');
    seedUser(77, 'jane@example.com');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 10 }],
    });

    // Not in the list, not readable by id, and not payable.
    const listed = await invoiceService.getCustomerInvoices(77, {});
    expect(listed.items.map((item) => item.id)).not.toContain(inv.id);
    const filtered = await invoiceService.getCustomerInvoices(77, { status: 'DRAFT' });
    expect(filtered.items).toHaveLength(0);
    await expect(invoiceService.getInvoiceForCustomer(77, inv.id)).rejects.toThrow(/Invoice not found/);
    await expect(invoiceService.initiateInvoicePayment(77, inv.id, 'PAYSTACK')).rejects.toThrow(/not been issued/);

    // Once issued it becomes visible and payable.
    await invoiceService.issueInvoice(10, inv.id);
    const afterIssue = await invoiceService.getCustomerInvoices(77, {});
    expect(afterIssue.items.map((item) => item.id)).toContain(inv.id);
    expect((await invoiceService.getInvoiceForCustomer(77, inv.id)).id).toBe(inv.id);
  });

  it('rejects editing a non-draft invoice', async () => {
    seedVendor(10, 'Acme Clinic');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 10 }],
    });
    await invoiceService.issueInvoice(10, inv.id);
    await expect(invoiceService.updateInvoice(10, inv.id, {
      customerName: 'Jane', customerEmail: 'jane@example.com',
      items: [{ description: 'Y', quantity: 1, unit_price: 20 }],
    })).rejects.toThrow(/Only draft invoices/);
  });

  it('blocks paying a cancelled invoice', async () => {
    seedVendor(10, 'Acme Clinic');
    seedUser(77, 'jane@example.com');
    const inv = await invoiceService.createInvoice(10, {
      customerName: 'Jane Doe', customerEmail: 'jane@example.com',
      items: [{ description: 'X', quantity: 1, unit_price: 10 }],
    });
    await invoiceService.cancelInvoice(10, inv.id);
    await expect(invoiceService.initiateInvoicePayment(77, inv.id, 'PAYSTACK')).rejects.toThrow(/cancelled/);
  });
});
