import { describe, expect, it, vi } from 'vitest';
import {
  fetchImageBufferSafely,
  isPublicImageAddress,
  resolvePublicImageHost,
} from '../src/utils/safeImageFetch.js';

const PUBLIC_IPV4 = [{ address: '8.8.8.8', family: 4 }];

describe('safe product-image fetching', () => {
  it.each([
    '127.0.0.1',
    '10.0.0.5',
    '172.16.0.9',
    '192.168.1.4',
    '169.254.169.254',
    '100.64.0.1',
    '::1',
    '::ffff:127.0.0.1',
    'fe80::1',
    'fc00::1',
  ])('classifies non-public address %s as unsafe', (address) => {
    expect(isPublicImageAddress(address)).toBe(false);
  });

  it('accepts a public address but rejects a DNS answer set containing any private destination', async () => {
    await expect(resolvePublicImageHost('cdn.example.test', async () => PUBLIC_IPV4)).resolves.toEqual(PUBLIC_IPV4);
    await expect(resolvePublicImageHost('cdn.example.test', async () => [
      ...PUBLIC_IPV4,
      { address: '10.1.2.3', family: 4 },
    ])).rejects.toThrow(/public/i);
    await expect(resolvePublicImageHost('localhost', async () => PUBLIC_IPV4)).rejects.toThrow(/public/i);
  });

  it('downloads a bounded response using the validated DNS address', async () => {
    const requester = vi.fn(async () => ({ status: 200, body: Buffer.from('image bytes') }));
    const result = await fetchImageBufferSafely('https://cdn.example.test/product.webp', {
      maxBytes: 1024,
      resolveHost: async () => PUBLIC_IPV4,
      requester,
    });

    expect(result).toEqual(Buffer.from('image bytes'));
    expect(requester).toHaveBeenCalledOnce();
    expect(requester.mock.calls[0][0].toString()).toBe('https://cdn.example.test/product.webp');
    expect(requester.mock.calls[0][1]).toEqual(PUBLIC_IPV4[0]);
  });

  it('does not follow a redirect into loopback or internal services', async () => {
    const requester = vi.fn(async () => ({
      status: 302,
      location: 'http://127.0.0.1/api/v1/private',
      body: Buffer.alloc(0),
    }));

    await expect(fetchImageBufferSafely('https://cdn.example.test/image.webp', {
      maxBytes: 1024,
      resolveHost: async () => PUBLIC_IPV4,
      requester,
    })).rejects.toThrow(/public/i);
    expect(requester).toHaveBeenCalledOnce();
  });

  it('rejects oversized response bodies even when Content-Length is absent', async () => {
    const requester = vi.fn(async () => ({ status: 200, body: Buffer.from('this is too large') }));
    await expect(fetchImageBufferSafely('https://cdn.example.test/image.webp', {
      maxBytes: 4,
      resolveHost: async () => PUBLIC_IPV4,
      requester,
    })).rejects.toThrow(/size limit/i);
  });

  it('permits an explicitly test-only loopback fixture while still pinning its address', async () => {
    const resolver = vi.fn(async () => [{ address: '127.0.0.1', family: 4 }]);
    const requester = vi.fn(async () => ({ status: 200, body: Buffer.from('test image') }));
    const result = await fetchImageBufferSafely('http://127.0.0.1:43001/test.png', {
      maxBytes: 1024,
      allowPrivateInitialUrl: true,
      resolveHost: resolver,
      requester,
    });

    expect(result).toEqual(Buffer.from('test image'));
    expect(requester.mock.calls[0][1]).toEqual({ address: '127.0.0.1', family: 4 });
  });

  it('allows only the caller-designated configured first-party origin for a relative media path', async () => {
    const resolver = vi.fn(async () => [{ address: '127.0.0.1', family: 4 }]);
    const requester = vi.fn(async () => ({ status: 200, body: Buffer.from('platform image') }));
    const result = await fetchImageBufferSafely('http://localhost:5000/uploads/a.webp', {
      maxBytes: 1024,
      maxRedirects: 0,
      trustedInitialOrigin: 'http://localhost:5000',
      resolveHost: resolver,
      requester,
    });

    expect(result).toEqual(Buffer.from('platform image'));
    expect(resolver).toHaveBeenCalledWith('localhost');
    expect(requester.mock.calls[0][1]).toEqual({ address: '127.0.0.1', family: 4 });
  });
});
