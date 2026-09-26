#!/usr/bin/env node
// Minimal, idempotent staging bootstrap. It intentionally creates no shared
// passwords or demo users; operators create identities through the real signup
// path. The stable tenant makes smoke tests and provider certification repeatable.
import pg from 'pg';

if (process.env.DEPLOYMENT_ENVIRONMENT !== 'staging') {
  throw new Error('seed-staging.mjs refuses to run unless DEPLOYMENT_ENVIRONMENT=staging');
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: new URL(process.env.DATABASE_URL).searchParams.get('sslmode') === 'require'
    ? { rejectUnauthorized: false }
    : undefined,
});

try {
  await client.connect();
  const { rows } = await client.query(`
    INSERT INTO tenants (name, slug, plan, status, settings, created_at, updated_at)
    VALUES (
      'WMPC Staging Certification',
      'staging-certification',
      'ENTERPRISE',
      'ACTIVE',
      '{"environment":"staging","purpose":"first-sale-certification"}'::jsonb,
      NOW(),
      NOW()
    )
    ON CONFLICT (slug) DO UPDATE SET
      status = 'ACTIVE',
      plan = 'ENTERPRISE',
      settings = EXCLUDED.settings,
      updated_at = NOW()
    RETURNING id, slug, status
  `);
  console.log(`Staging tenant ready: ${rows[0].slug} (id=${rows[0].id}, status=${rows[0].status})`);
} finally {
  await client.end();
}
