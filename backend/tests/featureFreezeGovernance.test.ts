import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — .mjs governance script verified directly at runtime
import { verifyFeatureFreeze, measureSurface } from '../../scripts/verify-feature-freeze.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

describe('Session 1 — Feature Freeze & Scope Governance', () => {
  it('enforces exact frozen baseline counts with zero unapproved additions or removals', () => {
    const result = verifyFeatureFreeze(repoRoot);
    expect(result.policy).toBe('FEATURE_FREEZE_ACTIVE');
    expect(result.failures).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.actual).toEqual(
      expect.objectContaining({
        // 864 frozen + 4 (PR #184 drift) + 6 (Visitor Intelligence) + 2 (Google Ads, PR #188)
        // + 3 (Barcode & Label Studio: barcode_studio_templates, barcode_generation_records, barcode_bulk_jobs; FF-2026-11-13)
        // + 3 (AI Agent Ecosystem Phase 2, 2026-11-21: AiAgentGoal, AiAgentMessage, AiAgentFinding; registered in approvedExceptions under AI-AGENT-ECOSYSTEM-2026-11-21)
        // + 1 (PushSubscription, 2026-11-27; registered under FF-2026-11-27-POST-PURCHASE-PARITY)
        // 883 -> 904 (2026-12-16): licensing-wave / email-verification / NG-provider
        // schema growth re-pinned in approvedExceptions (drift re-pin 2026-12-16).
        // 904 -> 906 (2026-12-18): VendorPayoutAccount +
        // PayoutAccountChangeVerification (secure payout account changes;
        // drift re-pin 2026-12-21).
        // 906 -> 910 (2026-12-22): Government Services & Payments Slice 1
        // catalogue (GovernmentAgency, GovernmentService,
        // GovernmentServiceField, GovernmentProviderConfiguration;
        // FF-2026-12-22-government-services).
        // 910 -> 914 (2026-12-23): Slice 3 payment lifecycle tables
        // (GovernmentPaymentTransaction, GovernmentPaymentReference,
        // GovernmentPaymentVerification, GovernmentPaymentNotification;
        // same ticket).
        // 914 -> 916 (2026-12-23): Slice 4 receipt tables
        // (GovernmentPaymentReceipt, GovernmentReceiptDelivery; same ticket).
        prismaModels: 916,
        // 114 + 1 (Google Ads, PR #188)
        // + 4 (2026-12-22, Government Services Slice 1: GovernmentLevel,
        // GovProvider, GovEnvironment, GovernmentServiceStatus;
        // FF-2026-12-22-government-services)
        // + 2 (2026-12-23, Government Services Slice 3: GovernmentPaymentStatus,
        // GovernmentVerificationOutcome; same ticket)
        // + 1 (2026-12-23, Government Services Slice 4: GovernmentReceiptDeliveryStatus)
        prismaEnums: 122,
        // 1929 + 9 (PR #184) + 9 (Visitor Intelligence) + 3 (Meta Pixel, PR #186) + 5 (TikTok Pixel, PR #189) + 9 (Google Ads, PR #188)
        // + 7 (Google Analytics, PR #190) + 17 (Barcode & Label Studio; registered in approvedExceptions under FF-2026-11-13)
        // + 1 (product offers path, PR #192; approvedExceptions under FF-2026-11-14)
        // + 13 (AI Agent Ecosystem Phase 2: goals/messages/findings/insights/sweep/halt/autonomy endpoints on the existing /ai-workforce router; AI-AGENT-ECOSYSTEM-2026-11-21)
        // + 16 (Post-purchase, compare, Q&A, restock/price alerts, review photo upload, Web/Expo Push endpoints; FF-2026-11-27-POST-PURCHASE-PARITY)
        // + 2 (Email verification: POST /auth/verify-email redeem + POST /auth/verify-email/resend; FF-2026-12-11)
        // 2020 -> 2097 (2026-12-16): post-ticket licensing routes, the HeroSMS admin
        // paths the FF-2026-12-15 ticket deferred, and merged-but-unregistered growth
        // re-pinned in approvedExceptions (drift re-pin 2026-12-16).
        // 2097 -> 2101 (2026-12-21): OpenAPI regeneration surfaced four routes
        // already in the router tree (3 secure-payout + 1 gift-card
        // commercial-approval; drift re-pin 2026-12-21).
        // 2101 -> 2105 (2026-12-22): Government Services & Payments Slice 1
        // catalogue paths (categories, agencies, services, service detail;
        // FF-2026-12-22-government-services).
        // 2105 -> 2107 (2026-12-22): Slice 2 provider administration
        // (provider/readiness, provider/sync; same ticket).
        // 2107 -> 2113 (2026-12-23): Slice 3 payment lifecycle paths
        // (payments initiate/list/detail/verify/verifications + notifications;
        // same ticket).
        // 2113 -> 2117 (2026-12-23): Slice 4 customer-completion paths
        // (payments history/by-reference/receipt/resend; same ticket).
        openApiPaths: 2117,
        // 2391 + 12 (PR #184) + 10 (Visitor Intelligence) + 4 (Meta Pixel, PR #186) + 6 (TikTok Pixel, PR #189) + 10 (Google Ads, PR #188)
        // + 9 (Google Analytics, PR #190) + 20 (Barcode & Label Studio; registered in approvedExceptions under FF-2026-11-13)
        // + 1 (product offers operation, PR #192; approvedExceptions under FF-2026-11-14)
        // + 15 (AI Agent Ecosystem Phase 2 operations; AI-AGENT-ECOSYSTEM-2026-11-21)
        // + 2 Blockonomics GET webhook routes (approved exception FF-2026-11-27)
        // + 20 (Post-purchase, compare, Q&A, restock/price alerts, review photo upload, Web/Expo Push operations; FF-2026-11-27-POST-PURCHASE-PARITY)
        // + 2 (Email verification operations: redeem + resend; FF-2026-12-11)
        // 2502 -> 2592 (2026-12-16): same drift re-pin as openApiPaths above.
        // 2592 -> 2596 (2026-12-21): the four surfaced paths above (drift re-pin).
        // 2596 -> 2600 (2026-12-22): the four Slice 1 catalogue operations
        // above (FF-2026-12-22-government-services).
        // 2600 -> 2602 (2026-12-22): the two Slice 2 provider operations
        // above (same ticket).
        // 2602 -> 2608 (2026-12-23): the six Slice 3 payment lifecycle
        // operations above (same ticket).
        // 2608 -> 2612 (2026-12-23): the four Slice 4 customer-completion
        // operations above (same ticket).
        openApiOperations: 2612,
      }),
    );
  });

  it('maintains a central production-readiness backlog where every task defines all 6 mandatory governance fields', () => {
    const backlogPath = path.join(repoRoot, 'docs', 'ops', 'production-stabilization-backlog.md');
    expect(fs.existsSync(backlogPath)).toBe(true);
    const content = fs.readFileSync(backlogPath, 'utf8');
    const sections = content.split(/^### BL-\d+\s+—\s+/m).slice(1);
    expect(sections.length).toBeGreaterThanOrEqual(15);

    const requiredFields = [
      '- Module & File Locations:',
      '- Current Implementation Status:',
      '- Dependencies:',
      '- Acceptance Criteria:',
      '- Automated Tests:',
      '- Verification Evidence:',
    ];

    for (const section of sections) {
      const title = section.split('\n')[0];
      for (const field of requiredFields) {
        // Verification Evidence may carry a date label, e.g. "Verification Evidence (2026-11-04):",
        // which the backlog uses for dated evidence. The field itself is still required.
        const present = field === '- Verification Evidence:'
          ? /^- Verification Evidence(?: \(\d{4}-\d{2}-\d{2}\))?:/m.test(section)
          : section.includes(field);
        expect(present, `Backlog item "${title}" missing ${field}`).toBe(true);
      }
      const statusMatch = section.match(/- Current Implementation Status: `(NOT_STARTED|IN_PROGRESS|BLOCKED|VERIFIED|APPROVED)`/);
      expect(statusMatch, `Backlog item "${title}" must use canonical status enum`).not.toBeNull();
    }
  });

  it('measures non-zero surface across models, enums, services, routes, OpenAPI, and frontend pages', () => {
    const surface = measureSurface(repoRoot);
    // 879 -> 882 (2026-11-21): AI Agent Ecosystem Phase 2 adds AiAgentGoal,
    // AiAgentMessage and AiAgentFinding (approvedExceptions, AI-AGENT-ECOSYSTEM-2026-11-21).
    // 883 -> 904 (2026-12-16): licensing-wave / email-verification / NG-provider
    // schema growth re-pinned in approvedExceptions (drift re-pin 2026-12-16).
    // 904 -> 906 (2026-12-18): secure payout account changes add
    // VendorPayoutAccount and PayoutAccountChangeVerification (drift re-pin
    // 2026-12-21 in approvedExceptions).
    // 906 -> 910 (2026-12-22): Government Services & Payments Slice 1 adds
    // GovernmentAgency, GovernmentService, GovernmentServiceField and
    // GovernmentProviderConfiguration (FF-2026-12-22-government-services).
    // 910 -> 914 (2026-12-23): Slice 3 adds the four tenant payment
    // lifecycle tables (same ticket).
    // 914 -> 916 (2026-12-23): Slice 4 adds the two tenant receipt tables.
    expect(surface.prismaModels).toBe(916);
    // 115 -> 119 (2026-12-22): GovernmentLevel, GovProvider, GovEnvironment,
    // GovernmentServiceStatus (same ticket).
    // 119 -> 121 (2026-12-23): GovernmentPaymentStatus,
    // GovernmentVerificationOutcome (same ticket).
    // 121 -> 122 (2026-12-23): GovernmentReceiptDeliveryStatus (Slice 4).
    expect(surface.prismaEnums).toBe(122);
    expect(surface.backendServices).toBeGreaterThanOrEqual(514);
    expect(surface.backendRoutes).toBeGreaterThanOrEqual(239);
    expect(surface.frontendPages).toBeGreaterThanOrEqual(348);
  });
});
