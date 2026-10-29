import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ updateUserProfile: vi.fn() }));
vi.mock('../src/services/user.service.js', () => ({ updateUserProfile: mocks.updateUserProfile }));

import { updateProfile } from '../src/controllers/user.controller.js';

/**
 * Vendor profile images feed the Live Vendor cards (logo avatar, derived
 * thumbnail) and storefronts. They used z.string().url(), so a vendor could
 * not point them at an upload — only at a third-party hotlink.
 */
function makeResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
}

async function submit(body: Record<string, unknown>) {
  const res = makeResponse();
  let forwarded: unknown;
  await updateProfile({ user: { userId: 2 }, body } as never, res as never, (error?: unknown) => { forwarded = error; });
  return { res, forwarded };
}

beforeEach(() => {
  mocks.updateUserProfile.mockReset().mockResolvedValue({ id: 2 });
});

describe('vendor profile images', () => {
  it('accepts uploaded logo/cover/avatar paths, normalised', async () => {
    const { forwarded } = await submit({ logoUrl: 'uploads/logo.png', coverImageUrl: '/uploads/cover.jpg', avatarUrl: 'https://cdn.example.com/me.jpg' });
    expect(forwarded).toBeUndefined();
    expect(mocks.updateUserProfile).toHaveBeenCalledWith(2, {
      logoUrl: '/uploads/logo.png',
      coverImageUrl: '/uploads/cover.jpg',
      avatarUrl: 'https://cdn.example.com/me.jpg',
    });
  });

  it('removes an image with null or an empty string and ignores omitted fields', async () => {
    await submit({ logoUrl: null, coverImageUrl: '' });
    expect(mocks.updateUserProfile).toHaveBeenCalledWith(2, { logoUrl: null, coverImageUrl: null });
  });

  it('rejects unsafe image references', async () => {
    const { forwarded } = await submit({ logoUrl: 'javascript:alert(1)' });
    expect(forwarded).toMatchObject({ name: 'ZodError' });
    expect(mocks.updateUserProfile).not.toHaveBeenCalled();
  });
});
