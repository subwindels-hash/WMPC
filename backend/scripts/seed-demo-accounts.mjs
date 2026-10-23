#!/usr/bin/env node
/**
 * Seed demo accounts for local development and preview.
 * Creates one account per role with a known password so the dashboard
 * can be explored without manual registration. Idempotent — existing
 * emails are skipped.
 *
 * Usage: node --env-file=.env.local --import tsx scripts/seed-demo-accounts.mjs
 * Or:    npm run db:seed:demo
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import { withTenantContext } from '../src/config/database.js';
import { authIdentityContext } from '../src/services/auth.service.js';
import { hashPassword } from '../src/utils/hash.js';

const prisma = new PrismaClient(prismaClientOptions());

const DEMO_PASSWORD = 'Password123!';

const DEMO_ACCOUNTS = [
  {
    email: 'customer@windels.test',
    firstName: 'Demo',
    lastName: 'Customer',
    roleName: 'CUSTOMER',
    phone: '+2348000000001',
  },
  {
    email: 'testcustomer@windels.test',
    firstName: 'Test',
    lastName: 'Customer',
    roleName: 'CUSTOMER',
    phone: '+2348000000011',
  },
  {
    email: 'vendor@windels.test',
    firstName: 'Demo',
    lastName: 'Vendor',
    roleName: 'VENDOR',
    businessName: 'Demo Vendor Store',
    whatAreYouSelling: 'General goods, electronics and fashion',
    vendorType: 'GENERAL',
    phone: '+2348000000002',
  },
  {
    email: 'delivery@windels.test',
    firstName: 'Demo',
    lastName: 'Delivery',
    roleName: 'DELIVERY',
    phone: '+2348000000003',
  },
  {
    email: 'admin@windels.test',
    firstName: 'Demo',
    lastName: 'Admin',
    roleName: 'ADMIN',
    phone: '+2348000000004',
  },
  {
    email: 'superadmin@windels.test',
    firstName: 'Super',
    lastName: 'Admin',
    roleName: 'SUPER_ADMIN',
    phone: '+2348000000005',
  },
  {
    email: 'controladmin@windels.test',
    firstName: 'Control',
    lastName: 'Admin',
    roleName: 'CONTROL_ADMIN',
    phone: '+2348000000006',
  },
];

async function findTenantId() {
  const tenant = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.tenant.findFirst({ where: { status: 'ACTIVE' }, orderBy: { id: 'asc' }, select: { id: true } }),
  );
  if (!tenant) throw new Error('No active tenant found — run migrations first');
  return tenant.id;
}

async function main() {
  const tenantId = await findTenantId();
  console.log(`Using tenant #${tenantId} for demo accounts`);

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  for (const acct of DEMO_ACCOUNTS) {
    const exists = await withTenantContext(authIdentityContext(), async (dbtx) =>
      dbtx.user.findUnique({ where: { email: acct.email } }),
    );
    if (exists) {
      console.log(`- ${acct.email} already exists (role ${acct.roleName}) — skipping`);
      continue;
    }

    const role = await withTenantContext(authIdentityContext(), async (dbtx) =>
      dbtx.role.findUnique({ where: { name: acct.roleName } }),
    );
    if (!role) {
      console.warn(`! Role ${acct.roleName} not found for ${acct.email} — skipping`);
      continue;
    }

    await withTenantContext({ tenantId, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'seed-demo' }, async (dbtx) => {
      const user = await dbtx.user.create({
        data: {
          tenant_id: tenantId,
          email: acct.email,
          password_hash: passwordHash,
          first_name: acct.firstName,
          last_name: acct.lastName,
          phone: acct.phone,
          role_id: role.id,
          account_status: 'ACTIVE',
          email_verified: true,
        },
      });

      if (acct.roleName === 'VENDOR') {
        await dbtx.vendorProfile.create({
          data: {
            tenant_id: tenantId,
            user_id: user.id,
            vendor_type: acct.vendorType || 'GENERAL',
            business_name: acct.businessName || `${acct.firstName}'s Store`,
            what_are_you_selling: acct.whatAreYouSelling || 'General goods',
          },
        });
      }

      console.log(`+ Created ${acct.email} as ${acct.roleName} (id ${user.id})`);
    });
  }

  console.log('\nDemo accounts ready:');
  for (const acct of DEMO_ACCOUNTS) {
    console.log(`  ${acct.roleName.padEnd(13)} ${acct.email} / ${DEMO_PASSWORD}`);
  }
  console.log('\nTip: sign in at /login or /portal, then visit /dashboard to see everything.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
