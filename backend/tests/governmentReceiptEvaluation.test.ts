import { describe, expect, it } from 'vitest';
import {
  AGENCY_RECEIPT_STATEMENT,
  WMPC_RECEIPT_STATEMENT,
  buildReceiptEmailText,
  deliveryOutcomeFor,
  generateReceiptNumber,
  type ReceiptEmailSnapshot,
} from '../src/services/government/paymentReceipt.service.js';

/**
 * Government receipts — pure rules (issue #225, Slice 4). The
 * WMPC/agency distinction is a correctness property: a WMPC
 * confirmation must never read as an official agency receipt, and
 * no agency reference may appear unless the provider issued one.
 */

const SNAPSHOT: ReceiptEmailSnapshot = {
  receiptNumber: 'WMPC-GOV-0123ABCDEF45',
  agencyName: 'Test Receipt Agency',
  serviceName: 'Test fixed levy',
  amount: '2500.00',
  currency: 'NGN',
  reference: 'TEST-RRR-govrcpt-1',
  agencyReceiptReference: null,
  paidAt: '2026-12-23T10:00:00.000Z',
};

describe('generateReceiptNumber', () => {
  it('mints display-safe WMPC numbers that are never provider references', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const number = generateReceiptNumber();
      expect(number).toMatch(/^WMPC-GOV-[0-9A-F]{12}$/);
      expect(number).not.toContain('RRR');
      seen.add(number);
    }
    expect(seen.size).toBe(200);
  });
});

describe('deliveryOutcomeFor', () => {
  it('records SENT only with a recipient and an accepted send', () => {
    expect(deliveryOutcomeFor({ recipientEmail: 'ada@example.com', sent: true })).toEqual({
      status: 'SENT',
      errorCode: null,
    });
  });

  it('records SEND_FAILED when the transport refuses', () => {
    expect(deliveryOutcomeFor({ recipientEmail: 'ada@example.com', sent: false })).toEqual({
      status: 'FAILED',
      errorCode: 'SEND_FAILED',
    });
  });

  it('never sends without a recipient, whatever the transport said', () => {
    expect(deliveryOutcomeFor({ recipientEmail: null, sent: true })).toEqual({
      status: 'FAILED',
      errorCode: 'NO_RECIPIENT',
    });
    expect(deliveryOutcomeFor({ recipientEmail: null, sent: false })).toEqual({
      status: 'FAILED',
      errorCode: 'NO_RECIPIENT',
    });
  });
});

describe('buildReceiptEmailText', () => {
  it('states the WMPC confirmation and the agency distinction', () => {
    const text = buildReceiptEmailText(SNAPSHOT);
    expect(text).toContain('Receipt number: WMPC-GOV-0123ABCDEF45');
    expect(text).toContain('Amount: 2500.00 NGN');
    expect(text).toContain('Payment reference (RRR): TEST-RRR-govrcpt-1');
    expect(text).toContain(WMPC_RECEIPT_STATEMENT);
    expect(text).toContain(AGENCY_RECEIPT_STATEMENT);
  });

  it('shows no official agency receipt reference when none was issued', () => {
    const text = buildReceiptEmailText(SNAPSHOT);
    expect(text).not.toContain('Official agency receipt reference:');
  });

  it('shows the agency reference only when the provider supplied one', () => {
    const text = buildReceiptEmailText({ ...SNAPSHOT, agencyReceiptReference: 'AGENCY-REF-9' });
    expect(text).toContain('Official agency receipt reference: AGENCY-REF-9');
  });

  it('the two statements are distinct and the agency one disclaims official status', () => {
    expect(WMPC_RECEIPT_STATEMENT).not.toBe(AGENCY_RECEIPT_STATEMENT);
    expect(AGENCY_RECEIPT_STATEMENT.toLowerCase()).toContain('not an official agency receipt');
    expect(WMPC_RECEIPT_STATEMENT).toContain("WMPC's confirmation");
  });
});
