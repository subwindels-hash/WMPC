// D7.8 executable design only. These are hypothetical server-resolved facts,
// NOT a request schema or a runtime authorization layer. No I/O or grants.
export const states = [
  'DRAFT',
  'CONSENTED',
  'READY',
  'SUBMITTED',
  'APPROVED',
  'SUSPENDED',
  'REVOKED',
] as const;
export type State = (typeof states)[number];
export type Action =
  | 'EDIT'
  | 'CONSENT'
  | 'ATTEST'
  | 'SUBMIT'
  | 'WITHDRAW'
  | 'RETURN'
  | 'APPROVE'
  | 'SUSPEND'
  | 'REOPEN'
  | 'REVOKE'
  | 'CHECK'
  | 'PROMOTE';
type Person = { tenant: number | null; id: number; active: boolean };
type Holder =
  | { kind: 'personal'; user: Person }
  | {
      kind: 'organization';
      tenant: number | null;
      active: boolean;
      member: Person;
      role: 'OWNER' | 'ADMIN' | 'MEMBER';
    };
export type Facts = {
  app: {
    tenant: number;
    id: string;
    revision: number;
    seq: number;
    state: State;
    environment: 'SANDBOX' | 'PRODUCTION';
    digest: string;
    product: number;
    seller: number;
  };
  expectedSeq: number;
  holder: Holder;
  actor: Person & {
    role: 'DEVELOPER' | 'VENDOR' | 'ADMIN' | 'SUPER_ADMIN' | 'RUNNER';
    permissions: string[];
    stepUp: boolean;
  };
  // Includes historical authors, holder representatives, seller participants,
  // submitter and current organization members for this revision.
  conflicts: number[];
  product: { tenant: number | null; id: number; seller: Person; eligible: boolean };
  consent: { digest: string; valid: boolean } | null;
  evidence: {
    source: 'CONTROLLED_RUNNER' | 'LOCAL_REPORT';
    digest: string;
    run: string;
    passed: boolean;
    reset: boolean;
    finished: number;
    expires: number;
  } | null;
  submission: { run: string; digest: string } | null;
  approval: { digest: string; run: string; reviewer: number; valid: boolean } | null;
  sandboxEnabled: boolean;
  now: number;
};
// Successful transitions specify the next state, never authorization to operate.
// Persistence, version increments, evidence disposal and locks are separate obligations.
export function transition(f: Facts, action: Action): State | null {
  const { app: a, actor: u, holder: h, product: p, evidence: e } = f;
  const validId = (id: number) => Number.isSafeInteger(id) && id > 0;
  const local = (person: Person) => person.tenant === a.tenant && person.active && validId(person.id);
  const can = (permission: string) => u.permissions.includes(permission);
  if (
    !validId(a.tenant) ||
    !validId(a.seq) ||
    !validId(a.revision) ||
    !validId(a.product) ||
    !validId(a.seller) ||
    !a.id ||
    !a.digest ||
    !local(u) ||
    !u.stepUp ||
    a.environment !== 'SANDBOX' ||
    a.seq !== f.expectedSeq ||
    !states.includes(a.state) ||
    a.state === 'REVOKED' ||
    action === 'PROMOTE'
  )
    return null;
  const representative = h.kind === 'personal' ? h.user : h.member;
  const owner =
    local(representative) &&
    (h.kind === 'personal' || (h.tenant === a.tenant && h.active && h.role === 'OWNER'));
  const developer =
    owner && u.role === 'DEVELOPER' && u.id === representative.id && can('manage_application');
  const seller = u.role === 'VENDOR' && u.id === a.seller && can('link_application');
  const staff =
    u.role === 'ADMIN' &&
    can('read') &&
    u.id !== a.seller &&
    u.id !== representative.id &&
    !f.conflicts.includes(u.id);
  const linked = p.tenant === a.tenant && p.id === a.product && p.seller.id === a.seller;
  // Stops do not depend on working evidence, a working runner or a live sale.
  if (action === 'REVOKE' && (developer || (seller && linked) || (staff && can('suspend_application'))))
    return 'REVOKED';
  if (action === 'SUSPEND' && a.state !== 'SUSPENDED' && staff && can('suspend_application'))
    return 'SUSPENDED';
  if (a.state === 'SUSPENDED')
    return action === 'REOPEN' && staff && can('suspend_application') ? 'DRAFT' : null;
  if (action === 'WITHDRAW' && developer && a.state === 'SUBMITTED') return 'DRAFT';
  if (action === 'EDIT' && developer && a.state !== 'SUBMITTED') return 'DRAFT';
  if (action === 'RETURN' && a.state === 'SUBMITTED' && staff && can('review_application')) return 'DRAFT';
  if (
    !f.sandboxEnabled ||
    !owner ||
    !linked ||
    !local(p.seller) ||
    !p.eligible ||
    representative.id === a.seller
  )
    return null;
  if (action === 'CONSENT' && seller && a.state === 'DRAFT' && !f.conflicts.includes(u.id))
    return 'CONSENTED';
  if (!f.consent?.valid || f.consent.digest !== a.digest) return null;
  if (
    !e ||
    e.source !== 'CONTROLLED_RUNNER' ||
    e.digest !== a.digest ||
    !e.run ||
    !e.passed ||
    !e.reset ||
    !validId(e.finished) ||
    !validId(e.expires) ||
    !validId(f.now) ||
    e.finished > f.now ||
    e.expires <= f.now
  )
    return null;
  if (
    action === 'ATTEST' &&
    a.state === 'CONSENTED' &&
    u.role === 'RUNNER' &&
    can('attest_application') &&
    u.id !== a.seller &&
    u.id !== representative.id &&
    !f.conflicts.includes(u.id)
  )
    return 'READY';
  if (action === 'SUBMIT' && a.state === 'READY' && developer) return 'SUBMITTED';
  if (f.submission?.digest !== a.digest || f.submission.run !== e.run) return null;
  // CHECK evaluates current effectiveness; it is not a write or a grant.
  const decision = f.approval;
  if (
    action === 'CHECK' &&
    a.state === 'APPROVED' &&
    developer &&
    decision?.valid &&
    decision.digest === a.digest &&
    decision.run === e.run &&
    validId(decision.reviewer) &&
    decision.reviewer !== a.seller &&
    decision.reviewer !== representative.id &&
    !f.conflicts.includes(decision.reviewer)
  )
    return 'APPROVED';
  if (action === 'APPROVE' && a.state === 'SUBMITTED' && staff && can('review_application'))
    return 'APPROVED';
  return null;
}
