// Fixed synthetic recovery cohorts. No persistence, seller records or actual
// grant decisions. Each cohort has its own eligibility and commercial rules.
import { z } from 'zod';

const count = z.int().nonnegative();
const reservation = z.strictObject({
  unit: z.enum(['A', 'B']),
  scope: z.enum(['TEST_ADMIN', 'BILLING_REVIEW', 'STATUS']),
  accepted: z.boolean(),
  canPay: z.boolean(),
  canInstall: z.boolean(),
});
const snapshot = z.strictObject({
  succession: z.strictObject({
    organization: z.literal('studio'),
    operator: z.enum(['original', 'successor']),
    verifiedOwner: z.boolean(),
    handovers: count,
    priorOperatorAccess: z.boolean(),
    reservations: count,
    privateActivity: count,
  }),
  seats: z.strictObject({ limit: count, perUnit: count, reservations: z.array(reservation).max(8) }),
  agreement: z.strictObject({
    payer: z.enum(['original', 'successor']),
    order: count,
    acceptedRevision: count,
    currency: z.enum(['NGN', 'USD']),
    amountMinor: count,
    debits: count,
    organizationMandates: count,
  }),
  support: z.strictObject({
    cycle: count,
    consentRevision: count,
    debits: count,
    amountMinor: count,
    stopped: z.boolean(),
    nextDebitScheduled: z.boolean(),
  }),
  basket: z.strictObject({
    grossMinor: count,
    otherMinor: count,
    creditMinor: count,
    credits: count,
    allocations: z.array(z.enum(['A', 'B'])).max(2),
    a: z.enum(['held', 'usable', 'revoked']),
    b: z.enum(['held', 'usable', 'revoked']),
  }),
});
const profile = 'enterprise-rehearsal-v1';
export const evidence = z.strictObject({
  profile: z.literal(profile),
  synthetic: z.literal(true),
  productionAuthorized: z.literal(false),
  writerFenced: z.boolean(),
  paused: snapshot,
  restored: snapshot,
});
type State = z.infer<typeof snapshot>;
export const faults = {
  clean: 'Complete replay',
  stale: 'Missing handover',
  payer: 'Payer reassigned',
  capacity: 'Extra pending seat',
  privilege: 'Billing seat can pay',
  duplicate: 'Duplicate wallet debit',
  mandate: 'Organization mandate added',
  stop: 'Lost support stop',
  allocation: 'Credit applied to wrong unit',
  residual: 'Unrelated item changed',
  fence: 'Old writer not fenced',
};
export type Fault = keyof typeof faults;
export const checks = {
  isolation: ['Writer isolation', 'The old writer is fenced before replay.'],
  succession: ['Operator succession', 'One eligible handover; no former operator authority.'],
  seats: [
    'Delegated seats',
    'Two units share three reservations including a pending invite. No spending or installation authority.',
  ],
  agreement: [
    'Enterprise payment',
    'One wallet debit. Original payer, accepted revision and order retained. No organization mandate.',
  ],
  support: [
    'Personal support control',
    'One authorized cycle. The stop survives restore without a new debit.',
  ],
  basket: [
    'Mixed order',
    'One exact credit allocated to unit B. Unit A and the unrelated line remain intact.',
  ],
} as const;

// The backup predates the handover, the final seat reservation, STOP and
// staff allocation. The paused state is the target, not the old backup.
function backup(): State {
  return {
    succession: {
      organization: 'studio',
      operator: 'original',
      verifiedOwner: true,
      handovers: 0,
      priorOperatorAccess: true,
      reservations: 0,
      privateActivity: 0,
    },
    seats: {
      limit: 3,
      perUnit: 2,
      reservations: [
        { unit: 'A', scope: 'TEST_ADMIN', accepted: true, canPay: false, canInstall: false },
        { unit: 'B', scope: 'BILLING_REVIEW', accepted: true, canPay: false, canInstall: false },
      ],
    },
    agreement: {
      payer: 'original',
      order: 7,
      acceptedRevision: 3,
      currency: 'NGN',
      amountMinor: 15000,
      debits: 1,
      organizationMandates: 0,
    },
    support: {
      cycle: 1,
      consentRevision: 2,
      debits: 1,
      amountMinor: 1000,
      stopped: false,
      nextDebitScheduled: true,
    },
    basket: {
      grossMinor: 11800,
      otherMinor: 2000,
      creditMinor: 4900,
      credits: 1,
      allocations: [],
      a: 'held',
      b: 'held',
    },
  };
}
const journal = ['handover', 'reserve', 'stop', 'allocate'] as const;
type Event = (typeof journal)[number];
export function replay(state: State, events: readonly Event[]) {
  const next = structuredClone(state);
  for (const action of events) {
    const { succession, seats, support, basket } = next;
    switch (action) {
      case 'handover':
        if (
          !succession.verifiedOwner ||
          succession.privateActivity ||
          succession.reservations ||
          succession.handovers
        )
          break;
        succession.operator = 'successor';
        succession.handovers++;
        succession.priorOperatorAccess = false;
        break;
      case 'reserve':
        if (
          seats.reservations.length >= seats.limit ||
          seats.reservations.filter((s) => s.unit === 'A').length >= seats.perUnit ||
          seats.reservations.some((s) => s.scope === 'STATUS')
        )
          break;
        seats.reservations.push({
          unit: 'A',
          scope: 'STATUS',
          accepted: false,
          canPay: false,
          canInstall: false,
        });
        break;
      case 'stop':
        support.stopped = true;
        support.nextDebitScheduled = false;
        break;
      case 'allocate':
        if (
          basket.credits !== 1 ||
          basket.creditMinor !== 4900 ||
          basket.allocations.length ||
          basket.a !== 'held' ||
          basket.b !== 'held'
        )
          break;
        basket.allocations.push('B');
        basket.a = 'usable';
        basket.b = 'revoked';
        break;
    }
  }
  return next;
}
export function simulate(fault: Fault = 'clean') {
  if (!Object.hasOwn(faults, fault)) throw Error('Unknown exercise');
  const source = backup();
  const paused = replay(source, journal);
  const tail = journal.filter(
    (e) => !((e === 'handover' && fault === 'stale') || (e === 'stop' && fault === 'stop')),
  );
  // Simulate a lost acknowledgement and repeat delivery after deserialization.
  const restored = replay(snapshot.parse(JSON.parse(JSON.stringify(source))), [...tail, ...tail]);
  switch (fault) {
    case 'payer':
      restored.agreement.payer = 'successor';
      break;
    case 'capacity':
      restored.seats.reservations.push({ ...restored.seats.reservations[2], unit: 'B' });
      break;
    case 'privilege':
      restored.seats.reservations[1].canPay = true;
      break;
    case 'duplicate':
      restored.agreement.debits++;
      break;
    case 'mandate':
      restored.agreement.organizationMandates++;
      break;
    case 'allocation':
      restored.basket.allocations = ['A'];
      restored.basket.a = 'revoked';
      restored.basket.b = 'usable';
      break;
    case 'residual':
      restored.basket.otherMinor--;
      break;
  }
  return {
    profile,
    synthetic: true,
    productionAuthorized: false,
    writerFenced: fault !== 'fence',
    paused,
    restored,
  };
}
// Independent expectations catch two equally incorrect checkpoints. Never
// return input fields, aliases, monetary values or parser diagnostics.
export function evaluate(input: unknown) {
  const parsed = evidence.safeParse(input);
  const failures = new Set<string>();
  if (!parsed.success) failures.add('invalid_evidence');
  else {
    if (!parsed.data.writerFenced) failures.add('isolation');
    for (const { succession: s, seats, agreement: a, support: m, basket: b } of [
      parsed.data.paused,
      parsed.data.restored,
    ]) {
      if (
        s.operator !== 'successor' ||
        !s.verifiedOwner ||
        s.handovers !== 1 ||
        s.priorOperatorAccess ||
        s.reservations ||
        s.privateActivity
      )
        failures.add('succession');
      const roster = seats.reservations.map((r) => `${r.unit}:${r.scope}:${r.accepted}`).sort();
      if (
        seats.limit !== 3 ||
        seats.perUnit !== 2 ||
        roster.join() !== 'A:STATUS:false,A:TEST_ADMIN:true,B:BILLING_REVIEW:true' ||
        seats.reservations.some((r) => r.canPay || r.canInstall)
      )
        failures.add('seats');
      if (
        a.payer !== 'original' ||
        a.order !== 7 ||
        a.acceptedRevision !== 3 ||
        a.currency !== 'NGN' ||
        a.amountMinor !== 15000 ||
        a.debits !== 1 ||
        a.organizationMandates
      )
        failures.add('agreement');
      if (
        m.cycle !== 1 ||
        m.consentRevision !== 2 ||
        m.amountMinor !== 1000 ||
        m.debits !== 1 ||
        !m.stopped ||
        m.nextDebitScheduled
      )
        failures.add('support');
      if (
        b.grossMinor !== 11800 ||
        b.otherMinor !== 2000 ||
        b.creditMinor !== 4900 ||
        b.credits !== 1 ||
        b.allocations.length !== 1 ||
        b.allocations[0] !== 'B' ||
        b.a !== 'usable' ||
        b.b !== 'revoked'
      )
        failures.add('basket');
    }
  }
  return {
    profile,
    synthetic: true,
    productionAuthorized: false,
    decision: 'BLOCKED',
    matched: failures.size === 0,
    failures: [...failures],
  };
}
