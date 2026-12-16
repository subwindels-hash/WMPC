import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  access: null as any,
  findUnique: vi.fn(async () => mocks.access),
  updateMany: vi.fn(async () => ({ count: 1 })),
  updateDigitalProduct: vi.fn(async () => ({})),
  readPrivateFile: vi.fn(async () => Buffer.from('private payload')),
  storePrivateFile: vi.fn(async () => 'CLEAN'),
  deletePrivateFile: vi.fn(async () => undefined),
}));

vi.mock('@prisma/client', () => ({ PrismaClient: class {}, Prisma: {} }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/config/database.js', () => ({
  withTenantContext: async (_context: unknown, run: (tx: any) => unknown) => run({
    digitalAccess: { findUnique: mocks.findUnique, updateMany: mocks.updateMany },
    digitalProduct: { update: mocks.updateDigitalProduct },
  }),
  getServiceContext: () => ({}),
  withTenantId: (value: unknown) => value,
}));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));
vi.mock('../src/middleware/upload.middleware.js', () => ({
  readPrivateFile: mocks.readPrivateFile,
  storePrivateFile: mocks.storePrivateFile,
  deletePrivateFile: mocks.deletePrivateFile,
}));

import { readAuthorizedDigitalArtifact } from '../src/services/digitalProduct.service.js';

const privateFile = `wmpc-private-digital://123e4567-e89b-42d3-a456-426614174000/${'a'.repeat(64)}/15`;
function access(overrides: Record<string, unknown> = {}) {
  return {
    id: 91,
    downloads_used: 0,
    expires_at: null,
    revoked: false,
    digital_product: {
      id: 12,
      tenant_id: 7,
      file_url: privateFile,
      content_type: 'application/octet-stream',
      max_downloads: 2,
      managed_licensing: false,
      product: { id: 5 },
    },
    ...overrides,
  };
}

beforeEach(() => {
  mocks.access = access();
});

afterEach(() => {
  vi.clearAllMocks();
  mocks.access = access();
  mocks.findUnique.mockImplementation(async () => mocks.access);
  mocks.updateMany.mockImplementation(async () => ({ count: 1 }));
  mocks.readPrivateFile.mockImplementation(async () => Buffer.from('private payload'));
});

describe('private digital artifact delivery policy', () => {
  it('consumes the existing per-access allowance before reading bytes', async () => {
    const result = await readAuthorizedDigitalArtifact(44, 12);
    expect(result.bytes.toString()).toBe('private payload');
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 91, revoked: false, downloads_used: { lt: 2 } }),
      data: { downloads_used: { increment: 1 } },
    }));
    expect(mocks.updateDigitalProduct).toHaveBeenCalledWith({ where: { id: 12 }, data: { download_count: { increment: 1 } } });
    expect(mocks.readPrivateFile).toHaveBeenCalledWith(7, expect.any(String), 'a'.repeat(64), 15, 'digital');
  });

  it('denies a capped concurrent claim and never reads the object', async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    await expect(readAuthorizedDigitalArtifact(44, 12)).rejects.toMatchObject({ code: 'DOWNLOAD_LIMIT' });
    expect(mocks.readPrivateFile).not.toHaveBeenCalled();
  });

  it.each([
    ['no entitlement', null, 'NO_ACCESS'],
    ['revoked entitlement', access({ revoked: true }), 'ACCESS_REVOKED'],
    ['expired entitlement', access({ expires_at: new Date(Date.now() - 1000) }), 'ACCESS_EXPIRED'],
    ['managed-license product', access({ digital_product: { ...access().digital_product, managed_licensing: true } }), 'MANAGED_LICENSE'],
    ['legacy public URL', access({ digital_product: { ...access().digital_product, file_url: 'https://files.example.test/file.zip' } }), 'PRIVATE_FILE_UNAVAILABLE'],
  ])('rejects %s before storage read', async (_case, row, code) => {
    mocks.access = row;
    await expect(readAuthorizedDigitalArtifact(44, 12)).rejects.toMatchObject({ code });
    expect(mocks.readPrivateFile).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });
});
