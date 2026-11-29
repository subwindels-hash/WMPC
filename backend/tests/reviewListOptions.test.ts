/**
 * Public review list sorting and filtering. Unknown options are rejected, not
 * silently ignored, and the overall distribution is never filtered.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@prisma/client', () => ({ PrismaClient: class {}, Prisma: {}, ReviewStatus: { PUBLISHED: 'PUBLISHED' } }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/services/websiteContentIndex.service.js', () => ({ scheduleWebsiteContentSync: () => undefined }));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: async () => undefined }));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));

import { reviewListOptions } from '../src/services/review.service.js';

describe('reviewListOptions', () => {
  it('defaults to the relevant order: verified purchases first, then newest', () => {
    expect(reviewListOptions({})).toEqual({
      sort: 'relevant', rating: null, verifiedOnly: false, withPhotosOnly: false,
      orderBy: [{ is_verified_purchase: 'desc' }, { created_at: 'desc' }],
    });
  });

  it('maps each sort to its own ordering', () => {
    expect(reviewListOptions({ sort: 'helpful' }).orderBy[0]).toEqual({ helpful_count: 'desc' });
    expect(reviewListOptions({ sort: 'highest' }).orderBy[0]).toEqual({ rating: 'desc' });
    expect(reviewListOptions({ sort: 'lowest' }).orderBy[0]).toEqual({ rating: 'asc' });
    expect(reviewListOptions({ sort: 'recent' }).orderBy).toEqual([{ created_at: 'desc' }]);
  });

  it('filters by a single star rating, verified purchases, and photo reviews', () => {
    expect(reviewListOptions({ rating: '4', verified: 'true', withPhotos: 'true' })).toMatchObject({ rating: 4, verifiedOnly: true, withPhotosOnly: true });
    expect(reviewListOptions({ rating: 'all', verified: 'false', withPhotos: 'false' })).toMatchObject({ rating: null, verifiedOnly: false, withPhotosOnly: false });
  });

  it.each([
    [{ sort: 'drop_table' }],
    [{ rating: '6' }],
    [{ rating: '0' }],
    [{ rating: '2.5' }],
    [{ verified: 'yes' }],
  ])('rejects an unknown option %j with a 400', (query) => {
    let thrown: unknown = null;
    try { reviewListOptions(query); } catch (error) { thrown = error; }
    expect(thrown).toMatchObject({ statusCode: 400 });
  });
});
