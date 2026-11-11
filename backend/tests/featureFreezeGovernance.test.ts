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
        prismaModels: 876,
        // 114 + 1 (Google Ads, PR #188)
        prismaEnums: 115,
        // 1929 + 9 (PR #184) + 9 (Visitor Intelligence) + 3 (Meta Pixel, PR #186) + 5 (TikTok Pixel, PR #189) + 9 (Google Ads, PR #188)
        // + 7 (Google Analytics, PR #190; registered in approvedExceptions under FF-2026-11-11)
        openApiPaths: 1971,
        // 2391 + 12 (PR #184) + 10 (Visitor Intelligence) + 4 (Meta Pixel, PR #186) + 6 (TikTok Pixel, PR #189) + 10 (Google Ads, PR #188)
        // + 9 (Google Analytics, PR #190; registered in approvedExceptions under FF-2026-11-11)
        openApiOperations: 2442,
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
      '- **Module & File Locations:**',
      '- **Current Implementation Status:**',
      '- **Dependencies:**',
      '- **Acceptance Criteria:**',
      '- **Automated Tests:**',
      '- **Verification Evidence:**',
    ];

    for (const section of sections) {
      const title = section.split('\n')[0];
      for (const field of requiredFields) {
        // Verification Evidence may carry a date label, e.g. "**Verification Evidence (2026-11-04):**",
        // which the backlog uses for dated evidence. The field itself is still required.
        const present = field === '- **Verification Evidence:**'
          ? /^- \*\*Verification Evidence(?: \(\d{4}-\d{2}-\d{2}\))?:\*\*/m.test(section)
          : section.includes(field);
        expect(present, `Backlog item "${title}" missing ${field}`).toBe(true);
      }
      const statusMatch = section.match(/- \*\*Current Implementation Status:\*\* `(NOT_STARTED|IN_PROGRESS|BLOCKED|VERIFIED|APPROVED)`/);
      expect(statusMatch, `Backlog item "${title}" must use canonical status enum`).not.toBeNull();
    }
  });

  it('measures non-zero surface across models, enums, services, routes, OpenAPI, and frontend pages', () => {
    const surface = measureSurface(repoRoot);
    expect(surface.prismaModels).toBe(876);
    expect(surface.prismaEnums).toBe(115);
    expect(surface.backendServices).toBeGreaterThanOrEqual(497);
    expect(surface.backendRoutes).toBeGreaterThanOrEqual(236);
    expect(surface.frontendPages).toBeGreaterThanOrEqual(324);
  });
});
