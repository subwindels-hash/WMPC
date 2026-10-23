import { describe, expect, it } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { conversionQuerySchema } from '../src/controllers/localization.controller.js';
import { createB2BAccount, createTeamForUser, listTeamsForUser } from '../src/services/b2b.service.js';
import { listAbacPolicies } from '../src/services/enterpriseIAM.service.js';
import { listRadar } from '../src/services/governanceRepository.service.js';

const prisma = tenantPrisma();
const PREFIX = 'dashboard-contract-';

describe('dashboard contract query validation', () => {
  it('coerces a numeric query-string amount to a finite number', () => {
    expect(conversionQuerySchema.parse({ amount: '125.50', from: 'USD', to: 'NGN' })).toEqual({
      amount: 125.5,
      from: 'USD',
      to: 'NGN',
    });
  });

  it('rejects invalid amounts and malformed currency codes', () => {
    expect(() => conversionQuerySchema.parse({ amount: 'not-a-number', from: 'USD', to: 'NGN' })).toThrow();
    expect(() => conversionQuerySchema.parse({ amount: 'Infinity', from: 'USD', to: 'NGN' })).toThrow();
    expect(() => conversionQuerySchema.parse({ amount: '10', from: 'US', to: 'NGN' })).toThrow();
  });
});

describeDb('dashboard contract persistence regressions', () => {
  beforeAllDb(async () => {
    await prisma.b2BTeam.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await prisma.b2BAccount.deleteMany({ where: { contact_email: { startsWith: PREFIX } } });
    await prisma.abacPolicy.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await prisma.technologyRadar.deleteMany({ where: { name: { startsWith: PREFIX } } });
  });

  afterAllDb(async () => {
    await prisma.b2BTeam.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await prisma.b2BAccount.deleteMany({ where: { contact_email: { startsWith: PREFIX } } });
    await prisma.abacPolicy.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await prisma.technologyRadar.deleteMany({ where: { name: { startsWith: PREFIX } } });
  });

  itDb('persists owner teams and denies another user access by account ID', async () => {
    const account = await createB2BAccount(1, {
      companyName: `${PREFIX}company-${uniq()}`,
      contactEmail: `${PREFIX}${uniq()}@example.com`,
    });
    const team = await createTeamForUser({
      actorId: 1,
      platformAdmin: false,
      accountId: account.id,
      name: `${PREFIX}team-${uniq()}`,
      members: [],
    });

    const ownerTeams = await listTeamsForUser({ actorId: 1, platformAdmin: false, accountId: account.id });
    expect(ownerTeams.map(item => item.id)).toEqual([team.id]);
    expect(await listTeamsForUser({ actorId: 999, platformAdmin: false, accountId: account.id })).toEqual([]);
    await expect(createTeamForUser({
      actorId: 999,
      platformAdmin: false,
      accountId: account.id,
      name: `${PREFIX}denied-${uniq()}`,
      members: [],
    })).rejects.toThrow('cannot manage teams');
  });

  itDb('lists only the current tenant ABAC policies', async () => {
    const resource = `${PREFIX}resource-${uniq()}`;
    const own = await prisma.abacPolicy.create({ data: { tenant_id: 1, name: `${PREFIX}own-${uniq()}`, resource, action: 'read', conditions: {} } });
    const other = await prisma.abacPolicy.create({ data: { tenant_id: 2, name: `${PREFIX}other-${uniq()}`, resource, action: 'read', conditions: {} } });

    const policies = await listAbacPolicies({ resource });
    expect(policies.map(policy => policy.id)).toEqual([own.id]);
    expect(policies.map(policy => policy.id)).not.toContain(other.id);
  });

  itDb('sorts technology-radar entries with Prisma multi-order clauses', async () => {
    const quadrant = `${PREFIX}quadrant-${uniq()}`;
    await prisma.technologyRadar.create({ data: { tenant_id: 1, name: `${PREFIX}trial-${uniq()}`, quadrant, ring: 'TRIAL' } });
    await prisma.technologyRadar.create({ data: { tenant_id: 1, name: `${PREFIX}adopt-${uniq()}`, quadrant, ring: 'ADOPT' } });

    const entries = await listRadar(quadrant);
    expect(entries.map(entry => entry.ring)).toEqual(['ADOPT', 'TRIAL']);
  });
});
