import { it, expect } from 'vitest';
import { compatibilityInput } from '../src/utils/licenseCompatibility.js';
const php = { kind: 'PHP', min: '8.2', before: '8.10', status: 'TESTED' };
it('allows adjacent half-open numeric ranges and all supported requirement types', () => {
  const matrix = {
    rules: [
      php,
      { ...php, min: '8.10.0', before: '9', status: 'UNSUPPORTED' },
      { kind: 'WORDPRESS', min: '6.2', status: 'TESTED' },
      { kind: 'OS', name: 'Ubuntu', min: '22.4', status: 'TESTED' },
      { kind: 'BROWSER', name: 'Firefox', min: '124', status: 'TESTED' },
      { kind: 'DEPENDENCY', name: 'ext-curl', optional: true, status: 'TESTED' },
    ],
    cores: 2,
    memoryMiB: 1024,
    storageMiB: 2048,
    testedOn: '2024-02-29',
  };
  expect(compatibilityInput.parse(matrix)).toEqual(matrix);
});
it.each([
  { rules: [] },
  { rules: [php, php] },
  { rules: [{ ...php, before: '8.2.0' }] },
  { rules: [{ ...php, before: '0' }] },
  { rules: [{ ...php, min: '8.x' }] },
  { rules: [{ ...php, kind: 'OS' }] },
  { rules: [{ ...php, optional: true }] },
  { rules: [php], memoryMiB: 0 },
  { rules: [php], testedOn: '2099-01-01' },
  { rules: [php], script: 'no' },
  {
    rules: [
      { ...php, kind: 'DEPENDENCY', name: 'Curl' },
      { ...php, kind: 'DEPENDENCY', name: 'curl', status: 'UNSUPPORTED' },
    ],
  },
])('rejects conflicting or invalid requirements %#', (matrix) =>
  expect(compatibilityInput.safeParse(matrix).success).toBe(false),
);
