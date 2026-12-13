import { afterEach, expect, it, vi } from 'vitest';
import { webhookGrant, command } from '../src/services/licenseWebhook.service.js';

const grant = {
  tenant: 1,
  seller: 2,
  product: 3,
  url: 'https://events.example.org/licensing',
  address: '93.184.216.34',
  topics: ['ISSUE'],
};
afterEach(() => vi.unstubAllEnvs());
function configure(rows: unknown[]) {
  vi.stubEnv('LICENSE_WEBHOOK_GRANTS', JSON.stringify(rows));
  vi.stubEnv('LICENSE_WEBHOOK_ROOT_V1', 'a'.repeat(64));
  return webhookGrant(1, 2, 3);
}
it('permits only explicit, unambiguous non-production scope', () => {
  expect(configure([grant])).toEqual(grant);
  expect(webhookGrant(2, 2, 3)).toBeUndefined();
  expect(webhookGrant(1, 4, 3)).toBeUndefined();
  expect(webhookGrant(1, 2, 5)).toBeUndefined();
  expect(configure([grant, grant])).toBeUndefined();
  expect(configure([{ ...grant, topics: ['*'] }])).toBeUndefined();
  vi.stubEnv('NODE_ENV', 'production');
  expect(configure([grant])).toBeUndefined();
});
it.each([
  '127.0.0.1',
  '10.2.3.4',
  '169.254.169.254',
  '0.0.0.0',
  '100.64.0.1',
  '224.0.0.1',
  '::1',
  '::ffff:127.0.0.1',
  '192.0.2.1',
])('rejects non-public pin %s', (address) => {
  expect(configure([{ ...grant, address }])).toBeUndefined();
});
it.each([
  'http://receiver.example.org/',
  'https://localhost/',
  'https://a.example.org:444/',
  'https://a.example.org/?query=1',
  'https://user@a.example.org/',
  'https://a.example.org/#fragment',
])('rejects destination %s', (url) => {
  expect(configure([{ ...grant, url }])).toBeUndefined();
});
it('never accepts a destination override from the seller', () => {
  const input = { action: 'SUBSCRIBE', topics: ['ACTIVATE'], receiver: 'b'.repeat(64) };
  expect(command.safeParse(input).success).toBe(true);
  expect(command.safeParse({ ...input, url: grant.url }).success).toBe(false);
  expect(command.safeParse({ ...input, topics: ['REVOKE', 'REVOKE'] }).success).toBe(false);
});
