import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  PERSONAL_DATA_REGISTRY,
  REGISTERED_TABLES,
  planErasure,
  planExport,
  exportExclusions,
  erasureOrder,
  anonymisedIdentity,
  buildReceipt,
  linkColumn,
  manualReviewTables,
  DENORMALISED_PERSONAL_COLUMNS,
  redactSensitiveExportRow,
  SENSITIVE_EXPORT_COLUMNS,
} from '../src/services/dataSubjectRights.service.js';

const repoRoot = path.resolve(__dirname, '..');
const schema = readPrismaSchema();

const PERSONAL_FIELDS = new Set([
  'user_id', 'email', 'phone', 'first_name', 'last_name', 'address', 'ip_address', 'full_name',
]);

function tablesHoldingPersonalData(): string[] {
  const found: string[] = [];
  for (const match of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const [, modelName, body] = match;
    const fields = body
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('//') && !line.startsWith('@@'))
      .map((line) => line.split(/\s+/)[0]);
    if (!fields.some((field) => PERSONAL_FIELDS.has(field))) continue;
    const mapped = body.match(/@@map\("([^"]+)"\)/);
    found.push(mapped ? mapped[1] : modelName);
  }
  return found.sort();
}

describe('data subject rights: registry covers the schema', () => {
  it('classifies every table that holds personal data', () => {
    // The gate script enforces this in CI; this asserts it against the real
    // exported registry rather than the source text the script parses.
    const missing = tablesHoldingPersonalData().filter((table) => !REGISTERED_TABLES.includes(table));
    expect(missing).toEqual([]);
  });

  it('has no registry entry for a table that no longer exists', () => {
    const schemaTables = tablesHoldingPersonalData();
    expect(REGISTERED_TABLES.filter((table) => !schemaTables.includes(table))).toEqual([]);
  });

  it('states a legal basis for every table', () => {
    const unexplained = Object.values(PERSONAL_DATA_REGISTRY).filter(
      (entry) => !entry.basis || entry.basis.trim().length < 20,
    );
    expect(unexplained.map((entry) => entry.table)).toEqual([]);
  });

  it('covers a meaningful share of the schema, not a handful of tables', () => {
    // Before phase 9 the export covered 7 tables. If this ever collapses back
    // toward a hand-picked shortlist, the export has stopped being complete.
    expect(REGISTERED_TABLES.length).toBeGreaterThanOrEqual(120);
  });
});

describe('data subject rights: dispositions respect the law', () => {
  const plan = planErasure();

  it('never deletes financial or tax records', () => {
    const mustSurvive = [
      'payment_transactions', 'nigerian_service_orders', 'ticket_purchases',
      'loyalty_transactions', 'wallets', 'tax_exemptions', 'gift_card_redemptions',
    ];
    for (const table of mustSurvive) {
      expect(plan.erase, `${table} must not be erased`).not.toContain(table);
      expect(PERSONAL_DATA_REGISTRY[table].disposition).toBe('ANONYMISE');
    }
  });

  it('never deletes the audit trail', () => {
    for (const table of ['audit_logs', 'login_activity', 'document_access_logs']) {
      expect(PERSONAL_DATA_REGISTRY[table].disposition).toBe('RETAIN');
    }
  });

  it('keeps the evidence that rights requests were honoured', () => {
    for (const table of ['consent_records', 'privacy_requests', 'legal_acceptances', 'data_requests']) {
      expect(PERSONAL_DATA_REGISTRY[table].disposition).toBe('RETAIN');
    }
  });

  it('withholds suspicion reports and fraud scoring from the export', () => {
    // Handing a subject their own suspicious-activity report is tipping-off.
    for (const table of ['suspicious_activity_reports', 'aml_transaction_monitorings', 'risk_scorings']) {
      expect(PERSONAL_DATA_REGISTRY[table].exportable).toBe(false);
      expect(planExport()).not.toContain(table);
    }
  });

  it('never exports credentials', () => {
    for (const table of ['refresh_tokens', 'password_reset_tokens', 'api_keys', 'credential_wallets']) {
      expect(PERSONAL_DATA_REGISTRY[table].exportable).toBe(false);
      expect(plan.erase).toContain(table);
    }
  });

  it('tells the subject what is being withheld and what is being kept', () => {
    // An erasure report that only lists deletions lets the platform keep data
    // while reporting a complete erasure.
    expect(exportExclusions().length).toBeGreaterThan(0);
    expect(exportExclusions().every((entry) => entry.basis.length > 20)).toBe(true);
    expect(plan.retain.length).toBeGreaterThan(0);
    expect(plan.retain.every((entry) => entry.basis.length > 20)).toBe(true);
  });

  it('classifies each table exactly once', () => {
    expect(new Set(REGISTERED_TABLES).size).toBe(REGISTERED_TABLES.length);
    const total = plan.erase.length + plan.anonymise.length + plan.retain.length;
    expect(total).toBe(REGISTERED_TABLES.length);
  });
});

describe('data subject rights: execution order and identity', () => {
  it('destroys credentials before anything else', () => {
    // Erasure spans 120 tables; a live session during that window can write
    // new personal data behind the process removing it.
    const order = erasureOrder(planErasure());
    const lastCredential = Math.max(
      order.indexOf('refresh_tokens'),
      order.indexOf('password_reset_tokens'),
      order.indexOf('api_keys'),
    );
    const firstOrdinary = Math.min(
      order.indexOf('wishlist_items'),
      order.indexOf('search_history'),
      order.indexOf('notifications'),
    );
    expect(lastCredential).toBeLessThan(firstOrdinary);
  });

  it('erases every table it plans to erase, minus the unreachable ones', () => {
    const plan = planErasure();
    const manual = manualReviewTables().map((entry) => entry.table);
    const order = erasureOrder(plan);
    expect(order.sort()).toEqual(plan.erase.slice().sort());
    // Unreachable tables must not be silently counted as erased.
    const receipt = buildReceipt(7, plan, { rowsErased: 0, rowsAnonymised: 0 });
    for (const table of manual) {
      expect(receipt.erasedTables).not.toContain(table);
      expect(receipt.anonymisedTables).not.toContain(table);
    }
  });

  it('surfaces tables no automated query can reach instead of dropping them', () => {
    const manual = manualReviewTables();
    expect(manual.length).toBeGreaterThan(0);
    for (const entry of manual) {
      expect(linkColumn(entry.table)).toBeNull();
      expect(entry.basis.length).toBeGreaterThan(20);
    }
    expect(buildReceipt(7, planErasure(), { rowsErased: 0, rowsAnonymised: 0 }).manualReview).toEqual(manual);
  });

  it('produces an anonymised identity that cannot be linked back', () => {
    const identity = anonymisedIdentity(4242);
    // Derived from the surrogate key, never from the original email: hashing
    // the old address would leave a rainbow-table route back to the person.
    expect(identity.email).toBe('erased-4242@erased.invalid');
    expect(identity.email.endsWith('.invalid')).toBe(true);
    expect(identity.phone).toBeNull();
    expect(anonymisedIdentity(1).email).not.toBe(anonymisedIdentity(2).email);
  });

  it('knows which tables copy personal data inline', () => {
    // Anonymising the root user row is not enough where a table denormalises
    // an email or an address of its own.
    for (const [table, columns] of Object.entries(DENORMALISED_PERSONAL_COLUMNS)) {
      expect(REGISTERED_TABLES).toContain(table);
      expect(columns.length).toBeGreaterThan(0);
    }
    expect(DENORMALISED_PERSONAL_COLUMNS.users).toContain('email');
  });

  it('redacts gift-card credentials and bank account identifiers from subject exports', () => {
    const trade = redactSensitiveExportRow('gift_card_trade_redemptions', {
      redemption_uid: 'WMPC-GCR-1',
      encrypted_credentials: 'ciphertext',
      code_fingerprint: 'keyed-hash',
      active_code_fingerprint: 'active-hash',
      ip_address: '203.0.113.10',
      status: 'SETTLED',
    }) as Record<string, unknown>;
    expect(trade).toEqual({ redemption_uid: 'WMPC-GCR-1', status: 'SETTLED' });
    const bank = redactSensitiveExportRow('customer_bank_accounts', {
      bank_name: 'Example Bank',
      encrypted_account_number: 'ciphertext',
      account_number_hash: 'keyed-hash',
      recipient_code: 'provider-token',
      masked_account_number: '••••6789',
    }) as Record<string, unknown>;
    expect(bank).toEqual({ bank_name: 'Example Bank' });
    expect(SENSITIVE_EXPORT_COLUMNS.customer_bank_accounts).toContain('encrypted_account_number');
  });
});

describe('data subject rights: fulfilment is not a status flip', () => {
  const legalSource = fs.readFileSync(path.join(repoRoot, 'src', 'services', 'legal.service.ts'), 'utf8');
  const consentSource = fs.readFileSync(
    path.join(repoRoot, 'src', 'services', 'consentPrivacy.service.ts'),
    'utf8',
  );

  it('fulfilling a data request runs the erasure or the export', () => {
    const body = legalSource.slice(legalSource.indexOf('export async function fulfillDataRequest'));
    expect(body).toContain('eraseUserData');
    expect(body).toContain('buildSubjectAccessExport');
  });

  it('completing a privacy request runs the erasure or the export', () => {
    const body = consentSource.slice(consentSource.indexOf('export async function completePrivacyRequest'));
    expect(body).toContain('eraseUserData');
    expect(body).toContain('buildSubjectAccessExport');
    // The caller must not be able to overwrite the machine-generated receipt.
    expect(body).toContain('...receipt, ...(overrides');
  });

  it('the export is no longer a hand-picked shortlist with a silent row cap', () => {
    const body = legalSource.slice(legalSource.indexOf('export async function exportUserData'));
    expect(body).not.toMatch(/take:\s*\d+/);
    expect(body).toContain('buildSubjectAccessExport');
  });

  it('a completed request cannot be quietly completed twice', () => {
    expect(legalSource).toContain('ALREADY_COMPLETED');
    expect(consentSource).toContain('ALREADY_COMPLETED');
  });
});
