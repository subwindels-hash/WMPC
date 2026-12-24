import { describe, expect, it } from 'vitest';
import { DEV_SUPER_ADMIN_PASSWORD, seedCredentials } from '../prisma/seed-credentials.js';

const local = 'postgresql://u:p@127.0.0.1:5432/wmpc';
const remote = 'postgresql://u:p@db.example.internal:5432/wmpc';

describe('seed credentials', () => {
  it('keeps the development password for local development only', () => {
    expect(seedCredentials({ NODE_ENV: 'development', DATABASE_URL: local }).superAdmin).toBe(DEV_SUPER_ADMIN_PASSWORD);
    for (const env of [
      { NODE_ENV: 'production', DATABASE_URL: local },
      { DATABASE_URL: local },
      { NODE_ENV: 'development', DATABASE_URL: remote },
      { NODE_ENV: 'development' },
    ]) {
      const credentials = seedCredentials(env);
      expect(credentials.superAdmin).toBeNull();
      expect(credentials.demo('Vendor@2024')).not.toBe('Vendor@2024');
      expect(credentials.demo('Vendor@2024')).not.toBe(credentials.demo('Vendor@2024'));
    }
  });

  it('accepts a strong supplied password and refuses weak or published ones', () => {
    const env = { NODE_ENV: 'production', DATABASE_URL: remote };
    expect(seedCredentials({ ...env, SEED_SUPER_ADMIN_PASSWORD: 'Long-Enough-9-Secret' }).superAdmin).toBe('Long-Enough-9-Secret');
    for (const value of ['short1!A', 'alllowercase-123', DEV_SUPER_ADMIN_PASSWORD]) {
      expect(() => seedCredentials({ ...env, SEED_SUPER_ADMIN_PASSWORD: value })).toThrow();
    }
  });
});
