import { expect, it } from 'vitest';
import { guideInput, buyerQuery } from '../src/services/productGuide.service.js';
const content = {
  kind: 'VIDEO',
  title: 'Installation',
  body: 'Transcript',
  captionsConfirmed: true,
  videoUrl: 'https://youtu.be/abcdefghijk',
};
const draft = { action: 'DRAFT', audience: 'BUYER', locale: 'en-ng', content };
it('requires captioned video, transcript and a direct provider URL', () => {
  expect(guideInput.parse(draft)).toMatchObject({ locale: 'en-NG' });
  for (const change of [
    { body: ' ' },
    { captionsConfirmed: false },
    { kind: 'API' },
    { videoUrl: 'https://vimeo.com/123?redirect=elsewhere' },
    { videoUrl: 'javascript:alert(1)' },
    { html: '<div>' },
  ]) {
    expect(guideInput.safeParse({ ...draft, content: { ...content, ...change } }).success).toBe(false);
  }
});
it('uses strict numeric ranges and rejects client-supplied identity and dates', () => {
  const range = { ...draft, fromVersion: '1.9.0', beforeVersion: '1.10.0' };
  expect(guideInput.safeParse(range).success).toBe(true);
  for (const change of [
    { beforeVersion: '1.9.0' },
    { locale: 'en///' },
    { fromVersion: '01.0.0' },
    { previousId: true },
    { sellerId: 2 },
  ])
    expect(guideInput.safeParse({ ...range, ...change }).success).toBe(false);
  for (const query of [{ at: '2001-01-01' }, { version: '9.9.9' }, { before: ['2'] }, { before: '1e3' }])
    expect(buyerQuery.safeParse(query).success).toBe(false);
});
