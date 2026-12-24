/**
 * Passwords for the accounts `db:seed` creates.
 *
 * The well-known development passwords are public (they are in this repository),
 * so they are used only when NODE_ENV is explicitly development/test AND the
 * database is on this machine. Anywhere else the Super Admin password must be
 * supplied, and demo accounts get a random one that nobody knows.
 */
import { randomBytes } from 'node:crypto';

export const DEV_SUPER_ADMIN_PASSWORD = 'SuperAdmin@2024';

type Env = Record<string, string | undefined>;

export function isLocalDevelopment(env: Env): boolean {
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test') return false;
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(env.DATABASE_URL ?? '').hostname);
  } catch {
    return false;
  }
}

function supplied(env: Env, name: string): string | null {
  const value = env[name];
  if (!value) return null;
  if (value.length < 12 || !/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/\d/.test(value) || !/[^A-Za-z0-9]/.test(value)) {
    throw new Error(`${name} needs at least 12 characters with upper and lower case, a number and a symbol`);
  }
  if (value === DEV_SUPER_ADMIN_PASSWORD) throw new Error(`${name} is a published development password`);
  return value;
}

/** `superAdmin` is null when no account may be created without a supplied password. */
export function seedCredentials(env: Env = process.env) {
  const local = isLocalDevelopment(env);
  return {
    local,
    superAdmin: supplied(env, 'SEED_SUPER_ADMIN_PASSWORD') ?? (local ? DEV_SUPER_ADMIN_PASSWORD : null),
    demo: (developmentDefault: string) =>
      supplied(env, 'SEED_DEMO_PASSWORD') ?? (local ? developmentDefault : randomBytes(24).toString('base64url')),
  };
}
