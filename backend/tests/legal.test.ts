import { describe, it, expect } from 'vitest';
import { pendingAcceptance } from '../src/services/legal.service.js';

describe('legal: pending acceptance', () => {
  const active = [
    { type: 'TERMS_OF_SERVICE', id: 1, effective_at: new Date('2026-01-01') },
    { type: 'PRIVACY_POLICY', id: 2, effective_at: new Date('2026-01-01') },
    { type: 'COOKIE_POLICY', id: 3, effective_at: new Date('2026-01-01') },
  ];

  it('returns all active docs when nothing accepted', () => {
    const pending = pendingAcceptance(active, []);
    expect(pending).toHaveLength(3);
    expect(pending.map((p) => p.type).sort()).toEqual(['COOKIE_POLICY', 'PRIVACY_POLICY', 'TERMS_OF_SERVICE']);
  });

  it('excludes accepted documents', () => {
    const pending = pendingAcceptance(active, [{ document_id: 1 }, { document_id: 3 }]);
    expect(pending).toHaveLength(1);
    expect(pending[0].type).toBe('PRIVACY_POLICY');
  });

  it('returns empty when all accepted', () => {
    expect(pendingAcceptance(active, active.map((d) => ({ document_id: d.id })))).toHaveLength(0);
  });

  it('handles empty active list', () => {
    expect(pendingAcceptance([], [{ document_id: 99 }])).toHaveLength(0);
  });
});
