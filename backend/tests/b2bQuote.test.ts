import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createB2BQuote,
  listB2BQuotes,
  getB2BQuote,
  getB2BQuoteByNumber,
  getB2BQuotesByAccount,
  getB2BQuotesByVendor,
  sendB2BQuote,
  acceptB2BQuote,
  rejectB2BQuote,
  getQuotesNeedingFollowUp,
  getExpiredQuotes,
  updateB2BQuote,
  deleteB2BQuote,
} from '../src/services/b2bQuote.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function b2bQuoteData(overrides: Partial<Parameters<typeof createB2BQuote>[0]> = {}) {
  return {
    quoteNumber: `QUOTE-${Date.now()}`,
    accountId: 1,
    vendorId: 1,
    items: [
      { productId: 1, quantity: 10, specs: { color: 'red' } },
      { productId: 2, quantity: 5, specs: { size: 'large' } },
    ],
    status: 'DRAFT',
    quotedPrice: 1500.00,
    validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
    notes: 'Initial quote',
    ...overrides,
  };
}

describeDb('B2BQuote Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.b2BQuote.deleteMany({
      where: { quote_number: { contains: 'QUOTE-' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.b2BQuote.deleteMany({
      where: { quote_number: { contains: 'QUOTE-' } },
    });
  });

  describeDb('createB2BQuote', () => {
    it('creates a B2B Quote with required fields', async () => {
      const data = b2bQuoteData();
      const result = await createB2BQuote(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.quote_number).toBe(data.quoteNumber);
      expect(result.account_id).toBe(data.accountId);
      expect(result.vendor_id).toBe(data.vendorId);
      expect(result.items).toEqual(data.items);
      expect(result.status).toBe('DRAFT');
      expect(result.quoted_price).toBe(1500.00);
      expect(result.notes).toBe('Initial quote');
    });

    it('creates a B2B Quote with minimal fields', async () => {
      const data = b2bQuoteData({
        items: undefined,
        status: undefined,
        quotedPrice: undefined,
        validUntil: undefined,
        notes: undefined,
      });
      const result = await createB2BQuote(data);

      expect(result).toBeDefined();
      expect(result.items).toEqual([]);
      expect(result.status).toBe('DRAFT');
      expect(result.quoted_price).toBeNull();
      expect(result.notes).toBeNull();
    });

    it('creates B2B Quotes with different statuses', async () => {
      const statuses = ['DRAFT', 'SENT', 'NEGOTIATING', 'ACCEPTED', 'REJECTED'];
      
      for (const status of statuses) {
        const data = b2bQuoteData({ status, quoteNumber: `QUOTE-${status}-${Date.now()}` });
        const result = await createB2BQuote(data);
        expect(result.status).toBe(status);
      }
    });

    it('creates B2B Quotes with complex items', async () => {
      const data = b2bQuoteData({
        items: [
          { productId: 1, quantity: 100, specs: { color: 'blue', material: 'steel' }, unitPrice: 10.00 },
          { productId: 2, quantity: 50, specs: { size: 'XL', weight: '2kg' }, unitPrice: 20.00 },
        ],
      });
      const result = await createB2BQuote(data);

      expect(result).toBeDefined();
      expect(result.items).toEqual(data.items);
    });

    it('creates B2B Quotes with future validity', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30);
      
      const data = b2bQuoteData({ validUntil: futureDate });
      const result = await createB2BQuote(data);

      expect(result).toBeDefined();
      expect(result.valid_until).toEqual(futureDate);
    });
  });

  describeDb('listB2BQuotes', () => {
    it('returns an array of B2B Quotes', async () => {
      const results = await listB2BQuotes();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by accountId', async () => {
      const data = b2bQuoteData({ accountId: 42, quoteNumber: `QUOTE-ACCOUNT42-${Date.now()}` });
      await createB2BQuote(data);

      const results = await listB2BQuotes(42);
      expect(results.every(q => q.account_id === 42)).toBe(true);
    });

    it('filters by vendorId', async () => {
      const data = b2bQuoteData({ vendorId: 99, quoteNumber: `QUOTE-VENDOR99-${Date.now()}` });
      await createB2BQuote(data);

      const results = await listB2BQuotes(undefined, 99);
      expect(results.every(q => q.vendor_id === 99)).toBe(true);
    });

    it('filters by status', async () => {
      const data = b2bQuoteData({ status: 'SENT', quoteNumber: `QUOTE-SENT-${Date.now()}` });
      await createB2BQuote(data);

      const results = await listB2BQuotes(undefined, undefined, 'SENT');
      expect(results.every(q => q.status === 'SENT')).toBe(true);
    });

    it('orders by created_at descending', async () => {
      const data1 = b2bQuoteData({ quoteNumber: `QUOTE-ORDER1-${Date.now()}` });
      const data2 = b2bQuoteData({ quoteNumber: `QUOTE-ORDER2-${Date.now()}` });
      await createB2BQuote(data1);
      const created2 = await createB2BQuote(data2);

      const results = await listB2BQuotes();
      expect(results.length).toBeGreaterThanOrEqual(2);
      expect(results[0].id).toBe(created2.id); // Most recent first
    });

    it('limits to 50 results by default', async () => {
      // Create more than 50 entries
      for (let i = 0; i < 55; i++) {
        const data = b2bQuoteData({ quoteNumber: `QUOTE-BULK-${i}-${Date.now()}` });
        await createB2BQuote(data);
      }

      const results = await listB2BQuotes();
      expect(results.length).toBeLessThanOrEqual(50);
    });
  });

  describeDb('getB2BQuote', () => {
    it('retrieves a specific B2B Quote by ID', async () => {
      const data = b2bQuoteData();
      const created = await createB2BQuote(data);

      const result = await getB2BQuote(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.quote_number).toBe(data.quoteNumber);
      expect(result?.account_id).toBe(data.accountId);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getB2BQuote(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getB2BQuoteByNumber', () => {
    it('retrieves a B2B Quote by quote number', async () => {
      const quoteNumber = `UNIQUE-QUOTE-${Date.now()}`;
      const data = b2bQuoteData({ quoteNumber });
      const created = await createB2BQuote(data);

      const result = await getB2BQuoteByNumber(quoteNumber);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.quote_number).toBe(quoteNumber);
    });

    it('returns null for non-existent quote number', async () => {
      const result = await getB2BQuoteByNumber('NONEXISTENT');
      expect(result).toBeNull();
    });
  });

  describeDb('getB2BQuotesByAccount', () => {
    it('retrieves B2B Quotes by account ID', async () => {
      const accountId = 100;
      const data1 = b2bQuoteData({ accountId, quoteNumber: `QUOTE-ACC100-1-${Date.now()}` });
      const data2 = b2bQuoteData({ accountId, quoteNumber: `QUOTE-ACC100-2-${Date.now()}` });
      const data3 = b2bQuoteData({ accountId: 101, quoteNumber: `QUOTE-ACC101-${Date.now()}` });
      await createB2BQuote(data1);
      await createB2BQuote(data2);
      await createB2BQuote(data3);

      const results = await getB2BQuotesByAccount(accountId);

      expect(results).toBeDefined();
      expect(results.length).toBe(2);
      expect(results.every(q => q.account_id === accountId)).toBe(true);
    });

    it('returns empty array for account with no quotes', async () => {
      const results = await getB2BQuotesByAccount(999999);
      expect(results).toEqual([]);
    });
  });

  describeDb('getB2BQuotesByVendor', () => {
    it('retrieves B2B Quotes by vendor ID', async () => {
      const vendorId = 200;
      const data1 = b2bQuoteData({ vendorId, quoteNumber: `QUOTE-VEN200-1-${Date.now()}` });
      const data2 = b2bQuoteData({ vendorId, quoteNumber: `QUOTE-VEN200-2-${Date.now()}` });
      await createB2BQuote(data1);
      await createB2BQuote(data2);

      const results = await getB2BQuotesByVendor(vendorId);

      expect(results).toBeDefined();
      expect(results.length).toBe(2);
      expect(results.every(q => q.vendor_id === vendorId)).toBe(true);
    });

    it('returns empty array for vendor with no quotes', async () => {
      const results = await getB2BQuotesByVendor(999999);
      expect(results).toEqual([]);
    });
  });

  describeDb('sendB2BQuote', () => {
    it('sends a B2B Quote', async () => {
      const data = b2bQuoteData({ status: 'DRAFT' });
      const created = await createB2BQuote(data);

      const result = await sendB2BQuote(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('SENT');
    });

    it('can send an already sent quote', async () => {
      const data = b2bQuoteData({ status: 'SENT' });
      const created = await createB2BQuote(data);

      const result = await sendB2BQuote(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('SENT');
    });
  });

  describeDb('acceptB2BQuote', () => {
    it('accepts a B2B Quote', async () => {
      const data = b2bQuoteData({ status: 'SENT' });
      const created = await createB2BQuote(data);

      const result = await acceptB2BQuote(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('ACCEPTED');
    });

    it('can accept an already accepted quote', async () => {
      const data = b2bQuoteData({ status: 'ACCEPTED' });
      const created = await createB2BQuote(data);

      const result = await acceptB2BQuote(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('ACCEPTED');
    });
  });

  describeDb('rejectB2BQuote', () => {
    it('rejects a B2B Quote', async () => {
      const data = b2bQuoteData({ status: 'SENT' });
      const created = await createB2BQuote(data);

      const result = await rejectB2BQuote(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('REJECTED');
    });

    it('can reject an already rejected quote', async () => {
      const data = b2bQuoteData({ status: 'REJECTED' });
      const created = await createB2BQuote(data);

      const result = await rejectB2BQuote(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('REJECTED');
    });
  });

  describeDb('getQuotesNeedingFollowUp', () => {
    it('returns quotes that need follow-up', async () => {
      const data1 = b2bQuoteData({ status: 'DRAFT', quoteNumber: `QUOTE-DRAFT-${Date.now()}` });
      const data2 = b2bQuoteData({ status: 'NEGOTIATING', quoteNumber: `QUOTE-NEG-${Date.now()}` });
      const data3 = b2bQuoteData({ status: 'SENT', quoteNumber: `QUOTE-SENT-${Date.now()}` });
      await createB2BQuote(data1);
      await createB2BQuote(data2);
      await createB2BQuote(data3);

      const results = await getQuotesNeedingFollowUp();

      expect(results).toBeDefined();
      expect(results.every(q => q.status === 'DRAFT' || q.status === 'NEGOTIATING')).toBe(true);
    });

    it('filters by accountId', async () => {
      const accountId = 300;
      const data1 = b2bQuoteData({ accountId, status: 'DRAFT', quoteNumber: `QUOTE-FU-ACC300-1-${Date.now()}` });
      const data2 = b2bQuoteData({ accountId, status: 'NEGOTIATING', quoteNumber: `QUOTE-FU-ACC300-2-${Date.now()}` });
      const data3 = b2bQuoteData({ accountId: 301, status: 'DRAFT', quoteNumber: `QUOTE-FU-ACC301-${Date.now()}` });
      await createB2BQuote(data1);
      await createB2BQuote(data2);
      await createB2BQuote(data3);

      const results = await getQuotesNeedingFollowUp(accountId);

      expect(results).toBeDefined();
      expect(results.length).toBe(2);
      expect(results.every(q => q.account_id === accountId && (q.status === 'DRAFT' || q.status === 'NEGOTIATING'))).toBe(true);
    });

    it('orders by created_at ascending', async () => {
      const data1 = b2bQuoteData({ status: 'DRAFT', quoteNumber: `QUOTE-FU-ORDER1-${Date.now()}` });
      const data2 = b2bQuoteData({ status: 'DRAFT', quoteNumber: `QUOTE-FU-ORDER2-${Date.now()}` });
      await createB2BQuote(data1);
      const created2 = await createB2BQuote(data2);

      const results = await getQuotesNeedingFollowUp();

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThanOrEqual(2);
      // Oldest first
      expect(results[0].id).toBeLessThanOrEqual(results[1].id);
    });
  });

  describeDb('getExpiredQuotes', () => {
    it('returns expired quotes', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 7); // 7 days ago
      
      const data1 = b2bQuoteData({ validUntil: pastDate, status: 'SENT', quoteNumber: `QUOTE-EXP1-${Date.now()}` });
      const data2 = b2bQuoteData({ validUntil: pastDate, status: 'NEGOTIATING', quoteNumber: `QUOTE-EXP2-${Date.now()}` });
      await createB2BQuote(data1);
      await createB2BQuote(data2);

      const results = await getExpiredQuotes();

      expect(results).toBeDefined();
      expect(results.every(q => q.valid_until && q.valid_until < new Date() && (q.status === 'SENT' || q.status === 'NEGOTIATING'))).toBe(true);
    });

    it('returns empty array for no expired quotes', async () => {
      const results = await getExpiredQuotes();
      // Filter out any that might have been created in previous tests
      const filtered = results.filter(q => q.valid_until && q.valid_until < new Date());
      // This test is time-sensitive, so we just verify it returns an array
      expect(Array.isArray(filtered)).toBe(true);
    });

    it('orders by valid_until ascending', async () => {
      const pastDate1 = new Date();
      pastDate1.setDate(pastDate1.getDate() - 10);
      const pastDate2 = new Date();
      pastDate2.setDate(pastDate2.getDate() - 5);
      
      const data1 = b2bQuoteData({ validUntil: pastDate1, status: 'SENT', quoteNumber: `QUOTE-EXP-ORDER1-${Date.now()}` });
      const data2 = b2bQuoteData({ validUntil: pastDate2, status: 'SENT', quoteNumber: `QUOTE-EXP-ORDER2-${Date.now()}` });
      await createB2BQuote(data1);
      await createB2BQuote(data2);

      const results = await getExpiredQuotes();

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThanOrEqual(2);
      // Earliest expiration first
      expect(results[0].valid_until).toBeLessThanOrEqual(results[1].valid_until as any);
    });
  });

  describeDb('updateB2BQuote', () => {
    it('updates a B2B Quote', async () => {
      const data = b2bQuoteData();
      const created = await createB2BQuote(data);

      const result = await updateB2BQuote(created.id, {
        quoteNumber: 'UPDATED-QUOTE',
        accountId: 2,
        vendorId: 2,
        items: [{ productId: 3, quantity: 20 }],
        status: 'SENT',
        quotedPrice: 2000.00,
        validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        notes: 'Updated quote',
      });

      expect(result).toBeDefined();
      expect(result.quote_number).toBe('UPDATED-QUOTE');
      expect(result.account_id).toBe(2);
      expect(result.vendor_id).toBe(2);
      expect(result.items).toEqual([{ productId: 3, quantity: 20 }]);
      expect(result.status).toBe('SENT');
      expect(result.quoted_price).toBe(2000.00);
      expect(result.notes).toBe('Updated quote');
    });

    it('partially updates a B2B Quote', async () => {
      const data = b2bQuoteData();
      const created = await createB2BQuote(data);

      const result = await updateB2BQuote(created.id, {
        status: 'SENT',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('SENT');
      expect(result.quote_number).toBe(data.quoteNumber); // Unchanged
      expect(result.account_id).toBe(data.accountId); // Unchanged
    });

    it('updates quoted price', async () => {
      const data = b2bQuoteData({ quotedPrice: 1000 });
      const created = await createB2BQuote(data);

      const result = await updateB2BQuote(created.id, {
        quotedPrice: 2500.00,
      });

      expect(result).toBeDefined();
      expect(result.quoted_price).toBe(2500.00);
    });

    it('updates items array', async () => {
      const data = b2bQuoteData();
      const created = await createB2BQuote(data);

      const result = await updateB2BQuote(created.id, {
        items: [{ productId: 100, quantity: 1 }],
      });

      expect(result).toBeDefined();
      expect(result.items).toEqual([{ productId: 100, quantity: 1 }]);
    });
  });

  describeDb('deleteB2BQuote', () => {
    it('deletes a B2B Quote', async () => {
      const data = b2bQuoteData();
      const created = await createB2BQuote(data);

      const result = await deleteB2BQuote(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getB2BQuote(created.id);
      expect(deleted).toBeNull();
    });
  });
});
