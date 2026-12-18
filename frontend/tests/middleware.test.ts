import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

function permissionsPolicy(path: string): string | null {
  const request = new NextRequest(`https://localhost:3000${path}`);
  return middleware(request).headers.get('Permissions-Policy');
}

describe('camera permissions policy', () => {
  it('allows same-origin camera use on unified Search while keeping it disabled elsewhere', () => {
    expect(permissionsPolicy('/search?mode=image')).toBe(
      'camera=(self), microphone=(), geolocation=(self), payment=(self)',
    );
    expect(permissionsPolicy('/products')).toBe(
      'camera=(), microphone=(), geolocation=(self), payment=(self)',
    );
    expect(permissionsPolicy('/services/voice')).toBe(
      'camera=(), microphone=(), geolocation=(self), payment=(self)',
    );
  });
});
