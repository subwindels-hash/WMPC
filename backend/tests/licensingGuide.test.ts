import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { checkBody, releaseBody } from '../src/routes/licensing.routes.js';
import { verification, pairing, redemption } from '../src/services/licenseActivation.service.js';
import { grantInput, consumeInput } from '../src/services/licenseDownload.service.js';
import { updateCheck } from '../src/services/productVersion.service.js';

// Only substitute synthetic, format-valid values in memory. Never submit examples.
const fixtureValues: Record<string, string> = {
  '<owner-entered license key>': 'WIND' + '-AAAA'.repeat(8),
  '<43-character public key>': 'A'.repeat(43),
  '<pairing challenge>': '0'.repeat(64),
  '<single-use grant>': '0'.repeat(64),
};
const guide = JSON.parse(
  readFileSync(
    new URL('../../frontend/src/app/developer/licensing/v1/reference.json', import.meta.url),
    'utf8',
  ),
  (_, v) => (typeof v === 'string' && Object.hasOwn(fixtureValues, v) ? fixtureValues[v] : v),
);
const validators = {
  verify: verification,
  pair: pairing,
  activate: redemption,
  check: checkBody,
  release: releaseBody,
  update: updateCheck,
  grant: grantInput,
  consume: consumeInput,
};

it('checks every documented POST body against its server validator', () => {
  const examples = guide.operations.filter((op: { method: string }) => op.method === 'POST');
  expect(examples).toHaveLength(Object.keys(validators).length);
  for (const [id, schema] of Object.entries(validators)) {
    const example = examples.find((op: { id: string }) => op.id === id);
    expect(schema.parse(example.body)).toEqual(example.body);
  }
});
