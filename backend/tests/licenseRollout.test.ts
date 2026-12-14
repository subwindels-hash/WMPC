import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import {
  rotationEnabled,
  replacementEnabled,
  policyProducts,
  upgradesEnabled,
  packagesEnabled,
  productionIssues,
  salesAllowed,
  salesRules,
} from '../src/config/licenseRollout.js';

afterEach(() => vi.unstubAllEnvs());
it('defaults closed and scopes each payment channel to a single tenant and catalog product', () => {
  vi.stubEnv('LICENSE_SALES_ALLOWLIST', undefined);
  expect(salesAllowed(1, 85)).toBe(false);
  vi.stubEnv('LICENSE_SALES_ALLOWLIST', '1:85:WALLET,2:85:CHANGE');
  expect(salesAllowed(1, 85)).toBe(true);
  expect(salesAllowed(1, 85, 'WALLET')).toBe(true);
  expect(salesAllowed(1, 85, 'PAYSTACK')).toBe(false);
  expect(salesAllowed(1, 85, 'CHANGE')).toBe(false);
  expect(salesAllowed(1, 86)).toBe(false);
  expect(salesAllowed(2, 85)).toBe(false);
  expect(salesAllowed(2, 85, 'CHANGE')).toBe(true);
});
it.each(['*', '1:85:*', '0:85:CHANGE', '01:85:WALLET', '1:2147483648:WALLET', '1:85:wallet', '1:85:PAYSTACK,'])(
  'rejects entire malformed allowlist %s',
  (bad) => {
    const input = `1:85:WALLET,${bad}`;
    expect(salesRules(input)).toBeNull();
    vi.stubEnv('LICENSE_SALES_ALLOWLIST', input);
    expect(salesAllowed(1, 85, 'WALLET')).toBe(false);
  },
);
it('validates production inputs even when paused, without printing key material', () => {
  const config = {
    LICENSE_ENCRYPTION_KEY_V1: randomBytes(32).toString('hex'),
    LICENSE_LOOKUP_KEY: randomBytes(32).toString('hex'),
    LICENSE_MANIFEST_KEY_V1: generateKeyPairSync('ed25519')
      .privateKey.export({ format: 'der', type: 'pkcs8' })
      .toString('base64'),
    LICENSE_PUBLIC_ORIGIN: 'https://licenses.example.org',
    STORAGE_PROVIDER: 's3',
    S3_BUCKET: 'catalog',
    LICENSE_PRIVATE_BUCKET: 'private',
    MALWARE_SCAN_HOST: 'scanner',
    REDIS_URL: 'rediss://cache:6379',
  };
  expect(productionIssues(config)).toEqual([]);
  expect(
    productionIssues({
      ...config,
      LICENSE_EMAIL_ENABLED: 'true',
      LICENSE_PRIVATE_BUCKET: 'catalog',
      LICENSE_PUBLIC_ORIGIN: 'https://licenses.example.org/',
      LICENSE_LOOKUP_KEY: config.LICENSE_ENCRYPTION_KEY_V1.toUpperCase(),
      LICENSE_MANIFEST_KEY_V1: 'invalid',
    }),
  ).toEqual(['key_material', 'manifest', 'origin', 'private_storage', 'smtp']);
});
it('cannot enable sales on production with incomplete configuration', () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('LICENSE_SALES_ALLOWLIST', '1:85:WALLET');
  vi.stubEnv('LICENSE_MANIFEST_KEY_V1', '');
  expect(salesAllowed(1, 85, 'WALLET')).toBe(false);
});

it('scopes package prices independently and rejects an entire malformed list', () => {
  vi.stubEnv('LICENSE_PACKAGE_ALLOWLIST', '1:85,2:12');
  vi.stubEnv('LICENSE_SALES_ALLOWLIST', '');
  expect(packagesEnabled(1, 85)).toBe(true);
  expect(packagesEnabled(2, 85)).toBe(false);
  expect(salesAllowed(1, 85)).toBe(false);
  vi.stubEnv('LICENSE_PACKAGE_ALLOWLIST', '1:85,1:*');
  expect(packagesEnabled(1, 85)).toBe(false);
  expect(productionIssues(process.env)).toContain('package_rules');
});

it('requires an independent, well-formed upgrade gate and matching package scope', () => {
  vi.stubEnv('LICENSE_PACKAGE_ALLOWLIST', '1:85,2:85');
  vi.stubEnv('LICENSE_UPGRADE_ALLOWLIST', '');
  expect(upgradesEnabled(1, 85)).toBe(false);
  vi.stubEnv('LICENSE_UPGRADE_ALLOWLIST', '1:85,1:86');
  expect(upgradesEnabled(1, 85)).toBe(true);
  expect(upgradesEnabled(2, 85)).toBe(false);
  expect(upgradesEnabled(1, 86)).toBe(false);
  vi.stubEnv('LICENSE_UPGRADE_ALLOWLIST', '1:85,2:*');
  expect(upgradesEnabled(1, 85)).toBe(false);
  expect(productionIssues(process.env)).toContain('upgrade_rules');
});

it('does not tie key replacement to sales and rejects malformed tenant lists', () => {
  vi.stubEnv('LICENSE_SALES_ALLOWLIST', '');
  vi.stubEnv('LICENSE_ROTATION_TENANTS', '');
  expect(rotationEnabled(1)).toBe(false);
  vi.stubEnv('LICENSE_ROTATION_TENANTS', '1,3');
  expect(rotationEnabled(1)).toBe(true);
  expect(rotationEnabled(2)).toBe(false);
  vi.stubEnv('LICENSE_ROTATION_TENANTS', '1,*');
  expect(rotationEnabled(1)).toBe(false);
});
it('limits policy review to the enrolled development product and rejects malformed scope', () => {
  vi.stubEnv('LICENSE_POLICY_V1', '1:7,11:8');
  expect(policyProducts(1)).toEqual([7]);
  expect(policyProducts(2)).toEqual([]);
  vi.stubEnv('LICENSE_POLICY_V1', '1:7,11:*');
  expect(policyProducts(1)).toEqual([]);
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('LICENSE_POLICY_V1', '1:7');
  expect(policyProducts(1)).toEqual([]);
});

it('keeps linked recovery restricted to exact non-production tenant products', () => {
  vi.stubEnv('LICENSE_INSTALLATION_RECOVERY_V1', '2:9');
  expect(replacementEnabled(2, 9)).toBe(true);
  expect(replacementEnabled(1, 9)).toBe(false);
  expect(replacementEnabled(2, 1)).toBe(false);
  vi.stubEnv('LICENSE_INSTALLATION_RECOVERY_V1', '2:9,*');
  expect(replacementEnabled(2, 9)).toBe(false);
  vi.stubEnv('LICENSE_INSTALLATION_RECOVERY_V1', '2:9');
  vi.stubEnv('NODE_ENV', 'production');
  expect(replacementEnabled(2, 9)).toBe(false);
});
