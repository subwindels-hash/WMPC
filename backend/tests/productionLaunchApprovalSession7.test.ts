import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(__dirname, '../..');

const ALLOWED_STATUSES = new Set([
  'NOT_STARTED',
  'IN_PROGRESS',
  'BLOCKED',
  'VERIFIED',
  'APPROVED',
]);

describe('Session 7 — Production Launch Approval Governance & Truthful 3-Tier Status Separation', () => {
  it('enforces explicit NOT_STARTED / IN_PROGRESS / BLOCKED / VERIFIED / APPROVED statuses and separates code-complete, staging-verified, and production-approved', () => {
    const raw = fs.readFileSync(path.join(repoRoot, 'docs/ops/production-status.json'), 'utf8');
    const status = JSON.parse(raw) as {
      releaseStatus: string;
      certifiedCapabilities: unknown[];
      productionStabilizationProgram?: {
        allowedStatuses: string[];
        readinessTiers: {
          codeComplete: string;
          stagingVerified: string;
          productionApproved: string;
        };
        realPaymentsActivated: boolean;
        sessions: Array<{
          session: number;
          name: string;
          codeComplete: string;
          stagingVerified: string;
          productionApproved: string;
        }>;
        backlogItems: Array<{
          id: string;
          status: string;
          codeComplete: string;
          stagingVerified: string;
          productionApproved: string;
        }>;
      };
    };

    // Never claim production certification while external staging/sandbox/RDS blockers exist
    expect(status.releaseStatus).toBe('NOT_PRODUCTION_CERTIFIED');
    expect(status.certifiedCapabilities).toEqual([]);

    const prog = status.productionStabilizationProgram;
    expect(prog).toBeDefined();
    expect(prog!.allowedStatuses).toEqual([
      'NOT_STARTED',
      'IN_PROGRESS',
      'BLOCKED',
      'VERIFIED',
      'APPROVED',
    ]);
    expect(prog!.realPaymentsActivated).toBe(false);

    // Current code completion is partial: local checks pass, but the IaC policy findings and provider-backed validation remain open.
    expect(prog!.readinessTiers.codeComplete).toBe('PARTIAL');
    expect(prog!.readinessTiers.locallyVerified).toBe('PARTIAL');
    expect(prog!.readinessTiers.stagingVerified).toBe('BLOCKED');
    expect(prog!.readinessTiers.productionApproved).toBe('BLOCKED');

    expect(prog!.sessions).toHaveLength(7);
    for (const s of prog!.sessions) {
      expect(ALLOWED_STATUSES.has(s.codeComplete)).toBe(true);
      expect(ALLOWED_STATUSES.has(s.stagingVerified)).toBe(true);
      expect(ALLOWED_STATUSES.has(s.productionApproved)).toBe(true);
      // No session may claim APPROVED for production while releaseStatus is NOT_PRODUCTION_CERTIFIED
      expect(s.productionApproved).not.toBe('APPROVED');
    }

    expect(prog!.backlogItems).toHaveLength(15);
    for (const item of prog!.backlogItems) {
      expect(ALLOWED_STATUSES.has(item.status)).toBe(true);
      expect(ALLOWED_STATUSES.has(item.codeComplete)).toBe(true);
      expect(ALLOWED_STATUSES.has(item.stagingVerified)).toBe(true);
      expect(ALLOWED_STATUSES.has(item.productionApproved)).toBe(true);
    }

    // All current technical certification gates remain BLOCKED until their real evidence exists.
    const blockedIds = prog!.backlogItems.filter((i) => i.status === 'BLOCKED').map((i) => i.id);
    expect(blockedIds).toEqual(['BL-05', 'BL-07', 'BL-08', 'BL-09', 'BL-10']);
  });

  it('publishes the comprehensive WMPC Production Certification Report with all 9 current assessment sections', () => {
    const reportPath = path.join(repoRoot, 'docs/ops/WMPC_PRODUCTION_CERTIFICATION_REPORT.md');
    expect(fs.existsSync(reportPath)).toBe(true);
    const content = fs.readFileSync(reportPath, 'utf8');
    const requiredHeadings = [
      '## 1. Executive disposition',
      '## 2. Feature freeze and launch scope',
      '## 3. BL-05 — AWS staging assessment',
      '## 4. BL-07 — external provider certification',
      '## 5. BL-10 — hosted AWS RDS snapshot/PITR',
      '## 6. Tenant, financial, webhook, withdrawal, and secrets controls',
      '## 7. Local verification summary',
      '## 8. Separate Prisma performance workstream (non-breaking)',
      '## 9. Required interventions and approvals',
      '## Final recommendation',
    ];
    for (const heading of requiredHeadings) {
      expect(content).toContain(heading);
    }
    expect(content).toContain('NOT_PRODUCTION_CERTIFIED');
  });
});
