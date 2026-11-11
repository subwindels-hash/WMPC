// ============================================================
// WMPC — advertising-measurement consent is separate from
// marketing consent, in both directions.
//
// Owner decision of 2026-11-10: `advertising_measurement` must never
// authorise email, SMS, push or WhatsApp marketing. This suite runs the
// REAL marketing gate (campaign.service) and the REAL assistant tool
// (aiAgentRuntime.service) against an account whose only granted consent
// is `advertising_measurement`, and expects a refusal on every channel.
// The other direction — a marketing consent does not authorise the Meta
// Pixel — is exercised on the claim itself in metaPixel.service.test.ts
// ("a marketing-messages opt-in ... is not consent to advertising
// measurement"); here it is pinned at the level of the consent types.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, any>;

const store = vi.hoisted(() => ({
  consents: [] as Row[],
  queries: [] as Row[],
}));

/** A consent table that answers the two query shapes the marketing code uses. */
const consentRecord = {
  findMany: async ({ where }: Row) => {
    store.queries.push(where);
    const types: string[] = where.consent_type?.in ?? [where.consent_type];
    return store.consents.filter((row) => row.user_id === where.user_id && types.includes(row.consent_type));
  },
  findFirst: async ({ where }: Row) => {
    store.queries.push(where);
    return store.consents.find((row) => row.user_id === where.user_id && row.consent_type === where.consent_type) ?? null;
  },
};

vi.mock('../src/config/database.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  withTenantContext: async (_ctx: unknown, callback: (db: unknown) => Promise<unknown>) => callback({ consentRecord }),
}));

const campaign = await import('../src/services/campaign.service.js');
const { CONSENT_TYPES } = await import('../src/services/consentPrivacy.service.js');
const { META_PIXEL_CONSENT_TYPE } = await import('../src/services/metaPixel.service.js');
const { NotificationChannel } = await import('@prisma/client');

const USER_ID = 7;
const CHANNELS = Object.values(NotificationChannel) as string[];
const granted = (consent_type: string): Row => ({
  id: 1, user_id: USER_ID, consent_type, status: 'GRANTED', expires_at: null, version: 2,
  granted_at: new Date('2026-11-01T00:00:00.000Z'), created_at: new Date('2026-11-01T00:00:00.000Z'),
});

beforeEach(() => {
  store.consents = [];
  store.queries = [];
});

describe('advertising-measurement consent never authorises marketing messages', () => {
  it('covers every channel the platform can send on', () => {
    expect([...CHANNELS].sort()).toEqual(['EMAIL', 'IN_APP', 'PUSH', 'SMS', 'WHATSAPP']);
  });

  it.each(CHANNELS)('%s: an account that allowed only advertising measurement has NO marketing consent', async (channel) => {
    store.consents = [granted(META_PIXEL_CONSENT_TYPE)];
    const consent = await campaign.marketingConsentState(USER_ID, channel);
    expect(consent).toBe('unset');
    // …and with no other signal, the marketing send is refused.
    expect(campaign.marketingSendAllowed({ channel, marketing: true, preference: null, consent })).toBe(false);
    // The record was never even asked for.
    expect(store.queries).toEqual([{ user_id: USER_ID, consent_type: { in: ['marketing', channel.toLowerCase()] } }]);
  });

  it.each(CHANNELS)('%s: control — the same gate does open for a real marketing consent', async (channel) => {
    store.consents = [granted('marketing')];
    const consent = await campaign.marketingConsentState(USER_ID, channel);
    expect(consent).toBe('granted');
    expect(campaign.marketingSendAllowed({ channel, marketing: true, preference: null, consent })).toBe(true);
  });

  it('withdrawing advertising measurement does not withdraw marketing, and granting it does not restore a withdrawn one', async () => {
    store.consents = [granted('marketing'), { ...granted(META_PIXEL_CONSENT_TYPE), status: 'REVOKED' }];
    expect(await campaign.marketingConsentState(USER_ID, 'EMAIL')).toBe('granted');
    store.consents = [{ ...granted('marketing'), status: 'REVOKED' }, granted(META_PIXEL_CONSENT_TYPE)];
    expect(await campaign.marketingConsentState(USER_ID, 'EMAIL')).toBe('revoked');
  });

  it('no channel name can be mistaken for the advertising-measurement type', () => {
    // The gate looks up `marketing` plus the lower-cased channel name.
    expect(CHANNELS.map((channel) => channel.toLowerCase())).not.toContain(META_PIXEL_CONSENT_TYPE);
    expect(META_PIXEL_CONSENT_TYPE).toBe('advertising_measurement');
    expect(META_PIXEL_CONSENT_TYPE).not.toBe('marketing');
  });

  it('the assistant\'s campaign tool reports "no marketing consent" for such an account', async () => {
    const { WMPC_AGENT_TOOLS } = await import('../src/services/aiAgentRuntime.service.js');
    const tool = WMPC_AGENT_TOOLS.find((item) => item.name === 'campaign.consent_status')!;
    expect(tool).toBeDefined();
    store.consents = [granted(META_PIXEL_CONSENT_TYPE)];
    const result = await tool.execute({ userId: USER_ID }, {} as never, { consentRecord } as never) as Row;
    expect(result).toMatchObject({ userId: USER_ID, granted: false, status: 'MISSING' });
    expect(store.queries).toEqual([{ user_id: USER_ID, consent_type: 'marketing' }]);
    // Control: it does report a real marketing consent.
    store.consents = [granted('marketing')];
    expect(await tool.execute({ userId: USER_ID }, {} as never, { consentRecord } as never)).toMatchObject({ granted: true, status: 'GRANTED' });
  });
});

describe('the two consents are different types everywhere', () => {
  const read = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');

  it('are both registered in the Consent Center, as separate entries', () => {
    expect(CONSENT_TYPES).toContain('marketing');
    expect(CONSENT_TYPES).toContain(META_PIXEL_CONSENT_TYPE);
    expect(new Set(CONSENT_TYPES).size).toBe(CONSENT_TYPES.length);
  });

  it('only authorized advertising modules read the advertising-measurement type', () => {
    const readers: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts') && /advertising_measurement|META_PIXEL_CONSENT_TYPE/.test(fs.readFileSync(full, 'utf8'))) {
          readers.push(path.relative(path.resolve('src'), full).replace(/\\/g, '/'));
        }
      }
    };
    walk(path.resolve('src'));
    // consentPrivacy.service.ts only lists it as a type a customer may record.
    expect(readers.sort()).toEqual(['services/advertisingMeasurement.shared.ts', 'services/consentPrivacy.service.ts', 'services/metaPixel.service.ts']);
  });

  it('the Meta Pixel service reads no other consent type', () => {
    const source = read('src/services/metaPixel.service.ts');
    const lookups = (source.match(/consent_type:\s*[^,}\n]+/g) ?? []).map((lookup) => lookup.trim());
    expect(lookups).toEqual(['consent_type: META_PIXEL_CONSENT_TYPE']);
  });

  it('the website records "Allow" under the advertising-measurement type only', () => {
    const sync = fs.readFileSync(path.resolve('..', 'frontend/src/lib/metaPixel/sync.ts'), 'utf8');
    expect(sync).toContain("export const META_PIXEL_CONSENT_TYPE = 'advertising_measurement';");
    const recorded = (sync.match(/consentType:\s*[^,}\n]+/g) ?? []).map((entry) => entry.trim());
    expect(recorded).toEqual(['consentType: META_PIXEL_CONSENT_TYPE']);
    expect(sync).not.toMatch(/['"]marketing['"]/);
  });
});
