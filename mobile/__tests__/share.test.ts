import { shareUrl } from '../src/utils/share';

// §34 — the shared link must come from configuration, never a hard-coded
// app-store or marketplace URL.

describe('shareUrl', () => {
  it('builds an absolute URL from the configured base', () => {
    expect(shareUrl('/products/42', 'https://wmpc.example')).toBe('https://wmpc.example/products/42');
  });

  it('tolerates a trailing slash on the base and a missing leading slash on the path', () => {
    expect(shareUrl('products/42', 'https://wmpc.example/')).toBe('https://wmpc.example/products/42');
  });

  it('passes an already-absolute URL through untouched', () => {
    expect(shareUrl('https://partner.example/deal', 'https://wmpc.example')).toBe(
      'https://partner.example/deal'
    );
  });

  it('defaults to the site root', () => {
    expect(shareUrl(undefined, 'https://wmpc.example')).toBe('https://wmpc.example/');
  });

  it('honours a tenant on its own domain rather than a fixed WMPC host', () => {
    expect(shareUrl('/about', 'https://shop.tenant.ng')).toBe('https://shop.tenant.ng/about');
  });
});
