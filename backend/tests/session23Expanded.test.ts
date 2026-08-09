import { describe, it, expect } from 'vitest';
import { RESERVED_STANDARDS, governanceGateFor, approvalEligible, standardsStatusCount, domainCoverage, backwardCompatibility } from '../src/services/futureReadyStandards.service.js';

// Session 23 Part XIX Batch 2 — reserved standards (Steps 251–260) pure helpers (no DB)

describe('Steps 251–260 future-ready standards (reserved, governance-gated)', () => {
  it('RESERVED_STANDARDS covers all 10 spec slots', () => {
    expect(RESERVED_STANDARDS).toHaveLength(10);
    expect(RESERVED_STANDARDS.map(s => s.step)).toEqual([251, 252, 253, 254, 255, 256, 257, 258, 259, 260]);
    const domains = RESERVED_STANDARDS.map(s => s.domain);
    expect(domains).toContain('quantum_crypto');
    expect(domains).toContain('tokenization');
    expect(domains).toContain('industrial_iot');
    expect(new Set(domains).size).toBe(10);
  });
  it('governanceGateFor maps bodies per domain', () => {
    expect(governanceGateFor('tokenization').bodies).toEqual(['security_review_board', 'compliance_committee']);
    expect(governanceGateFor('autonomous_ai_governance')).toEqual({ bodies: ['ai_governance_council'], quorum: 1 });
    expect(governanceGateFor('quantum_crypto').quorum).toBe(2);
    expect(governanceGateFor('unknown').bodies).toEqual([]);
  });
  it('approvalEligible requires RESERVED + gates met', () => {
    expect(approvalEligible('RESERVED', true).eligible).toBe(true);
    expect(approvalEligible('RESERVED', false).eligible).toBe(false);
    expect(approvalEligible('APPROVED', true).eligible).toBe(false);
    expect(approvalEligible('RESERVED', true, 'legal review pending').eligible).toBe(false);
  });
  it('standardsStatusCount + domainCoverage', () => {
    expect(standardsStatusCount([{ status: 'RESERVED' }, { status: 'RESERVED' }, { status: 'APPROVED' }])).toEqual({ reserved: 2, approved: 1, inProgress: 0, rejected: 0, total: 3 });
    expect(domainCoverage([{ domain: 'quantum_crypto' }]).covered).toEqual(['quantum_crypto']);
    expect(domainCoverage([{ domain: 'quantum_crypto' }]).missing.length).toBe(9);
    expect(domainCoverage([]).missing.length).toBe(10);
  });
  it('backwardCompatibility flags parallel-stack risks', () => {
    expect(backwardCompatibility({ domain: 'tokenization', touchesExisting: ['wallet', 'ledger'] }).compatible).toBe(false);
    expect(backwardCompatibility({ domain: 'tokenization', touchesExisting: ['wallet'] }).riskNotes[0]).toContain('reuse existing wallet');
    expect(backwardCompatibility({ domain: 'next_gen_commerce', touchesExisting: ['search'] }).compatible).toBe(false);
  });
});
