import { expect, it } from 'vitest';
import { deliverySlots } from '../src/services/licenseDownload.service.js';

it('rejects duplicate staging before checking capacity and keeps independent grants bounded', () => {
  const reserve = deliverySlots();
  const release = reserve(1, 'a');
  for (let i = 0; i < 10; i++) {
    expect(() => reserve(1, 'a')).toThrow(expect.objectContaining({ statusCode: 409, code: 'GRANT_IN_PROGRESS' }));
  }
  reserve(2, 'a');
  reserve(1, 'b');
  reserve(1, 'c');
  expect(() => reserve(1, 'a')).toThrow(expect.objectContaining({ code: 'GRANT_IN_PROGRESS' }));
  expect(() => reserve(1, 'd')).toThrow(expect.objectContaining({ statusCode: 503, code: 'DELIVERY_BUSY' }));
  release();
  const next = reserve(1, 'a');
  release();
  expect(() => reserve(1, 'd')).toThrow(expect.objectContaining({ code: 'DELIVERY_BUSY' }));
  next();
  reserve(1, 'd')();
});
