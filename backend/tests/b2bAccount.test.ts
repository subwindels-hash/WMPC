import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createB2BAccount,
  listB2BAccounts,
  getB2BAccount,
  getB2BAccountByRegNumber,
  getB2BAccountsByOwner,
  approveB2BAccount,
  suspendB2BAccount,
  updateCreditLimit,
  updateB2BAccount,
  deleteB2BAccount,
} from '../src/services/b2bAccount.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function b2bAccountData(overrides: Partial<Parameters<typeof createB2BAccount>[0]> = {}) {
  return {
    companyName: `Test Company ${Date.now()}`,
    regNumber: `REG-${Date.now()}`,
    contactEmail: `test-${Date.now()}@example.com`,
    contactPhone: `+1-555-${Date.now().toString().slice(-4)}`,
    creditLimit: 10000.00,
    paymentTerms: 'NET_30',
    status: 'PENDING',
    ownerId: 1,
    ...overrides,
  };
}

describeDb('B2BAccount Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.b2BAccount.deleteMany({
      where: { contact_email: { contains: 'test-' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.b2BAccount.deleteMany({
      where: { contact_email: { contains: 'test-' } },
    });
  });

  describeDb('createB2BAccount', () => {
    it('creates a B2B Account with required fields', async () => {
      const data = b2bAccountData();
      const result = await createB2BAccount(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.company_name).toBe(data.companyName);
      expect(result.reg_number).toBe(data.regNumber);
      expect(result.contact_email).toBe(data.contactEmail);
      expect(result.contact_phone).toBe(data.contactPhone);
      expect(result.credit_limit).toBe(10000.00);
      expect(result.payment_terms).toBe('NET_30');
      expect(result.status).toBe('PENDING');
      expect(result.owner_id).toBe(1);
    });

    it('creates a B2B Account with minimal fields', async () => {
      const data = b2bAccountData({
        regNumber: undefined,
        contactPhone: undefined,
        creditLimit: undefined,
        paymentTerms: undefined,
        status: undefined,
      });
      const result = await createB2BAccount(data);

      expect(result).toBeDefined();
      expect(result.reg_number).toBeNull();
      expect(result.contact_phone).toBeNull();
      expect(result.credit_limit).toBe(0.00);
      expect(result.payment_terms).toBe('NET_30');
      expect(result.status).toBe('PENDING');
    });

    it('creates B2B Accounts with different payment terms', async () => {
      const terms = ['NET_30', 'NET_60', 'NET_90'];
      
      for (const term of terms) {
        const data = b2bAccountData({
          paymentTerms: term,
          contactEmail: `test-${term}-${Date.now()}@example.com`,
        });
        const result = await createB2BAccount(data);
        expect(result.payment_terms).toBe(term);
      }
    });

    it('creates B2B Accounts with different statuses', async () => {
      const statuses = ['PENDING', 'APPROVED', 'SUSPENDED'];
      
      for (const status of statuses) {
        const data = b2bAccountData({
          status,
          contactEmail: `test-${status}-${Date.now()}@example.com`,
        });
        const result = await createB2BAccount(data);
        expect(result.status).toBe(status);
      }
    });

    it('creates B2B Accounts with different credit limits', async () => {
      const limits = [0, 5000, 10000, 50000, 100000];
      
      for (const limit of limits) {
        const data = b2bAccountData({
          creditLimit: limit,
          contactEmail: `test-limit-${limit}-${Date.now()}@example.com`,
        });
        const result = await createB2BAccount(data);
        expect(result.credit_limit).toBe(limit);
      }
    });
  });

  describeDb('listB2BAccounts', () => {
    it('returns an array of B2B Accounts', async () => {
      const results = await listB2BAccounts();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by status', async () => {
      const data = b2bAccountData({ status: 'APPROVED', contactEmail: `approved-${Date.now()}@example.com` });
      await createB2BAccount(data);

      const results = await listB2BAccounts('APPROVED');
      expect(results.every(a => a.status === 'APPROVED')).toBe(true);
    });

    it('filters by ownerId', async () => {
      const data = b2bAccountData({ ownerId: 42, contactEmail: `owner42-${Date.now()}@example.com` });
      await createB2BAccount(data);

      const results = await listB2BAccounts(undefined, 42);
      expect(results.every(a => a.owner_id === 42)).toBe(true);
    });

    it('filters by search term', async () => {
      const searchTerm = 'Special Company';
      const data = b2bAccountData({ companyName: searchTerm, contactEmail: `search-${Date.now()}@example.com` });
      await createB2BAccount(data);

      const results = await listB2BAccounts(undefined, undefined, searchTerm);
      expect(results.every(a => 
        a.company_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.reg_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.contact_email.toLowerCase().includes(searchTerm.toLowerCase())
      )).toBe(true);
    });

    it('orders by created_at descending', async () => {
      const data1 = b2bAccountData({ contactEmail: `order1-${Date.now()}@example.com` });
      const data2 = b2bAccountData({ contactEmail: `order2-${Date.now()}@example.com` });
      await createB2BAccount(data1);
      const created2 = await createB2BAccount(data2);

      const results = await listB2BAccounts();
      expect(results.length).toBeGreaterThanOrEqual(2);
      expect(results[0].id).toBe(created2.id); // Most recent first
    });

    it('limits to 50 results by default', async () => {
      // Create more than 50 entries
      for (let i = 0; i < 55; i++) {
        const data = b2bAccountData({ contactEmail: `bulk-${i}-${Date.now()}@example.com` });
        await createB2BAccount(data);
      }

      const results = await listB2BAccounts();
      expect(results.length).toBeLessThanOrEqual(50);
    });
  });

  describeDb('getB2BAccount', () => {
    it('retrieves a specific B2B Account by ID', async () => {
      const data = b2bAccountData();
      const created = await createB2BAccount(data);

      const result = await getB2BAccount(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.company_name).toBe(data.companyName);
      expect(result?.contact_email).toBe(data.contactEmail);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getB2BAccount(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getB2BAccountByRegNumber', () => {
    it('retrieves a B2B Account by registration number', async () => {
      const regNumber = `UNIQUE-REG-${Date.now()}`;
      const data = b2bAccountData({ regNumber });
      const created = await createB2BAccount(data);

      const result = await getB2BAccountByRegNumber(regNumber);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.reg_number).toBe(regNumber);
    });

    it('returns null for non-existent registration number', async () => {
      const result = await getB2BAccountByRegNumber('NONEXISTENT');
      expect(result).toBeNull();
    });
  });

  describeDb('getB2BAccountsByOwner', () => {
    it('retrieves B2B Accounts by owner ID', async () => {
      const ownerId = 100;
      const data1 = b2bAccountData({ ownerId, contactEmail: `owner100-1-${Date.now()}@example.com` });
      const data2 = b2bAccountData({ ownerId, contactEmail: `owner100-2-${Date.now()}@example.com` });
      const data3 = b2bAccountData({ ownerId: 101, contactEmail: `owner101-${Date.now()}@example.com` });
      await createB2BAccount(data1);
      await createB2BAccount(data2);
      await createB2BAccount(data3);

      const results = await getB2BAccountsByOwner(ownerId);

      expect(results).toBeDefined();
      expect(results.length).toBe(2);
      expect(results.every(a => a.owner_id === ownerId)).toBe(true);
    });

    it('returns empty array for owner with no accounts', async () => {
      const results = await getB2BAccountsByOwner(999999);
      expect(results).toEqual([]);
    });

    it('orders by created_at descending', async () => {
      const ownerId = 200;
      const data1 = b2bAccountData({ ownerId, contactEmail: `order-owner1-${Date.now()}@example.com` });
      const data2 = b2bAccountData({ ownerId, contactEmail: `order-owner2-${Date.now()}@example.com` });
      await createB2BAccount(data1);
      const created2 = await createB2BAccount(data2);

      const results = await getB2BAccountsByOwner(ownerId);

      expect(results).toBeDefined();
      expect(results.length).toBe(2);
      expect(results[0].id).toBe(created2.id); // Most recent first
    });
  });

  describeDb('approveB2BAccount', () => {
    it('approves a B2B Account', async () => {
      const data = b2bAccountData({ status: 'PENDING' });
      const created = await createB2BAccount(data);

      const result = await approveB2BAccount(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('APPROVED');
    });

    it('can approve an already approved account', async () => {
      const data = b2bAccountData({ status: 'APPROVED' });
      const created = await createB2BAccount(data);

      const result = await approveB2BAccount(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('APPROVED');
    });
  });

  describeDb('suspendB2BAccount', () => {
    it('suspends a B2B Account', async () => {
      const data = b2bAccountData({ status: 'APPROVED' });
      const created = await createB2BAccount(data);

      const result = await suspendB2BAccount(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('SUSPENDED');
    });

    it('can suspend an already suspended account', async () => {
      const data = b2bAccountData({ status: 'SUSPENDED' });
      const created = await createB2BAccount(data);

      const result = await suspendB2BAccount(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('SUSPENDED');
    });
  });

  describeDb('updateCreditLimit', () => {
    it('updates credit limit for a B2B Account', async () => {
      const data = b2bAccountData({ creditLimit: 10000 });
      const created = await createB2BAccount(data);

      const result = await updateCreditLimit(created.id, 50000);

      expect(result).toBeDefined();
      expect(result.credit_limit).toBe(50000);
    });

    it('updates credit limit to zero', async () => {
      const data = b2bAccountData({ creditLimit: 10000 });
      const created = await createB2BAccount(data);

      const result = await updateCreditLimit(created.id, 0);

      expect(result).toBeDefined();
      expect(result.credit_limit).toBe(0);
    });
  });

  describeDb('updateB2BAccount', () => {
    it('updates a B2B Account', async () => {
      const data = b2bAccountData();
      const created = await createB2BAccount(data);

      const result = await updateB2BAccount(created.id, {
        companyName: 'Updated Company Name',
        regNumber: 'UPDATED-REG',
        contactEmail: 'updated@example.com',
        contactPhone: '+1-555-0000',
        creditLimit: 25000.00,
        paymentTerms: 'NET_60',
        status: 'APPROVED',
        ownerId: 2,
      });

      expect(result).toBeDefined();
      expect(result.company_name).toBe('Updated Company Name');
      expect(result.reg_number).toBe('UPDATED-REG');
      expect(result.contact_email).toBe('updated@example.com');
      expect(result.contact_phone).toBe('+1-555-0000');
      expect(result.credit_limit).toBe(25000.00);
      expect(result.payment_terms).toBe('NET_60');
      expect(result.status).toBe('APPROVED');
      expect(result.owner_id).toBe(2);
    });

    it('partially updates a B2B Account', async () => {
      const data = b2bAccountData();
      const created = await createB2BAccount(data);

      const result = await updateB2BAccount(created.id, {
        companyName: 'Partially Updated',
      });

      expect(result).toBeDefined();
      expect(result.company_name).toBe('Partially Updated');
      expect(result.contact_email).toBe(data.contactEmail); // Unchanged
      expect(result.credit_limit).toBe(data.creditLimit); // Unchanged
    });

    it('updates contact information', async () => {
      const data = b2bAccountData();
      const created = await createB2BAccount(data);

      const result = await updateB2BAccount(created.id, {
        contactEmail: 'new-email@example.com',
        contactPhone: '+1-555-1234',
      });

      expect(result).toBeDefined();
      expect(result.contact_email).toBe('new-email@example.com');
      expect(result.contact_phone).toBe('+1-555-1234');
    });
  });

  describeDb('deleteB2BAccount', () => {
    it('deletes a B2B Account', async () => {
      const data = b2bAccountData();
      const created = await createB2BAccount(data);

      const result = await deleteB2BAccount(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getB2BAccount(created.id);
      expect(deleted).toBeNull();
    });
  });
});
