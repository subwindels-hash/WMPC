import { expect } from 'vitest';
import { withTenantContext } from '../src/config/database.js';
import {
  acceptQuote,
  addVerificationDocument,
  adminReviewDocument,
  adminReviewVerification,
  applyForVerification,
  cancelAssignment,
  claimAssignmentCompletion,
  confirmAssignmentCompletion,
  createHireRequest,
  expireSecurityVerifications,
  getRequestForViewer,
  listSecurityListings,
  listVerifiedSecurityProviders,
  openAssignmentDispute,
  submitQuote,
  upsertSecurityListingDetail,
  upsertSecurityPolicy,
  vendorStartAssignment,
} from '../src/services/privateSecurity.service.js';
import { createServiceListing, upsertProviderProfile } from '../src/services/professionalService.service.js';
import { payOrderWithWallet } from '../src/services/order.service.js';
import { TEST_SUPER_CONTEXT, afterAllDb, beforeAllDb, describeDb, itDb, uniq } from './dbGate.js';

/**
 * Private Security Hire — full workflow against real PostgreSQL under RLS:
 * country launch policy → provider application → document review → approval
 * → listing → hire request (address privacy) → quote → accept (existing
 * order at the quote price) → wallet payment into escrow → start →
 * completion CLAIM (no payout) → customer confirmation (order completes) →
 * cancellation refund, dispute hold, suspension and licence expiry.
 *
 * Owned id range: 8693xx. Country code ZZ is used so the suite can never
 * collide with a really-launched country policy.
 */

const ADMIN = 869301;
const VENDOR = 869302;
const CUSTOMER = 869303;
const COUNTRY = 'ZZ';
const QUOTE_TOTAL = 250000;

let listingId = 0;
let requestId = 0;
let quoteId = 0;
let assignmentId = 0;
let orderId = 0;

async function raw(sql: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(sql));
}

async function rawRows<T>(sql: string): Promise<T[]> {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $queryRawUnsafe: (s: string) => Promise<T[]> }).$queryRawUnsafe(sql));
}

async function seedUsers() {
  const roles = await rawRows<{ id: number; name: string }>('SELECT id, name FROM roles');
  const roleId = (name: string) => roles.find((role) => role.name === name)?.id;
  const seed = async (id: number, email: string, role: string, first: string) => {
    await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
      VALUES (${id}, 1, '${email}', 'x', '${first}', 'Test', ${roleId(role)}, 'ACTIVE', true, NOW())
      ON CONFLICT (id) DO NOTHING`);
  };
  await seed(ADMIN, `ps-sec-admin-${ADMIN}@example.test`, 'ADMIN', 'Admin');
  await seed(VENDOR, `ps-sec-vendor-${VENDOR}@example.test`, 'VENDOR', 'Secure');
  await seed(CUSTOMER, `ps-sec-customer-${CUSTOMER}@example.test`, 'CUSTOMER', 'Client');
  await raw(`INSERT INTO vendor_profiles (tenant_id, user_id, vendor_type, business_name, what_are_you_selling, updated_at)
    VALUES (1, ${VENDOR}, 'SERVICE', 'Sentinel Guard Services Ltd', 'Licensed private security services', NOW())
    ON CONFLICT (user_id) DO NOTHING`);
  await raw(`INSERT INTO wallets (tenant_id, user_id, balance, pending_balance, frozen_balance, currency, is_frozen, updated_at)
    VALUES (1, ${CUSTOMER}, 5000000, 0, 0, 'NGN', false, NOW())
    ON CONFLICT (user_id) DO UPDATE SET balance = 5000000`);
}

async function cleanup() {
  await raw(`DELETE FROM security_assignments WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER}`);
  await raw(`DELETE FROM security_hire_requests WHERE customer_id = ${CUSTOMER}`);
  await raw(`DELETE FROM security_hire_quotes WHERE vendor_id = ${VENDOR}`);
  await raw(`DELETE FROM security_listing_details WHERE vendor_id = ${VENDOR}`);
  await raw(`DELETE FROM vendor_delivery_confirmations WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR})`);
  await raw(`DELETE FROM vendor_settlements WHERE vendor_id = ${VENDOR}`);
  await raw(`DELETE FROM disputes WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR})`);
  await raw(`DELETE FROM escrow_ledger WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR})`);
  await raw(`DELETE FROM shipments WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR})`);
  await raw(`DELETE FROM fulfilment_groups WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR})`);
  await raw(`DELETE FROM commission_records WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR})`);
  await raw(`DELETE FROM orders WHERE vendor_id = ${VENDOR}`);
  await raw(`DELETE FROM security_provider_verifications WHERE vendor_id = ${VENDOR}`);
  await raw(`DELETE FROM security_service_policies WHERE country_code = '${COUNTRY}'`);
  await raw(`DELETE FROM service_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR})`);
  await raw(`DELETE FROM booking_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR})`);
  await raw(`DELETE FROM products WHERE vendor_id = ${VENDOR}`);
  await raw(`DELETE FROM professional_service_profiles WHERE user_id = ${VENDOR}`);
  await raw(`DELETE FROM wallet_ledger WHERE wallet_id IN (SELECT id FROM wallets WHERE user_id = ${CUSTOMER})`);
  await raw(`DELETE FROM wallets WHERE user_id = ${CUSTOMER}`);
  await raw(`DELETE FROM users WHERE id IN (${ADMIN}, ${VENDOR}, ${CUSTOMER})`);
}

function future(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

describeDb('private security hire (real PostgreSQL)', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seedUsers();
    await upsertProviderProfile(VENDOR, {
      displayName: 'Sentinel Guard Services',
      headline: 'Licensed event and site security',
      categories: ['private-security-hire'],
      skills: ['event security', 'crowd control'],
      providerKind: 'BUSINESS',
      deliveryModes: ['ONSITE'],
      countryName: COUNTRY,
      stateName: 'Capital State',
      cityName: 'Capital City',
      availability: { days: [0, 1, 2, 3, 4, 5, 6], slots: ['08:00', '12:00', '18:00'], timezone: 'Africa/Lagos' },
    });
  }, 60_000);

  afterAllDb(async () => { await cleanup(); }, 60_000);

  itDb('fails closed before a country policy exists', async () => {
    await expect(createHireRequest(CUSTOMER, {
      serviceType: 'event-security',
      title: 'Gala security',
      personnelCount: 4,
      startsAt: future(7),
      endsAt: future(8),
      countryCode: COUNTRY,
    })).rejects.toMatchObject({ code: 'SECURITY_REQUEST_NOT_ALLOWED' });
    const providers = await listVerifiedSecurityProviders({ countryCode: COUNTRY });
    expect(providers.countryLaunched).toBe(false);
    expect(providers.providers).toEqual([]);
  });

  itDb('launches the country only with a regulatory basis recorded', async () => {
    await expect(upsertSecurityPolicy(ADMIN, {
      countryCode: COUNTRY, isEnabled: true, enabledServiceTypes: ['event-security'],
    })).rejects.toMatchObject({ code: 'POLICY_INCOMPLETE' });
    const policy = await upsertSecurityPolicy(ADMIN, {
      countryCode: COUNTRY,
      isEnabled: true,
      regulatorName: 'ZZ Private Security Licensing Board',
      regulatoryNote: 'Test launch basis: operating licence + liability insurance required by the ZZ Private Guard Act.',
      enabledServiceTypes: ['event-security', 'residential-security'],
      verificationLimitations: 'Manual document review only in ZZ; no live registry lookup.',
    });
    expect(policy.is_enabled).toBe(true);
  });

  itDb('blocks unverified vendors from publishing security listings', async () => {
    await expect(createServiceListing(VENDOR, {
      name: `Event security crew ${uniq()}`,
      price: 50000,
      serviceCategory: 'private-security-hire',
      countryName: COUNTRY,
      deliveryMode: 'ONSITE',
      pricingUnit: 'DAY',
    })).rejects.toMatchObject({ code: 'SECURITY_NOT_ELIGIBLE' });
  });

  itDb('runs application → document review → approval, refusing approval without evidence', async () => {
    const application = await applyForVerification(VENDOR, {
      providerKind: 'COMPANY',
      legalName: 'Sentinel Guard Services Ltd',
      businessRegistrationNumber: 'RC-ZZ-1001',
      countryCode: COUNTRY,
      operatingLicenceNumber: 'PSL-ZZ-2026-014',
      licenceIssuer: 'ZZ Private Security Licensing Board',
      licenceExpiresAt: future(300),
      insuranceProvider: 'Test Mutual Insurance',
      insurancePolicyNumber: 'INS-ZZ-77',
      insuranceExpiresAt: future(300),
      requestedServiceTypes: ['event-security'],
      coverageStates: ['Capital State'],
      coverageCities: ['Capital City'],
    });
    expect(application?.status).toBe('PENDING');

    await expect(adminReviewVerification(ADMIN, VENDOR, { decision: 'APPROVE' }))
      .rejects.toMatchObject({ code: 'SECURITY_APPROVAL_BLOCKED' });

    const docs: Array<{ documentType: string; title: string }> = [
      { documentType: 'OWNER_ID', title: 'Owner national ID' },
      { documentType: 'BUSINESS_REGISTRATION', title: 'Certificate of incorporation' },
      { documentType: 'OPERATING_LICENCE', title: 'Private security operating licence' },
      { documentType: 'INSURANCE', title: 'Public liability insurance' },
      { documentType: 'GUARD_LICENCE', title: 'Lead guard licence' },
      { documentType: 'PERSONNEL_ID', title: 'Lead guard ID' },
    ];
    for (const doc of docs) {
      const created = await addVerificationDocument(VENDOR, {
        ...doc,
        documentUrl: `https://files.example.test/${doc.documentType.toLowerCase()}.pdf`,
        expiresAt: future(300),
      });
      await adminReviewDocument(ADMIN, created.id, { decision: 'APPROVE', note: 'Sighted' });
    }

    const approved = await adminReviewVerification(ADMIN, VENDOR, {
      decision: 'APPROVE',
      verificationMethod: 'MANUAL_DOCUMENT_REVIEW',
      verificationLimitations: 'Manual document review; licences sighted, no registry API.',
    });
    expect(approved?.status).toBe('APPROVED');
    expect(approved?.approved_service_types).toEqual(['event-security']);
    expect(approved?.next_reverification_at).not.toBeNull();

    const providers = await listVerifiedSecurityProviders({ countryCode: COUNTRY, serviceType: 'event-security' });
    expect(providers.providers.map((p) => p.vendorId)).toContain(VENDOR);
    expect(providers.providers[0].licence.number).toBe('PSL-ZZ-2026-014');
  });

  itDb('publishes a security listing with regulated details', async () => {
    const listing = await createServiceListing(VENDOR, {
      name: `Event security crew ${uniq()}`,
      headline: 'Trained event security teams',
      description: 'Uniformed, licensed event security personnel.',
      price: 50000,
      serviceCategory: 'private-security-hire',
      countryName: COUNTRY,
      deliveryMode: 'ONSITE',
      pricingUnit: 'DAY',
      durationMinutes: 480,
    });
    listingId = listing.id;
    const detail = await upsertSecurityListingDetail(VENDOR, listingId, {
      serviceType: 'event-security',
      countryCode: COUNTRY,
      minPersonnel: 2,
      maxPersonnel: 40,
      coverageCities: ['Capital City'],
      depositPercent: 20,
      cancellationPolicy: 'Free cancellation per platform window.',
      qualifications: ['Crowd control', 'First aid'],
    });
    expect(detail.status).toBe('ACTIVE');
    const listings = await listSecurityListings({ countryCode: COUNTRY, serviceType: 'event-security' });
    expect(listings.map((l) => l.id)).toContain(listingId);
  });

  itDb('keeps the exact address hidden until a quote is accepted', async () => {
    const created = await createHireRequest(CUSTOMER, {
      serviceType: 'event-security',
      title: 'Product launch security',
      description: 'Four guards for an evening launch.',
      personnelCount: 4,
      startsAt: future(10),
      endsAt: future(11),
      countryCode: COUNTRY,
      stateName: 'Capital State',
      cityName: 'Capital City',
      areaName: 'Riverside',
      serviceAddress: 'No. 7 Secret Close, Riverside',
      budgetAmount: 300000,
      targetVendorId: VENDOR,
      targetProductId: listingId,
    });
    requestId = created.id;
    expect(created.location.exactAddress).toBe('No. 7 Secret Close, Riverside');

    const vendorView = await getRequestForViewer(requestId, { viewerId: VENDOR, viewerRole: 'VENDOR' });
    expect(vendorView.location.exactAddress).toBeNull();
    expect(vendorView.location.exactAddressRestricted).toBe(true);
    expect(vendorView.location.area).toBe('Riverside');
  });

  itDb('quotes, accepts into exactly one existing-rails order at the quote price', async () => {
    const quote = await submitQuote(VENDOR, requestId, {
      productId: listingId,
      totalPrice: QUOTE_TOTAL,
      depositAmount: 50000,
      personnelCount: 4,
      terms: 'Uniformed team, radios included.',
    });
    quoteId = quote.id;

    const accepted = await acceptQuote(CUSTOMER, quoteId, { paymentMethod: 'WALLET' });
    assignmentId = accepted.assignment.id;
    orderId = accepted.orderId;
    expect(accepted.assignment.status).toBe('PENDING_PAYMENT');
    expect(accepted.assignment.agreedPrice).toBe(QUOTE_TOTAL);

    const orders = await rawRows<{ id: number; total_amount: string; status: string }>(
      `SELECT id, total_amount, status FROM orders WHERE id = ${orderId}`,
    );
    expect(Number(orders[0].total_amount)).toBe(QUOTE_TOTAL);
    expect(orders[0].status).toBe('PENDING');

    // Idempotent replay: accepting again never creates a duplicate order.
    const replay = await acceptQuote(CUSTOMER, quoteId, { paymentMethod: 'WALLET' });
    expect(replay.replayed).toBe(true);
    expect(replay.orderId).toBe(orderId);
    const count = await rawRows<{ n: number }>(`SELECT COUNT(*)::int AS n FROM orders WHERE vendor_id = ${VENDOR}`);
    expect(count[0].n).toBe(1);

    // The booked provider now sees the exact address.
    const vendorView = await getRequestForViewer(requestId, { viewerId: VENDOR, viewerRole: 'VENDOR' });
    expect(vendorView.location.exactAddress).toBe('No. 7 Secret Close, Riverside');
  });

  itDb('requires payment before start, and customer confirmation before completion', async () => {
    await expect(vendorStartAssignment(VENDOR, assignmentId, {}))
      .rejects.toMatchObject({ code: 'ASSIGNMENT_NOT_CONFIRMED' });

    await payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId, amount: QUOTE_TOTAL });
    const escrow = await rawRows<{ status: string }>(`SELECT status FROM escrow_ledger WHERE order_id = ${orderId}`);
    expect(escrow[0].status).toBe('HELD');

    const started = await vendorStartAssignment(VENDOR, assignmentId, {
      assignedPersonnel: [{ name: 'Guard One', licenceNumber: 'GL-001' }],
    });
    expect(started.status).toBe('IN_PROGRESS');

    const claimed = await claimAssignmentCompletion(VENDOR, assignmentId, 'Event covered without incident.');
    expect(claimed.status).toBe('COMPLETION_CLAIMED');
    // A claim alone must not complete the order (and therefore cannot pay out).
    const midOrders = await rawRows<{ status: string }>(`SELECT status FROM orders WHERE id = ${orderId}`);
    expect(midOrders[0].status).toBe('PAID');

    await expect(confirmAssignmentCompletion({ id: VENDOR, role: 'VENDOR' }, assignmentId))
      .rejects.toMatchObject({ code: 'COMPLETION_NOT_ALLOWED' });

    const confirmed = await confirmAssignmentCompletion({ id: CUSTOMER, role: 'CUSTOMER' }, assignmentId);
    expect(confirmed.assignment.status).toBe('COMPLETED');
    const finalOrders = await rawRows<{ status: string }>(`SELECT status FROM orders WHERE id = ${orderId}`);
    expect(finalOrders[0].status).toBe('COMPLETED');
    const confirmations = await rawRows<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM vendor_delivery_confirmations WHERE order_id = ${orderId} AND kind = 'COMPLETION' AND confirmed_by = ${CUSTOMER}`,
    );
    expect(confirmations[0].n).toBe(1);
  });

  itDb('refunds a paid cancellation in full from escrow inside the free window', async () => {
    const request = await createHireRequest(CUSTOMER, {
      serviceType: 'event-security',
      title: 'Second event (will cancel)',
      personnelCount: 2,
      startsAt: future(20),
      endsAt: future(21),
      countryCode: COUNTRY,
      cityName: 'Capital City',
      targetVendorId: VENDOR,
      targetProductId: listingId,
    });
    const quote = await submitQuote(VENDOR, request.id, { productId: listingId, totalPrice: 120000, personnelCount: 2 });
    const accepted = await acceptQuote(CUSTOMER, quote.id, { paymentMethod: 'WALLET' });
    await payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: accepted.orderId, amount: 120000 });
    const before = await rawRows<{ balance: string }>(`SELECT balance FROM wallets WHERE user_id = ${CUSTOMER}`);
    const cancelled = await cancelAssignment({ id: CUSTOMER, role: 'CUSTOMER' }, accepted.assignment.id, 'Event postponed');
    expect(cancelled.status).toBe('REFUNDED');
    const orders = await rawRows<{ status: string }>(`SELECT status FROM orders WHERE id = ${accepted.orderId}`);
    expect(orders[0].status).toBe('REFUNDED');
    const after = await rawRows<{ balance: string }>(`SELECT balance FROM wallets WHERE user_id = ${CUSTOMER}`);
    expect(Number(after[0].balance) - Number(before[0].balance)).toBe(120000);
  });

  itDb('holds completion while a dispute is open', async () => {
    const request = await createHireRequest(CUSTOMER, {
      serviceType: 'event-security',
      title: 'Third event (dispute)',
      personnelCount: 2,
      startsAt: future(15),
      endsAt: future(16),
      countryCode: COUNTRY,
      cityName: 'Capital City',
      targetVendorId: VENDOR,
      targetProductId: listingId,
    });
    const quote = await submitQuote(VENDOR, request.id, { productId: listingId, totalPrice: 90000, personnelCount: 2 });
    const accepted = await acceptQuote(CUSTOMER, quote.id, { paymentMethod: 'WALLET' });
    await payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: accepted.orderId, amount: 90000 });
    await vendorStartAssignment(VENDOR, accepted.assignment.id, {});
    const disputed = await openAssignmentDispute({ id: CUSTOMER, role: 'CUSTOMER' }, accepted.assignment.id, 'Guards arrived two hours late');
    expect(disputed.assignment.status).toBe('DISPUTED');
    await expect(confirmAssignmentCompletion({ id: CUSTOMER, role: 'CUSTOMER' }, accepted.assignment.id))
      .rejects.toMatchObject({ code: 'COMPLETION_NOT_ALLOWED' });
    const orders = await rawRows<{ status: string }>(`SELECT status FROM orders WHERE id = ${accepted.orderId}`);
    expect(orders[0].status).toBe('PAID'); // nothing completed, nothing released
  });

  itDb('suspension suspends listings; licence lapse expires the verification', async () => {
    await adminReviewVerification(ADMIN, VENDOR, { decision: 'SUSPEND', note: 'Complaint under investigation' });
    const products = await rawRows<{ status: string }>(`SELECT status FROM products WHERE id = ${listingId}`);
    expect(products[0].status).toBe('INACTIVE');
    const details = await rawRows<{ status: string }>(`SELECT status FROM security_listing_details WHERE product_id = ${listingId}`);
    expect(details[0].status).toBe('SUSPENDED');
    const providers = await listVerifiedSecurityProviders({ countryCode: COUNTRY });
    expect(providers.providers.map((p) => p.vendorId)).not.toContain(VENDOR);

    // Reinstate, then simulate a lapsed licence.
    await adminReviewVerification(ADMIN, VENDOR, { decision: 'REINSTATE', note: 'Investigation closed' });
    await raw(`UPDATE security_provider_verifications SET licence_expires_at = NOW() - INTERVAL '1 day' WHERE vendor_id = ${VENDOR}`);
    const sweep = await expireSecurityVerifications();
    expect(sweep.expiredVerifications).toBeGreaterThanOrEqual(1);
    const rows = await rawRows<{ status: string }>(`SELECT status FROM security_provider_verifications WHERE vendor_id = ${VENDOR}`);
    expect(rows[0].status).toBe('EXPIRED');
  });
});
