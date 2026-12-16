// ============================================================
// Nigerian-services certification harness — deterministic behaviour.
//
// The harness itself makes credentialed network calls, so it cannot be run
// green in CI. What CAN and MUST be proven offline is that it does not
// silently pass: an unconfigured provider has to be reported as a failure,
// live credentials have to be refused, and every capability the provider
// registry advertises has to map to a certification check.
//
// A certification harness that reports success when nothing is configured
// is worse than no harness, because it manufactures false evidence.
// ============================================================

import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { certifyNigeria, type NigeriaCertificationContext } from '../scripts/provider-certification-nigeria.js';
import { PROVIDER_OPERATIONS, providerOperationCapabilities } from '../src/services/nigeria-providers/index.js';

const root = path.resolve(__dirname, '../..');

interface Recorded { check: string; status: 'passed' | 'failed' | 'skipped'; detail: string }

function harness(): { ctx: NigeriaCertificationContext; recorded: Recorded[] } {
  const recorded: Recorded[] = [];
  const ctx: NigeriaCertificationContext = {
    async check(name, run) {
      try {
        const detail = await run();
        recorded.push({ check: name, status: 'passed', detail: String(detail ?? 'ok') });
      } catch (error) {
        recorded.push({ check: name, status: 'failed', detail: error instanceof Error ? error.message : String(error) });
      }
    },
    skip(name, detail) { recorded.push({ check: name, status: 'skipped', detail }); },
    full: false,
    allowMutations: false,
  };
  return { ctx, recorded };
}

const NG_CERT_VARS = [
  'NG_CERT_VTPASS_API_KEY', 'NG_CERT_VTPASS_PUBLIC_KEY', 'NG_CERT_VTPASS_SECRET_KEY', 'NG_CERT_VTPASS_ENVIRONMENT',
  'NG_CERT_VTPASS_PHONE', 'NG_CERT_TWILIO_ACCOUNT_SID', 'NG_CERT_TWILIO_AUTH_TOKEN', 'NG_CERT_TWILIO_VERIFY_SERVICE_SID',
  'NG_CERT_VONAGE_API_KEY', 'NG_CERT_VONAGE_API_SECRET', 'NG_CERT_AIRALO_CLIENT_ID', 'NG_CERT_AIRALO_CLIENT_SECRET',
  'NG_CERT_AIRALO_ENVIRONMENT', 'NG_CERT_AIRALO_ICCID', 'NG_CERT_TRUPHONE_CLIENT_ID', 'NG_CERT_TRUPHONE_CLIENT_SECRET',
  'NG_CERT_TRUPHONE_SUBSCRIPTION_ID', 'NG_CERT_RELOADLY_CLIENT_ID', 'NG_CERT_RELOADLY_CLIENT_SECRET',
  'NG_CERT_HEROSMS_API_KEY',
];

beforeEach(() => {
  for (const name of NG_CERT_VARS) delete process.env[name];
});

describe('Nigerian services certification harness', () => {
  it('reports every unconfigured provider as a failure rather than passing or skipping', async () => {
    const { ctx, recorded } = harness();
    await certifyNigeria(ctx);

    for (const provider of ['vtpass', 'twilio', 'vonage', 'airalo', 'truphone', 'reloadly', 'herosms']) {
      const row = recorded.find((entry) => entry.check === `nigeria.${provider}.configuration`);
      expect(row, `${provider} configuration check missing`).toBeDefined();
      expect(row!.status).toBe('failed');
      expect(row!.detail).toMatch(/required/i);
    }
    // No network call can succeed without credentials, so nothing except the
    // pure registry check may report success.
    const passed = recorded.filter((entry) => entry.status === 'passed').map((entry) => entry.check);
    expect(passed).toEqual(['nigeria.capability-registry-has-evidence-path']);
  });

  it('requires every advertised provider operation to have a certification evidence path', async () => {
    const { ctx, recorded } = harness();
    await certifyNigeria(ctx);
    const registry = recorded.find((entry) => entry.check === 'nigeria.capability-registry-has-evidence-path');
    expect(registry?.status).toBe('passed');

    // Guard the guard: if a new operation is added to a provider's capability
    // list without an evidence mapping, the harness must go red.
    const advertised = (['TWILIO', 'VONAGE', 'AIRALO', 'TRUPHONE', 'HEROSMS'] as const)
      .flatMap((provider) => providerOperationCapabilities(provider));
    expect(advertised.length).toBeGreaterThan(0);
    for (const operation of advertised) expect(PROVIDER_OPERATIONS).toContain(operation);
    expect(registry?.detail).toContain(`${advertised.length} advertised provider operation(s)`);
  });

  it('refuses live VTPass credentials even when fully configured', async () => {
    process.env.NG_CERT_VTPASS_API_KEY = 'cert-api-key';
    process.env.NG_CERT_VTPASS_PUBLIC_KEY = 'cert-public-key';
    process.env.NG_CERT_VTPASS_SECRET_KEY = 'cert-secret-key';
    process.env.NG_CERT_VTPASS_ENVIRONMENT = 'live';

    const { ctx, recorded } = harness();
    await certifyNigeria(ctx);

    const row = recorded.find((entry) => entry.check === 'nigeria.vtpass.configuration');
    expect(row?.status).toBe('failed');
    expect(row?.detail).toMatch(/refuses the live environment/i);
    // It must stop there: no live-host request may be attempted.
    expect(recorded.some((entry) => entry.check.startsWith('nigeria.vtpass.') && entry.status === 'passed')).toBe(false);
  });

  it('refuses the Airalo production environment', async () => {
    process.env.NG_CERT_AIRALO_CLIENT_ID = 'cert-client';
    process.env.NG_CERT_AIRALO_CLIENT_SECRET = 'cert-secret';
    process.env.NG_CERT_AIRALO_ENVIRONMENT = 'production';

    const { ctx, recorded } = harness();
    await certifyNigeria(ctx);

    const row = recorded.find((entry) => entry.check === 'nigeria.airalo.configuration');
    expect(row?.status).toBe('failed');
    expect(row?.detail).toMatch(/refuses the production environment/i);
  });

  it('rejects a malformed Twilio account SID before any request', async () => {
    process.env.NG_CERT_TWILIO_ACCOUNT_SID = 'not-a-sid';
    process.env.NG_CERT_TWILIO_AUTH_TOKEN = 'cert-token';

    const { ctx, recorded } = harness();
    await certifyNigeria(ctx);

    const row = recorded.find((entry) => entry.check === 'nigeria.twilio.configuration');
    expect(row?.status).toBe('failed');
    expect(row?.detail).toMatch(/recognizable account SID/i);
  });

  it('never executes money-spending or inventory-mutating operations in connectivity mode', async () => {
    const { ctx, recorded } = harness();
    await certifyNigeria(ctx);

    for (const mutating of [
      'nigeria.twilio.number-provision-release',
      'nigeria.vonage.number-provision-release',
      'nigeria.airalo.order-issue',
      'nigeria.reloadly.topup',
      'nigeria.herosms.number-provision-release',
    ]) {
      const row = recorded.find((entry) => entry.check === mutating);
      expect(row, `${mutating} must be recorded`).toBeDefined();
      expect(row!.status).toBe('skipped');
      expect(row!.detail).toMatch(/never executed by certification|is not configured|are required/i);
    }
  });
});

describe('Nigerian services certification wiring', () => {
  it('is selectable in the runner and present in the workflow matrix', () => {
    const runner = fs.readFileSync(path.join(root, 'backend/scripts/provider-certification.ts'), 'utf8');
    const workflow = fs.readFileSync(path.join(root, '.github/workflows/provider-certification.yml'), 'utf8');
    expect(runner).toContain("selected('nigeria')");
    expect(runner).toContain('certifyNigeria');
    expect(workflow).toContain('nigeria');
    // Credentials must arrive as secrets, never as repository variables.
    for (const secret of ['NG_CERT_VTPASS_API_KEY', 'NG_CERT_TWILIO_AUTH_TOKEN', 'NG_CERT_AIRALO_CLIENT_SECRET']) {
      expect(workflow).toContain(`secrets.${secret}`);
    }
  });

  it('keeps the Nigerian blocker evidence requirement wired to a runnable target', () => {
    const status = JSON.parse(fs.readFileSync(path.join(root, 'docs/ops/production-status.json'), 'utf8')) as {
      releaseBlockers: Array<{ id: string; legacyId?: string; requiredEvidence: string }>;
    };
    const blocker = status.releaseBlockers.find((entry) => entry.id === 'BL-07' || entry.legacyId === 'provider-certification');
    expect(blocker?.requiredEvidence).toMatch(/Nigerian services/i);
  });
});
