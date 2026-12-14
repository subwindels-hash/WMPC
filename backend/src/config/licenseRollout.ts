import { createPrivateKey } from 'node:crypto';

// No wildcard or implicit channel: an invalid entry closes the entire gate.
const entry = /^([1-9]\d{0,9}):([1-9]\d{0,9}):(WALLET|PAYSTACK|FLUTTERWAVE|STRIPE|PAYPAL|CHANGE)$/;
export function salesRules(value = '') {
  if (!value) return [];
  const rules = [];
  for (const part of value.split(',')) {
    const match = entry.exec(part);
    if (!match || +match[1] > 2147483647 || +match[2] > 2147483647) return null;
    rules.push({ tenant: +match[1], product: +match[2], channel: match[3] });
  }
  return rules;
}

// Only report field groups. Never echo submitted configuration or parser errors.
export function productionIssues(e: NodeJS.ProcessEnv) {
  const issues: string[] = [];
  const a = e.LICENSE_ENCRYPTION_KEY_V1 ?? '',
    b = e.LICENSE_LOOKUP_KEY ?? '';
  if (![a, b].every((k) => /^[a-f\d]{64}$/i.test(k)) || a.toLowerCase() === b.toLowerCase())
    issues.push('key_material');
  try {
    const key = createPrivateKey({
      key: Buffer.from(e.LICENSE_MANIFEST_KEY_V1 ?? '', 'base64'),
      format: 'der',
      type: 'pkcs8',
    });
    if (key.asymmetricKeyType !== 'ed25519') issues.push('manifest');
  } catch {
    issues.push('manifest');
  }
  const origin = e.LICENSE_PUBLIC_ORIGIN ?? '';
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(origin) || !URL.canParse(origin)) issues.push('origin');
  if (
    e.STORAGE_PROVIDER !== 's3' ||
    !e.S3_BUCKET?.trim() ||
    !e.LICENSE_PRIVATE_BUCKET?.trim() ||
    e.S3_BUCKET === e.LICENSE_PRIVATE_BUCKET
  )
    issues.push('private_storage');
  if (!e.MALWARE_SCAN_HOST?.trim()) issues.push('scanner');
  if (!/^rediss?:\/\//.test(e.REDIS_URL ?? '') || !URL.canParse(e.REDIS_URL ?? '')) issues.push('redis');
  if (e.LICENSE_EMAIL_ENABLED === 'true' && ![e.SMTP_HOST, e.SMTP_USER, e.SMTP_PASS].every((v) => v?.trim()))
    issues.push('smtp');
  if (!salesRules(e.LICENSE_SALES_ALLOWLIST)) issues.push('sales_rules');
  if (!packageRules(e.LICENSE_PACKAGE_ALLOWLIST)) issues.push('package_rules');
  if (!packageRules(e.LICENSE_UPGRADE_ALLOWLIST)) issues.push('upgrade_rules');
  return issues;
}

// Process environment is immutable for production rollouts: replace every
// replica on changes. Parse the signing key once, not on every catalog read.
let configured: boolean | undefined;
export function salesAllowed(tenant: number, product: number, channel?: string) {
  const matched = salesRules(process.env.LICENSE_SALES_ALLOWLIST)?.some(
    (r) => r.tenant === tenant && r.product === product && (channel ? r.channel === channel : r.channel !== 'CHANGE'),
  );
  if (!matched) return false;
  if (process.env.NODE_ENV !== 'production') return true;
  return (configured ??= productionIssues(process.env).length === 0);
}

// Fixed package prices are opt-in independently of sales and amendments.
export function packageRules(value = '') {
  if (!value) return [];
  const list = value.split(',');
  return list.every(
    (pair) => /^[1-9]\d{0,9}:[1-9]\d{0,9}$/.test(pair) && pair.split(':').every((id) => Number(id) <= 2147483647),
  )
    ? list
    : null;
}
export function packagesEnabled(tenant: number, product: number) {
  return packageRules(process.env.LICENSE_PACKAGE_ALLOWLIST)?.includes(`${tenant}:${product}`) ?? false;
}

export function upgradesEnabled(tenant: number, product: number) {
  return (
    packagesEnabled(tenant, product) &&
    !!packageRules(process.env.LICENSE_UPGRADE_ALLOWLIST)?.includes(`${tenant}:${product}`)
  );
}

// Recovery must remain available when sales are paused. No wildcard scope.
export function rotationEnabled(tenant: number) {
  const tenants = process.env.LICENSE_ROTATION_TENANTS?.split(',') ?? [];
  return (
    tenants.every((id) => /^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647) && tenants.includes(String(tenant))
  );
}

// Structured policy drafting and publication are restricted to local pilots.
export function policyProducts(tenant: number) {
  if (!['test', 'development'].includes(process.env.NODE_ENV ?? '')) return [];
  return (packageRules(process.env.LICENSE_POLICY_V1) ?? [])
    .filter(pair => pair.startsWith(`${tenant}:`)).map(pair => Number(pair.split(':')[1]));
}

// Linked installation replacement is independent of sales, rotation and transfer.
export function replacementEnabled(tenant: number, product: number) {
  return ['test', 'development'].includes(process.env.NODE_ENV ?? '') &&
    !!packageRules(process.env.LICENSE_INSTALLATION_RECOVERY_V1)?.includes(`${tenant}:${product}`);
}
