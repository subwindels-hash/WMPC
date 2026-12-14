import { expect, vi } from 'vitest';
import { z } from 'zod';
import { getServiceContext, withTenantContext } from '../../src/config/database.js';
import { teamSeats } from '../../src/services/licenseTeam.service.js';
import { licenseState } from '../../src/services/licenseActivation.service.js';
import { sandbox } from '../../src/config/licenseProfile.js';

export async function verifyRestored() {
  if (!sandbox || process.env.WMPC_ENTERPRISE_PHASE !== 'restored') throw Error('Sandbox only');
  const revoked = process.env.WMPC_ENTERPRISE_PITR === '1';
  const id = z.int().positive();
  const { succession, delegation, basket } = z
    .strictObject({ succession: id, delegation: id, basket: id })
    .parse(JSON.parse(process.env.WMPC_ENTERPRISE_TENANTS!));
  const context = (tenantId: number) => getServiceContext('enterprise.restore', { tenantId });
  const team = async (tenant: number, actor: number) => {
    const result = await withTenantContext(context(tenant), (tx) =>
      teamSeats(tx, { scope: 'TEAM', tenant, actor }),
    );
    if (!('team' in result)) throw Error('Expected a team read');
    return result.team;
  };
  const ownership = async (tenant: number) =>
    withTenantContext(context(tenant), async (tx) => {
      const rows = await tx.$queryRaw<
        { operator_id: number; payer_id: number }[]
      >`SELECT operator_id,payer_id FROM license_ownership_history WHERE tenant_id=${tenant} AND holder_type='ORGANIZATION' AND operator_active`;
      expect(rows).toHaveLength(1);
      return rows[0];
    });
  try {
    const changed = await ownership(succession);
    expect(changed.operator_id).not.toBe(changed.payer_id);
    expect(await team(succession, changed.operator_id)).toMatchObject({
      role: 'OWNER',
      eligible: true,
      capacity: 12,
      orgUsed: 0,
    });
    expect(await team(succession, changed.payer_id)).toBeNull();
    const owner = await ownership(delegation);
    expect(owner.operator_id).toBe(owner.payer_id);
    const seats = await withTenantContext(context(delegation), (tx) =>
      tx.licenseChange.findMany({
        where: { tenant_id: delegation, kind: 'SEAT_ACCEPT' },
        select: { seat_user_id: true, seat_scope: true },
      }),
    );
    expect(seats).toHaveLength(2);
    const steward = seats.find((s) => s.seat_scope === 'SEAT_STEWARD')!.seat_user_id!;
    const billing = seats.find((s) => s.seat_scope === 'BILLING_REVIEW')!.seat_user_id!;
    expect(await team(delegation, steward)).toBeNull();
    expect(await team(delegation, billing)).toBeNull();
    expect(await team(delegation, owner.operator_id)).toMatchObject({
      role: 'OWNER',
      eligible: true,
      capacity: 12,
      orgUsed: revoked ? 2 : 3,
    });
    vi.stubEnv('LICENSE_TEAM_STEWARD_TENANTS', String(delegation));
    vi.stubEnv('LICENSE_TEAM_BILLING_TENANTS', String(delegation));
    const limited = await team(delegation, steward);
    expect(limited).toMatchObject({
      role: 'SEAT_STEWARD',
      reserved: revoked ? 2 : 3,
      seats: [{ accepted: false }],
    });
    expect(limited).not.toHaveProperty('price');
    const view = await team(delegation, billing);
    if (revoked) expect(view).toBeNull();
    else {
      expect(view).toMatchObject({ role: 'BILLING_REVIEW', price: { amount: '37.50', currency: 'NGN' } });
      for (const field of ['bindings', 'seats', 'installations', 'orderId', 'licenseId'])
        expect(view).not.toHaveProperty(field);
    }
    await withTenantContext(context(basket), async (tx) => {
      const units = await tx.licenseKey.findMany({
        where: { tenant_id: basket },
        select: { id: true, assigned_to_user_id: true },
      });
      expect(units).toHaveLength(2);
      const effects = [];
      for (const unit of units) {
        const state = await licenseState(
          tx,
          { tenant: basket, scope: 'OWNER', actor: unit.assigned_to_user_id! },
          { unit: unit.id },
        );
        effects.push({ refund: state.refund, allowed: state.decision.use.allowed });
      }
      expect(effects).toEqual(
        expect.arrayContaining([
          { refund: 'UNIT_REFUND', allowed: false },
          { refund: null, allowed: true },
        ]),
      );
    });
  } finally {
    vi.unstubAllEnvs();
  }
}
