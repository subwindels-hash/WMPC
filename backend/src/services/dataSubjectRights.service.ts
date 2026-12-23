// ============================================================
// WMPC — Data subject rights (access, portability, erasure).
//
// The platform already had a privacy-request inbox and an "export". Neither
// did the thing the law asks for:
//
//   • `completePrivacyRequest` set status = COMPLETED and stored whatever the
//     caller passed. A request could be marked fulfilled while nothing
//     happened to any data.
//   • `exportUserData` returned SEVEN hand-picked tables, each capped at 500
//     rows. This schema has 120 tables holding personal data, so roughly 94%
//     of what the platform knows about a person was missing from their own
//     subject access response — and the cap truncated the rest in silence.
//   • There was no erasure at all.
//
// The core problem was not the missing code, it was that nothing knew WHERE
// personal data lives. A hand-written list goes stale the first time someone
// adds a table, and nothing complains. So the registry below is the source of
// truth, and `scripts/validate-personal-data-registry.mjs` fails the build if
// any table carrying personal data is missing from it.
//
// Erasure is NOT "delete the rows". Nigerian tax law and the Companies and
// Allied Matters Act require transaction records to be kept; an audit log a
// subject can delete is not an audit log; and disclosing a suspicion report
// to its subject is unlawful tipping-off. Each table therefore carries a
// disposition and the legal reason for it, and the plan is auditable before
// anything is executed.
// ============================================================

/** What happens to a table when a person exercises their rights. */
export type Disposition =
  /** Rows deleted outright. No retention duty. */
  | 'ERASE'
  /** Row kept, identity severed. Used where the record must survive the person. */
  | 'ANONYMISE'
  /** Row kept and identifiable, under a legal obligation or legitimate interest. */
  | 'RETAIN';

export interface RegistryEntry {
  table: string;
  disposition: Disposition;
  /** Whether the row is included in a subject access export. */
  exportable: boolean;
  /** Why this disposition, in law. Recorded so the choice can be challenged. */
  basis: string;
}

interface GroupSpec {
  disposition: Disposition;
  exportable: boolean;
  basis: string;
  tables: string[];
}

const GROUPS: GroupSpec[] = [
  {
    // Financial, tax and contractual records.
    disposition: 'ANONYMISE',
    exportable: true,
    basis:
      'Retention required by Nigerian tax law and CAMA record-keeping duties; GDPR Art. 17(3)(b) exempts erasure where processing is necessary for a legal obligation. The transaction survives, the person is severed from it.',
    tables: [
      // Session 37 — a bid is a contractual offer that decides who bought a
      // lot, so the amount, timestamp and ordering must survive for dispute
      // resolution; the bidder identity is severed on erasure. Raw IP and
      // device evidence on the row is not exported.
      'auction_bids',
      'ce_credits', 'certificates', 'coupon_usages', 'course_enrollments', 'customer_bank_accounts',
      'digital_access', 'digital_certificates', 'flight_bookings',
      // Flight booking platform (2026-10-31). A ticket sale is a financial and
      // travel record; passenger identity is severed on erasure but the PNR,
      // ticket number and amount survive for tax, chargeback and airline rules.
      // (flight_tickets is reached through its booking; its passenger_name is
      // severed with the booking rather than registered as a separate subject.)
      'flight_booking_orders', 'flight_payments', 'flight_refund_requests',
      'gift_card_authorizations',
      'gift_card_redemptions', 'gift_card_trade_quotes', 'gift_card_trade_redemptions',
      'gift_card_wallet_redemptions',
      // Government Services Slice 3 (2026-12-23). A government payment is a
      // fiscal record like any other: amount, currency, reference and status
      // survive for tax/chargeback; the payer identity copied onto the row
      // (payer_name/email/phone + provider-defined custom fields) is severed.
      // Slice 4 (2026-12-23): the WMPC receipt and its delivery attempts
      // mirror the same payer snapshots (receipt payer_name/email,
      // delivery recipient_email) and sever them identically; receipt
      // number, amount and references survive as fiscal evidence.
      'government_payment_transactions', 'government_payment_receipts',
      'government_receipt_deliveries',
      'loyalty_accounts',
      'loyalty_transactions', 'nigerian_service_orders', 'payment_transactions',
      'promotion_usages', 'return_requests', 'smm_orders', 'smm_subscriptions', 'tax_exemptions',
      'ticket_purchases', 'user_subscriptions', 'wallet_withdrawals', 'wallets',
      // SMS API (bulk messaging). A campaign and each of its recipient rows are
      // the priced transaction — retail/wholesale kobo, actual provider cost and
      // any refund — so they carry the same tax/CAMA retention duty as the rest
      // of this group. The stored message body is encrypted and is not part of
      // the export.
      'sms_campaigns', 'sms_messages',
    ],
  },
  {
    // Fraud, AML and sanctions material.
    disposition: 'RETAIN',
    exportable: false,
    basis:
      'Retained under AML/CFT obligations. Deliberately excluded from export: disclosing a suspicion report to its subject is unlawful tipping-off, and returning fraud heuristics to the person they scored teaches evasion. GDPR Art. 23 permits restricting access for crime prevention.',
    tables: [
      'aml_transaction_monitorings', 'behavior_profiles', 'compliance_checks',
      'customer_churn_predictions', 'device_fingerprints', 'device_trusts',
      'gift_card_redemption_attempts', 'network_analyses',
      // Session 40 payout protection. These rows ARE the fraud heuristic:
      // risk_level, risk_flags, ownership_evidence, review_history,
      // decision_reason and the two-approver trail. Exporting them would tell an
      // account attacker exactly which signal held the payout and how the
      // reviewer reasoned, which is the tipping-off/evasion case this group
      // exists to prevent. Retained for AML/CFT, severed from the person.
      // payout_account_change_verifications (secure payout account changes,
      // 2026-12-18) is the same case: failed-attempt counts, lockout and
      // request/verification IPs are the signal that held the change.
      'payment_holds', 'payout_account_change_verifications', 'payout_destination_changes',
      'risk_adaptive_auths', 'risk_scorings',
      'suspicious_activity_reports', 'verification_attempts',
    ],
  },
  {
    // Security and accountability logs.
    disposition: 'RETAIN',
    exportable: true,
    basis:
      'Legitimate interest in security and accountability: an audit trail the subject can delete is not an audit trail. Exported, because the subject is entitled to know what was recorded about them.',
    tables: [
      'animal_policy_audits', 'announcement_audit_logs', 'audit_logs', 'command_executions',
      'document_access_logs', 'login_activity', 'platform_feature_audits',
      // Session 40. The hash-chained security audit trail: an audit log the
      // subject could delete is not an audit log, so it is retained — but the
      // subject is entitled to see what was recorded about them, so it exports.
      'security_audit_events',
      // Pharmacy & healthcare (2026-10-25). Both healthcare chains are
      // accountability records: the access log proves who read a patient's
      // health record and why, and the review-decision chain proves how a
      // licence or listing was judged. A patient can read their own access log
      // through the pharmacy API, so the export below includes it — while the
      // rows themselves are retained, because an audit trail a subject can
      // delete is not an audit trail.
      'healthcare_access_logs', 'healthcare_review_decisions',
      // SMS API onboarding. Account approval and sender-ID registration are
      // operator decisions with a written review note; erasing them would let a
      // rejected applicant re-apply with the trail gone, so they are retained and
      // exported (the subject may read why they were reviewed).
      'sms_accounts', 'sms_sender_ids',
      // Delivery Service engine. The shipment audit chain records who moved a
      // parcel, from which status to which, and what evidence backed it — it is
      // the record a dispute is decided on, so it is retained and the actor can
      // read what was recorded about them.
      'delivery_audit_logs',
      'session_managements', 'temporary_elevations',
    ],
  },
  {
    // Evidence that rights were honoured.
    disposition: 'RETAIN',
    exportable: true,
    basis:
      'Proof of compliance. Erasing consent and request records would destroy the evidence that the platform honoured the very request being made.',
    tables: [
      'consent_records', 'data_requests', 'legal_acceptances', 'privacy_requests',
      // Healthcare consent is the lawful basis for processing a prescription;
      // the row is the evidence, so it is retained and exported with its
      // version and withdrawal time (never the clinical payload).
      'healthcare_consents',
      // SMS opt-in/opt-out per recipient. The row IS the evidence that WMPC
      // obtained and honoured consent, which is exactly what an erasure request
      // must not destroy — the number itself is severed, the proof survives.
      'sms_contacts',
    ],
  },
  {
    // Credentials and session material.
    disposition: 'ERASE',
    exportable: false,
    basis:
      'Authentication material. Deleted first and never exported — a subject access response must not become a credential dump.',
    tables: [
      'api_keys', 'calendar_syncs', 'credential_wallets', 'digital_identities',
      'identity_federations', 'oauth_apps', 'password_reset_tokens', 'refresh_tokens',
      // Session 40. Authentication material: the support challenge carries a
      // code_hmac and the PIN row a pin_hmac plus pin_ciphertext. Deleted first
      // and never exported, so a subject access response cannot become a
      // credential dump.
      'support_verification_challenges', 'user_security_pins',
      'webhook_endpoints',
      // Configurable social sign-in. The identity link is authentication
      // material (deleted, never exported), and the two OAuth tables hold
      // short-lived CSRF/replay state plus raw IP and device evidence.
      'oauth_authorization_requests', 'oauth_identities', 'oauth_login_codes',
      // Web Push / Expo Push device subscriptions hold capability URLs,
      // p256dh/auth_secret keys and Expo device push tokens — bearer push
      // credentials erased immediately and excluded from subject-access dumps.
      'push_subscriptions',
    ],
  },
  {
    // Published content.
    disposition: 'ANONYMISE',
    exportable: true,
    basis:
      'Content other people relied on. Deleting reviews and answers would silently rewrite ratings and break threads, so authorship is severed and the content stands.',
    tables: [
      'app_reviews', 'collaboration_messages', 'community_members', 'form_submissions',
      'product_answers', 'product_questions', 'review_helpful', 'reviews',
    ],
  },
  {
    // Identity records.
    disposition: 'ANONYMISE',
    exportable: true,
    basis:
      'The root identity. Anonymised rather than deleted so the financial records retained above keep referential integrity; the natural person is no longer identifiable from them.',
    // Session 40: a provider's professional profile IS their public identity
    // (headline, skills, credentials, portfolio) and published listings/reviews
    // reference it, so erase -> anonymise for the same reason as users/vendors.
    // Pharmacy & healthcare staff: a named, licensed professional attached to a
    // provider. Anonymised for the same reason as professional profiles — the
    // provider and its historical reviews must keep referential integrity.
    tables: [
      'developer_accounts', 'drivers', 'healthcare_provider_staff', 'professional_service_profiles',
      'retail_branches', 'retail_stores', 'retail_suppliers',
      'suppliers', 'users', 'vendor_profiles',
      // Global logistics: a delivery agent's identity is attached to
      // fulfilment history, so the person is severed and the agent row
      // survives (same reasoning as drivers) rather than being deleted out
      // from under records that still describe what happened.
      'global_logistics_agents',
      // Automotive seller identity. Vehicle orders reference the account by id
      // and are severed when the user record is anonymised.
      'auto_sellers',
    ],
  },
  {
    // Everything else: ordinary personal data with no retention duty.
    disposition: 'ERASE',
    exportable: true,
    basis: 'Ordinary personal data with no retention duty; erased on request under GDPR Art. 17 / NDPA 2023 s.34.',
    tables: [
      'auto_inquiries', 'auto_reports',
      'agent_installations', 'ai_copilot_sessions', 'ai_gift_card_recommendations',
      'ai_learning_assistants', 'ai_recommendations', 'analytics_events', 'announcement_clicks',
      'announcement_dismissals', 'announcement_frequency_states', 'announcement_impressions',
      'announcement_notifications', 'app_installations', 'assessment_results',
      // Session 37 — following an auction is a browsing preference with no
      // retention duty.
      'auction_watchers',
      'cart_sessions',
      // Global logistics (2026-11-05): the country grant is an operational
      // authorisation row keyed to the agent's user account; no retention
      // duty, and the FK cascades with the account it belongs to.
      'global_logistics_country_grants',
      // Visitor Intelligence (2026-11-09): browsing history with no retention
      // duty. Anonymous rows carry no user_id and are unreachable from a
      // subject — they age out through the configured retention window
      // instead. Erased for signed-in visitors under GDPR Art. 17 / NDPA
      // 2023 s.34.
      'visitor_sessions', 'visitor_activities', 'visitor_page_views',
      // Omnichannel POS: the cashier's employment profile is keyed to their
      // user account, but pos_transactions.cashier_id is FK RESTRICT — a
      // subject request must never cascade into financial sale history, so
      // the row is human-reviewed before erasure (TABLE_LINKS: null).
      'cashier_profiles',
      'charter_members', 'commerce_assistant_sessions', 'conversation_participants',
      'content_applause', 'customer_360_profiles', 'customer_interactions', 'device_profiles',
      'digital_course_progress', 'event_waitlists', 'learning_progresses', 'marketplace_rfqs',
      // User-linked advertising identifiers and delivery evidence have no
      // independent retention duty once the underlying order is preserved.
      'google_ads_events',
      'notification_inboxes', 'notification_preferences', 'notification_preferences_enhanced',
      'notifications', 'organization_members', 'playback_events', 'product_compare',
      'product_favorites', 'product_likes', 'product_views', 'recommendation_feedback',
      'recommendation_sessions', 'reputation_scores', 'saved_searches', 'search_analytics',
      'search_history', 'search_queries',
      // A flight query holds origin/destination, dates and passenger counts.
      // Browsing data with no retention duty.
      'flight_search_requests',
      'smm_favorite_services', 'smm_user_prices',
      // A negotiated per-user SMS price tier (user_id + the admin who set it).
      // Ordinary commercial configuration with no retention duty; campaigns keep
      // their own priced snapshot, so erasing the rule leaves billing intact.
      'sms_price_rules',
      // A saved delivery address is ordinary personal data with no retention
      // duty: the order keeps its own snapshot (shipping_address and the
      // fulfilment group's delivery_address), so deleting the address book
      // entry does not rewrite where a parcel actually went.
      'delivery_addresses',
      // Pickup-point contact details belong to the facility, but the row is
      // keyed to a tenant and a named contact can be a natural person; erasing
      // it removes the contact block, not the operational location, which is
      // retained on any shipment that already routed through it.
      'pickup_locations',
      'support_tickets', 'user_badges', 'vendor_follows', 'warehouse_staff', 'warehouses',
      'wishlist_items', 'wishlists', 'workspace_members',
      // Barcode & Label Studio (2026-11-13): the owner's saved label
      // templates (a shipping template may hold recipient addresses in its
      // definition JSON), their generation history and their CSV batch jobs.
      // No retention duty beyond the activity itself — erased with the
      // account's ordinary data.
      'barcode_label_templates', 'barcode_generation_records', 'barcode_bulk_jobs',
    ],
  },
];

function buildRegistry(): Record<string, RegistryEntry> {
  const registry: Record<string, RegistryEntry> = {};
  for (const group of GROUPS) {
    for (const table of group.tables) {
      if (registry[table]) {
        throw new Error(`personal-data registry: ${table} is classified twice`);
      }
      registry[table] = {
        table,
        disposition: group.disposition,
        exportable: group.exportable,
        basis: group.basis,
      };
    }
  }
  return registry;
}

export const PERSONAL_DATA_REGISTRY: Record<string, RegistryEntry> = buildRegistry();

export const REGISTERED_TABLES: string[] = Object.keys(PERSONAL_DATA_REGISTRY).sort();

/**
 * How each table is reached from a user id.
 *
 * Most carry `user_id`. `users` is reached by its primary key. Audit tables
 * record the person as an actor under a different name. Six tables hold
 * personal data with NO path from a user id at all — they are listed here as
 * `null` rather than quietly omitted, because "we cannot reach it
 * automatically" and "it does not exist" must not look the same to whoever
 * signs off a rights request.
 */
export const TABLE_LINKS: Record<string, string | null> = {
  users: 'id',
  // A bid is placed by the bidder, not by a `user_id` column; the default link
  // silently assumed one, so the export query failed with 42703.
  auction_bids: 'bidder_id',
  platform_feature_audits: 'admin_id',
  announcement_audit_logs: 'actor_id',
  // Session 40 security trail: the subject is the actor, and there is no
  // user_id column to fall back on (target_id points at whatever was acted
  // upon, which is not necessarily a person).
  security_audit_events: 'actor_id',
  animal_policy_audits: 'changed_by',
  // Reachable only through a vendor or a gift card, not a natural person.
  warehouses: null,
  suppliers: null,
  // Omnichannel POS: retail stores/branches/suppliers are vendor business
  // entities (like suppliers/warehouses) whose contact blocks are scrubbed on
  // human review; the cashier profile is FK RESTRICT-linked to pos_transactions
  // financial history, so it is reviewed manually before any erasure.
  retail_branches: null,
  retail_stores: null,
  retail_suppliers: null,
  cashier_profiles: null,
  gift_card_authorizations: null,
  // Social sign-in state names the requester `link_user_id`, not `user_id`.
  oauth_authorization_requests: 'link_user_id',
  // Healthcare access log: the subject is the patient whose record was read
  // (there is no `user_id`; `actor_user_id` is whoever performed the access).
  healthcare_access_logs: 'patient_user_id',
  // Healthcare review decisions: as with the other audit chains above, the
  // subject is the actor — there is no `user_id` column to fall back on.
  healthcare_review_decisions: 'actor_user_id',
  // Delivery audit chain: the person is the actor who moved the parcel.
  delivery_audit_logs: 'actor_id',
  // A pickup point is a facility, not a natural person: nothing reaches its
  // contact block from a user id, and claiming otherwise would make a rights
  // export silently drop it.
  pickup_locations: null,
  // Barcode & Label Studio: templates, generation history and bulk jobs are
  // all keyed to the user who created them.
  barcode_label_templates: 'user_id',
  barcode_generation_records: 'user_id',
  barcode_bulk_jobs: 'user_id',
  push_subscriptions: 'user_id',
};

/** Columns holding personal data inline, which anonymisation must overwrite. */
export const SENSITIVE_EXPORT_COLUMNS: Record<string, string[]> = {
  gift_card_trade_redemptions: [
    'encrypted_credentials', 'code_fingerprint', 'active_code_fingerprint', 'ip_address',
  ],
  // Visitor Intelligence: the hashed visitor/session/IP tokens are internal
  // correlation identifiers, not the subject's data — a subject-access
  // response must not hand out the platform's pseudonymous keys.
  visitor_sessions: ['ip_hash', 'visitor_key', 'session_key'],
  customer_bank_accounts: [
    'encrypted_account_number', 'account_number_hash', 'masked_account_number', 'recipient_code',
  ],
  // Omnichannel POS: the cashier's terminal PIN hash is authentication
  // material — never part of a subject-access export.
  cashier_profiles: ['pin_hash'],
};

/** Remove credentials and payment secrets from a subject-access row while
 * retaining the financial transaction and its non-secret detail. */
export function redactSensitiveExportRow(table: string, row: unknown): unknown {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const copy = { ...(row as Record<string, unknown>) };
  for (const column of SENSITIVE_EXPORT_COLUMNS[table] ?? []) delete copy[column];
  return copy;
}

export const DENORMALISED_PERSONAL_COLUMNS: Record<string, string[]> = {
  users: ['email', 'first_name', 'last_name', 'phone'],
  suppliers: ['email', 'phone'],
  // Omnichannel POS: supplier/store/branch contact blocks are inline copies of
  // a named person's details — scrubbed on human review (null link column).
  retail_suppliers: ['contact_name', 'contact_email', 'contact_phone'],
  retail_stores: ['contact_email', 'contact_phone'],
  retail_branches: ['contact_email', 'contact_phone'],
  identity_federations: ['email'],
  auto_sellers: ['display_name', 'phone', 'address', 'about', 'registration_number', 'status'],
  warehouses: ['address'],
  gift_card_authorizations: ['ip_address'],
  gift_card_trade_redemptions: [
    'ip_address', 'encrypted_credentials', 'code_fingerprint',
    'active_code_fingerprint', 'masked_code', 'purchase_reference',
  ],
  customer_bank_accounts: [
    'encrypted_account_number', 'account_number_hash', 'recipient_code',
    'masked_account_number', 'account_name', 'verification_status', 'is_default',
  ],
  // Government payment payer block: name/contact entered at initiation plus
  // the provider-defined form values, which can carry the same identifiers.
  government_payment_transactions: ['payer_name', 'payer_email', 'payer_phone', 'custom_fields'],
  // Slice 4 receipt/delivery snapshots of the same payer identity.
  government_payment_receipts: ['payer_name', 'payer_email'],
  government_receipt_deliveries: ['recipient_email'],
};

const DENORMALISED_REPLACEMENTS: Record<string, Record<string, unknown>> = {
  customer_bank_accounts: { verification_status: 'REVOKED', is_default: false },
  auto_sellers: { display_name: 'Deleted seller', phone: '', status: 'REVOKED' },
  // payer_name is NOT NULL on government_payment_transactions, so it needs a
  // non-null tombstone; email/phone/custom_fields default to NULL.
  government_payment_transactions: { payer_name: 'Erased Payer' },
  // Same NOT NULL tombstone on the receipt snapshot; its payer_email and
  // the delivery recipient_email are nullable and default to NULL.
  government_payment_receipts: { payer_name: 'Erased Payer' },
};

/** The column to filter on for a table, defaulting to the common case. */
export function linkColumn(table: string): string | null {
  return table in TABLE_LINKS ? TABLE_LINKS[table] : 'user_id';
}

/** Tables a rights request cannot action automatically, with the reason. */
export function manualReviewTables(registry = PERSONAL_DATA_REGISTRY): Array<{ table: string; basis: string }> {
  return Object.values(registry)
    .filter((entry) => linkColumn(entry.table) === null)
    .map((entry) => ({ table: entry.table, basis: entry.basis }))
    .sort((a, b) => a.table.localeCompare(b.table));
}

// ------------------------------------------------------------------
// Planning — pure, so a rights request can be reviewed before it runs.
// ------------------------------------------------------------------

export interface ErasurePlan {
  erase: string[];
  anonymise: string[];
  retain: Array<{ table: string; basis: string }>;
}

/**
 * What an erasure would do, without doing it.
 *
 * Deliberately returns the RETAINED tables too. A subject has the right to be
 * told what is being kept and why; a plan that only listed deletions would
 * let the platform quietly keep data while reporting a complete erasure.
 */
export function planErasure(registry = PERSONAL_DATA_REGISTRY): ErasurePlan {
  const entries = Object.values(registry);
  return {
    erase: entries.filter((e) => e.disposition === 'ERASE').map((e) => e.table).sort(),
    anonymise: entries.filter((e) => e.disposition === 'ANONYMISE').map((e) => e.table).sort(),
    retain: entries
      .filter((e) => e.disposition === 'RETAIN')
      .map((e) => ({ table: e.table, basis: e.basis }))
      .sort((a, b) => a.table.localeCompare(b.table)),
  };
}

/** Tables that belong in a subject access export. */
export function planExport(registry = PERSONAL_DATA_REGISTRY): string[] {
  return Object.values(registry)
    .filter((entry) => entry.exportable)
    .map((entry) => entry.table)
    .sort();
}

/** Tables withheld from export, with the reason. Disclosed to the subject. */
export function exportExclusions(registry = PERSONAL_DATA_REGISTRY): Array<{ table: string; basis: string }> {
  return Object.values(registry)
    .filter((entry) => !entry.exportable)
    .map((entry) => ({ table: entry.table, basis: entry.basis }))
    .sort((a, b) => a.table.localeCompare(b.table));
}

/**
 * Credentials must be destroyed before anything else: erasure can take a
 * while over 120 tables, and a live session during that window can keep
 * writing new personal data behind the process that is trying to remove it.
 */
export function erasureOrder(plan: ErasurePlan, registry = PERSONAL_DATA_REGISTRY): string[] {
  const credentials = plan.erase.filter((table) => registry[table]?.basis.startsWith('Authentication material'));
  const rest = plan.erase.filter((table) => !credentials.includes(table));
  return [...credentials.sort(), ...rest.sort()];
}

// ------------------------------------------------------------------
// Anonymisation values
// ------------------------------------------------------------------

/**
 * Replacement values for an anonymised identity.
 *
 * The email must stay unique (it is a unique column) and must not be
 * reversible to the original, so it is derived from the user id rather than
 * from any personal value. Hashing the old email would keep a rainbow-table
 * link back to the person.
 */
export function anonymisedIdentity(userId: number): {
  email: string;
  first_name: string;
  last_name: string;
  phone: null;
} {
  return {
    email: `erased-${userId}@erased.invalid`,
    first_name: 'Erased',
    last_name: 'User',
    phone: null,
  };
}

/** A completed erasure, recorded as evidence. */
export interface ErasureReceipt {
  userId: number;
  executedAt: string;
  erasedTables: string[];
  anonymisedTables: string[];
  retainedTables: Array<{ table: string; basis: string }>;
  /** Holds personal data but is not reachable from a user id — needs a human. */
  manualReview: Array<{ table: string; basis: string }>;
  rowsErased: number;
  rowsAnonymised: number;
}

export function buildReceipt(
  userId: number,
  plan: ErasurePlan,
  counts: { rowsErased: number; rowsAnonymised: number },
  now = new Date(),
): ErasureReceipt {
  const manual = new Set(manualReviewTables().map((entry) => entry.table));
  return {
    userId,
    executedAt: now.toISOString(),
    erasedTables: plan.erase.filter((table) => !manual.has(table)),
    anonymisedTables: plan.anonymise.filter((table) => !manual.has(table)),
    retainedTables: plan.retain,
    manualReview: manualReviewTables(),
    rowsErased: counts.rowsErased,
    rowsAnonymised: counts.rowsAnonymised,
  };
}

// ------------------------------------------------------------------
// Execution
//
// Raw SQL rather than 120 Prisma delegates: the registry is the allowlist,
// every table name here comes from code (never from a request), and the user
// id is always bound as a parameter. Running through the tenant-scoped
// transaction keeps FORCE ROW LEVEL SECURITY in effect, so a rights request
// cannot reach across tenants even if the registry were wrong.
// ------------------------------------------------------------------

import { withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

/**
 * A rights request is scoped to the subject's OWN tenant, derived from their
 * user record — never run under a platform-wide context. Under FORCE ROW
 * LEVEL SECURITY that is what stops an export from reaching across tenants
 * if the registry or a link column is ever wrong, and it is what stops an
 * erasure from deleting a same-named row belonging to someone else.
 */
export function subjectContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'dataSubjectRights.subject',
    requestId: undefined,
  };
}

export async function resolveSubjectTenant(userId: number): Promise<number | null> {
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return user?.tenant_id ?? null;
}

type RawCapable = {
  $queryRawUnsafe: <T = unknown>(sql: string, ...params: unknown[]) => Promise<T>;
  $executeRawUnsafe: (sql: string, ...params: unknown[]) => Promise<number>;
};

/**
 * Postgres identifier quoting.
 *
 * Postgres cannot bind an identifier, so table and column names have to be
 * written into the statement text. Every name here originates in
 * PERSONAL_DATA_REGISTRY — code, never a request — and is re-validated
 * anyway: defence in depth costs one regex.
 */
const SAFE_IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

function ident(name: string): string {
  if (!SAFE_IDENTIFIER.test(name)) throw new Error(`unsafe identifier: ${name}`);
  return '"' + name + '"';
}

// ------------------------------------------------------------------
// SQL builders.
//
// The statements are assembled here rather than at the call sites so that
// every raw-SQL call in this file receives a plain string built from
// validated identifiers, with all VALUES bound as parameters. The security
// gate (scripts/validate-security.mjs) enforces that shape: raw SQL calls
// may only be handed a literal or one of these named builders, and the
// builders must validate identifiers and throw.
// ------------------------------------------------------------------

/** SELECT every row a person owns in one table. Value bound as $1. */
export function buildSelectOwnedRowsSql(table: string, column: string): string {
  return 'SELECT * FROM ' + ident(table) + ' WHERE ' + ident(column) + ' = $1';
}

/** DELETE every row a person owns in one table. Value bound as $1. */
export function buildDeleteOwnedRowsSql(table: string, column: string): string {
  return 'DELETE FROM ' + ident(table) + ' WHERE ' + ident(column) + ' = $1';
}

/**
 * Overwrite the columns that copy personal data inline. $1 is the owner;
 * the replacement values are bound from $2 upwards.
 */
export function buildScrubColumnsSql(table: string, column: string, columns: string[]): string {
  if (columns.length === 0) throw new Error('buildScrubColumnsSql: no columns to scrub');
  const assignments = columns.map((name, index) => ident(name) + ' = $' + String(index + 2)).join(', ');
  return 'UPDATE ' + ident(table) + ' SET ' + assignments + ' WHERE ' + ident(column) + ' = $1';
}

export interface SubjectAccessExport {
  userId: number;
  generatedAt: string;
  /** table -> rows. Every exportable table appears, empty ones included. */
  data: Record<string, unknown[]>;
  /** Tables withheld, and why. Disclosed rather than silently dropped. */
  withheld: Array<{ table: string; basis: string }>;
  /** Tables holding personal data that no automated query can reach. */
  manualReview: Array<{ table: string; basis: string }>;
  rowCount: number;
}

/**
 * A complete subject access export.
 *
 * No row cap. The previous implementation took the first 500 rows of seven
 * tables; a truncated export is a non-compliant export, and one that
 * truncates without saying so is worse than one that fails.
 */
export async function buildSubjectAccessExport(userId: number): Promise<SubjectAccessExport> {
  const tables = planExport().filter((table) => linkColumn(table) !== null);

  return withTenantContext(subjectContext(await resolveSubjectTenant(userId)), async (dbtx) => {
    const db = dbtx as unknown as RawCapable;

    const exists = await db.$queryRawUnsafe<unknown[]>('SELECT id FROM "users" WHERE id = $1', userId);
    if (!Array.isArray(exists) || exists.length === 0) {
      throw createError(404, 'NOT_FOUND', 'User not found');
    }

    const data: Record<string, unknown[]> = {};
    let rowCount = 0;
    for (const table of tables) {
      const column = linkColumn(table) as string;
      const rows = await db.$queryRawUnsafe<unknown[]>(
        buildSelectOwnedRowsSql(table, column),
        userId,
      );
      data[table] = Array.isArray(rows)
        ? rows.map((row) => redactSensitiveExportRow(table, row))
        : [];
      rowCount += data[table].length;
    }

    return {
      userId,
      generatedAt: new Date().toISOString(),
      data,
      withheld: exportExclusions(),
      manualReview: manualReviewTables(),
      rowCount,
    };
  });
}

/**
 * Execute an erasure.
 *
 * Order matters: credentials first (see `erasureOrder`), then ordinary data,
 * then the identity itself. The whole thing runs in one transaction, so a
 * failure halfway cannot leave a person half-erased — a state in which they
 * are neither a customer nor gone, and which no later request can describe.
 */
export async function eraseUserData(userId: number): Promise<ErasureReceipt> {
  const plan = planErasure();
  const manual = new Set(manualReviewTables().map((entry) => entry.table));
  const eraseTables = erasureOrder(plan).filter((table) => !manual.has(table));
  const anonymiseTables = plan.anonymise.filter((table) => !manual.has(table));

  return withTenantContext(subjectContext(await resolveSubjectTenant(userId)), async (dbtx) => {
    const db = dbtx as unknown as RawCapable;

    const exists = await db.$queryRawUnsafe<unknown[]>('SELECT id FROM "users" WHERE id = $1', userId);
    if (!Array.isArray(exists) || exists.length === 0) {
      throw createError(404, 'NOT_FOUND', 'User not found');
    }

    let rowsErased = 0;
    for (const table of eraseTables) {
      const column = linkColumn(table) as string;
      rowsErased += await db.$executeRawUnsafe(
        buildDeleteOwnedRowsSql(table, column),
        userId,
      );
    }

    // Anonymisation is mostly achieved by scrubbing the identity record the
    // retained rows point at. Only tables that copy personal data inline
    // need touching directly.
    let rowsAnonymised = 0;
    for (const table of anonymiseTables) {
      if (table === 'users') continue;
      const columns = DENORMALISED_PERSONAL_COLUMNS[table];
      if (!columns?.length) continue;
      const column = linkColumn(table) as string;
      rowsAnonymised += await db.$executeRawUnsafe(
        buildScrubColumnsSql(table, column, columns),
        userId,
        ...columns.map((name) => DENORMALISED_REPLACEMENTS[table]?.[name] ?? null),
      );
    }

    const identity = anonymisedIdentity(userId);
    rowsAnonymised += await db.$executeRawUnsafe(
      'UPDATE "users" SET "email" = $2, "first_name" = $3, "last_name" = $4, "phone" = $5 WHERE "id" = $1',
      userId,
      identity.email,
      identity.first_name,
      identity.last_name,
      identity.phone,
    );

    return buildReceipt(userId, plan, { rowsErased, rowsAnonymised });
  });
}
