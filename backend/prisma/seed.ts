import { PrismaClient } from '@prisma/client';
import { seedMarketplaceCategories } from './marketplace-categories.js';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import { DEV_SUPER_ADMIN_PASSWORD, seedCredentials } from './seed-credentials.js';

// Prisma 6 with engineType="client" makes a driver adapter MANDATORY — the
// WASM query compiler builds SQL but cannot open a socket on its own. This
// file was the only `new PrismaClient()` in the repo that skipped
// `prismaClientOptions()`, so `npm run db:seed` (a documented Quick Start
// step in README.md) failed immediately with
// "Missing configured driver adapter" on a fresh database.
const prisma = new PrismaClient(prismaClientOptions());

async function main() {
  const referenceOnly = process.argv.includes('--reference-only');
  if (referenceOnly) {
    const url = new URL(process.env.DATABASE_URL || '');
    if (process.env.NODE_ENV !== 'development' || url.hostname !== '127.0.0.1' || url.port !== '55433' || url.pathname !== '/wmpc_local') {
      throw new Error('Reference-only local bootstrap requires the isolated development database');
    }
  }
  // Checked before the first write, so a refused run changes nothing.
  const credentials = seedCredentials();
  if (!referenceOnly && !credentials.superAdmin) {
    const existing = await prisma.user.findUnique({ where: { email: 'superadmin@windels.com' }, select: { id: true } });
    if (!existing) {
      throw new Error('Set SEED_SUPER_ADMIN_PASSWORD. The development password is only used when NODE_ENV=development and the database is local.');
    }
  }
  console.log('🌱 Seeding database...');

  // ---- Create the default Tenant ----
  // 685 tables carry a `tenant_isolation` RLS policy whose WITH CHECK is
  //   tenant_id::text = NULLIF(current_setting('app.tenant_id', true), '')
  //   OR app_is_super_admin()
  // The seed created NO tenant and left every `users.tenant_id` NULL, so
  // `withTenantId()` stamped NULL on inserts and the check evaluated to
  // NULL — which is not TRUE, so PostgreSQL rejected the row. A freshly
  // seeded database therefore failed authenticated writes across the whole
  // schema, e.g. a vendor creating an event got
  //   "new row violates row-level security policy for table \"events\"".
  // The test harness (tests/dbGate.ts) already assumes tenantId 1 exists;
  // the seed simply never produced it.
  const defaultTenant = await prisma.tenant.upsert({
    where: { slug: 'wmpc' },
    update: {},
    create: {
      name: 'WINDELS MarketPlace Community',
      slug: 'wmpc',
      plan: 'ENTERPRISE',
      status: 'ACTIVE',
    },
  });

  // ---- Create Roles ----
  const superAdminRole = await prisma.role.upsert({
    where: { name: 'SUPER_ADMIN' },
    update: {},
    create: {
      name: 'SUPER_ADMIN',
      description: 'Full platform control, gift cards, global settings, location management override',
    },
  });

  const adminRole = await prisma.role.upsert({
    where: { name: 'ADMIN' },
    update: {},
    create: {
      name: 'ADMIN',
      description: 'Vendor verification, fraud monitoring, location data management',
    },
  });

  // CONTROL_ADMIN exists in the RoleName enum (migration
  // 20260816150000_add_control_admin_role) and Super Admin can create such
  // accounts, but the seed never created the role row or granted it any
  // permission — on a seed-bootstrapped database `createAdminAccount` then
  // failed with "Role CONTROL_ADMIN does not exist", and on migrated
  // databases the account could sign in to a dashboard with zero usable
  // permissions. Seed it as the read-only operational role its portal copy
  // describes ("Permission-limited administrative access").
  const controlAdminRole = await prisma.role.upsert({
    where: { name: 'CONTROL_ADMIN' },
    update: {},
    create: {
      name: 'CONTROL_ADMIN',
      description: 'Permission-limited administrative access',
    },
  });

  const vendorRole = await prisma.role.upsert({
    where: { name: 'VENDOR' },
    update: {},
    create: {
      name: 'VENDOR',
      description: 'General/Food/Digital/Service sub-types; location control for own products',
    },
  });

  const customerRole = await prisma.role.upsert({
    where: { name: 'CUSTOMER' },
    update: {},
    create: {
      name: 'CUSTOMER',
      description: 'Purchase, wallet, subscriptions, reviews, location-based browsing',
    },
  });

  const deliveryRole = await prisma.role.upsert({
    where: { name: 'DELIVERY' },
    update: {},
    create: {
      name: 'DELIVERY',
      description: 'Logistics, delivery staff, earnings tracking',
    },
  });

  // ---- Create Permissions ----
  // SUPER_ADMIN gets all permissions (handled in middleware bypass)
  // Other roles get specific permissions

  const adminPermissions = [
    // User management
    { resource: 'users', action: 'read' },
    { resource: 'users', action: 'update' },
    { resource: 'users', action: 'manage' },
    // Vendor management
    { resource: 'vendors', action: 'read' },
    { resource: 'vendors', action: 'update' },
    { resource: 'vendors', action: 'verify' },
    // Orders
    { resource: 'orders', action: 'read' },
    { resource: 'orders', action: 'update' },
    // Analytics
    { resource: 'analytics', action: 'read' },
    // Fraud monitoring
    { resource: 'fraud', action: 'read' },
    { resource: 'fraud', action: 'manage' },
    // Admin dashboard
    { resource: 'admin', action: 'read' },
    { resource: 'admin', action: 'manage' },
    // Products
    { resource: 'products', action: 'read' },
    { resource: 'products', action: 'update' },
    { resource: 'products', action: 'delete' },
    // Location
    { resource: 'locations', action: 'read' },
    { resource: 'locations', action: 'manage' },
    // Platform feature control console. FEATURE_CONTROL_SYSTEM.md documents an
    // ADMIN console at /dashboard/admin/platform-features, but no role held
    // ANY platform_features permission, so the whole surface 403'd for
    // everyone except SUPER_ADMIN and the console rendered empty.
    //
    // Read + the reversible lifecycle actions are granted here. `override`
    // (restore, scheduler run, registry sync) is deliberately NOT granted:
    // `productionOverrideRequired` also demands it for any production change,
    // so withholding it keeps production mutations SUPER_ADMIN-only, which is
    // the posture that section documents.
    { resource: 'platform_features', action: 'view' },
    { resource: 'platform_features', action: 'audit' },
    { resource: 'platform_features', action: 'enable' },
    { resource: 'platform_features', action: 'disable' },
    { resource: 'platform_features', action: 'schedule' },
    // Admin moderation of reviews (review.routes admin endpoints use
    // admin:manage, but replying/moderating status also needs reviews:update).
    { resource: 'reviews', action: 'update' },
    // Admin oversight of events (admin/all uses admin:manage; read for parity
    // with the vendor-facing listing).
    { resource: 'events', action: 'read' },
    // Licensing console (licensing.routes.ts /admin/*): inventory, audit,
    // payment reconciliation + refunds, activation resets, usage/compliance
    // and brand/feedback reviews. Also the dynamic /admin/licenses/:id/actions
    // dispatch (suspend/reinstate/revoke, dispute + recovery review) — every
    // one of these was required by a route but seeded to NO role, so the whole
    // admin licensing surface 403'd for everyone except SUPER_ADMIN.
    { resource: 'licensing', action: 'read' },
    { resource: 'licensing', action: 'report' },
    { resource: 'licensing', action: 'audit' },
    { resource: 'licensing', action: 'reconcile' },
    { resource: 'licensing', action: 'allocate_refund' },
    { resource: 'licensing', action: 'reset' },
    { resource: 'licensing', action: 'extend_support' },
    { resource: 'licensing', action: 'review_activity' },
    { resource: 'licensing', action: 'review_compliance' },
    { resource: 'licensing', action: 'review_brand' },
    { resource: 'licensing', action: 'review_feedback' },
    { resource: 'licensing', action: 'review_recovery' },
    { resource: 'licensing', action: 'manage_disputes' },
    { resource: 'licensing', action: 'suspend' },
    { resource: 'licensing', action: 'reinstate' },
    { resource: 'licensing', action: 'revoke' },
  ];

  const vendorPermissions = [
    // Own products
    { resource: 'products', action: 'create' },
    { resource: 'products', action: 'read' },
    { resource: 'products', action: 'update' },
    { resource: 'products', action: 'delete' },
    // Own orders
    { resource: 'orders', action: 'read' },
    { resource: 'orders', action: 'update' },
    // Own store settings
    { resource: 'store', action: 'read' },
    { resource: 'store', action: 'update' },
    // Own analytics
    { resource: 'analytics', action: 'read' },
    // Location for own products
    { resource: 'locations', action: 'read' },
    { resource: 'locations', action: 'update' },
    // Vendor dashboard
    { resource: 'vendor', action: 'read' },
    { resource: 'vendor', action: 'manage' },
    // Own events + ticketing (event.routes). These are vendor-scoped: the
    // controller stamps vendorId from the caller and the service enforces
    // ownership. They were required by the routes but granted to no role at
    // all, so a VENDOR got a hard 403 on create/update/publish/tickets/
    // check-in and on their own event list — only SUPER_ADMIN could pass.
    { resource: 'events', action: 'create' },
    { resource: 'events', action: 'read' },
    { resource: 'events', action: 'update' },
    // Reply to reviews left on the vendor's own products (ownership checked
    // in reviewService.replyToReview). Same missing-grant 403.
    { resource: 'reviews', action: 'update' },
    // Own affiliate program (getOrCreateProgram is keyed on the caller).
    { resource: 'affiliate', action: 'manage' },
    // Software licensing workspace (licensing.routes.ts /vendor/*): license
    // inventory + reports, support tickets, support-term extensions, version
    // releases, branding/webhook/agreement publishing, plan management, and
    // the dynamic /vendor/licenses/:id/actions moderation dispatch. Required
    // by the routes but previously granted to no role — a VENDOR could not
    // even list their own licenses.
    { resource: 'licensing', action: 'read' },
    { resource: 'licensing', action: 'report' },
    { resource: 'licensing', action: 'support' },
    { resource: 'licensing', action: 'extend_support' },
    { resource: 'licensing', action: 'release' },
    { resource: 'licensing', action: 'publish' },
    { resource: 'licensing', action: 'manage' },
    { resource: 'licensing', action: 'suspend' },
    { resource: 'licensing', action: 'reinstate' },
    { resource: 'licensing', action: 'revoke' },
  ];

  const customerPermissions = [
    // Browse
    { resource: 'products', action: 'read' },
    // Purchase
    { resource: 'orders', action: 'create' },
    { resource: 'orders', action: 'read' },
    // Reviews
    { resource: 'reviews', action: 'create' },
    { resource: 'reviews', action: 'read' },
    // Wallet
    { resource: 'wallet', action: 'read' },
    { resource: 'wallet', action: 'update' },
    // Profile
    { resource: 'profile', action: 'read' },
    { resource: 'profile', action: 'update' },
    // Location browsing
    { resource: 'locations', action: 'read' },
  ];

  // CONTROL_ADMIN: read-only operational oversight. No create/update/delete/
  // manage grants — every mutation route either requires ADMIN/SUPER_ADMIN
  // roles or a write permission this role does not hold.
  const controlAdminPermissions = [
    { resource: 'users', action: 'read' },
    { resource: 'vendors', action: 'read' },
    { resource: 'orders', action: 'read' },
    { resource: 'products', action: 'read' },
    { resource: 'analytics', action: 'read' },
    { resource: 'fraud', action: 'read' },
    { resource: 'admin', action: 'read' },
    { resource: 'locations', action: 'read' },
    { resource: 'profile', action: 'read' },
    { resource: 'profile', action: 'update' },
  ];

  const deliveryPermissions = [
    // Delivery orders
    { resource: 'orders', action: 'read' },
    { resource: 'orders', action: 'update' },
    // Earnings
    { resource: 'wallet', action: 'read' },
    // Profile
    { resource: 'profile', action: 'read' },
    { resource: 'profile', action: 'update' },
    // Location
    { resource: 'locations', action: 'read' },
  ];

  // Insert permissions (skip duplicates)
  for (const perm of adminPermissions) {
    await prisma.permission.upsert({
      where: {
        role_id_resource_action: {
          role_id: adminRole.id,
          resource: perm.resource,
          action: perm.action,
        },
      },
      update: {},
      create: {
        role_id: adminRole.id,
        resource: perm.resource,
        action: perm.action,
      },
    });
  }

  for (const perm of vendorPermissions) {
    await prisma.permission.upsert({
      where: {
        role_id_resource_action: {
          role_id: vendorRole.id,
          resource: perm.resource,
          action: perm.action,
        },
      },
      update: {},
      create: {
        role_id: vendorRole.id,
        resource: perm.resource,
        action: perm.action,
      },
    });
  }

  for (const perm of customerPermissions) {
    await prisma.permission.upsert({
      where: {
        role_id_resource_action: {
          role_id: customerRole.id,
          resource: perm.resource,
          action: perm.action,
        },
      },
      update: {},
      create: {
        role_id: customerRole.id,
        resource: perm.resource,
        action: perm.action,
      },
    });
  }

  for (const perm of deliveryPermissions) {
    await prisma.permission.upsert({
      where: {
        role_id_resource_action: {
          role_id: deliveryRole.id,
          resource: perm.resource,
          action: perm.action,
        },
      },
      update: {},
      create: {
        role_id: deliveryRole.id,
        resource: perm.resource,
        action: perm.action,
      },
    });
  }

  for (const perm of controlAdminPermissions) {
    await prisma.permission.upsert({
      where: {
        role_id_resource_action: {
          role_id: controlAdminRole.id,
          resource: perm.resource,
          action: perm.action,
        },
      },
      update: {},
      create: {
        role_id: controlAdminRole.id,
        resource: perm.resource,
        action: perm.action,
      },
    });
  }

  await seedMarketplaceCategories(prisma, defaultTenant.id);

  if (referenceOnly) {
    console.log('Reference-only local bootstrap complete: tenant, roles, permissions and categories. No users, products, menus or financial records created.');
    return;
  }

  // ---- Create Default Super Admin ----
  // bcryptjs is CommonJS, so `await import()` yields a namespace object whose
  // callables hang off `.default` — `bcrypt.hash` was undefined and the seed
  // died with "bcrypt.hash is not a function" the moment it reached the super
  // admin. Everything in src/ uses `import bcrypt from 'bcryptjs'`, which
  // interops correctly; unwrap `.default` here to match.
  const bcryptModule = await import('bcryptjs');
  const bcrypt = bcryptModule.default ?? bcryptModule;
  // An existing account keeps its password (`update: {}`); a random value here
  // only covers that case when no password was supplied.
  const passwordHash = await bcrypt.hash(credentials.superAdmin ?? credentials.demo(''), 12);

  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@windels.com' },
    update: {},
    create: {
      email: 'superadmin@windels.com',
      password_hash: passwordHash,
      first_name: 'Super',
      last_name: 'Admin',
      role_id: superAdminRole.id,
      account_status: 'ACTIVE',
      email_verified: true,
      // Without a tenant every RLS WITH CHECK on this user's writes
      // evaluates to NULL and the insert is rejected.
      tenant_id: defaultTenant.id,
    },
  });

  console.log('✅ Seed complete!');
  console.log('  → Roles: SUPER_ADMIN, ADMIN, VENDOR, CUSTOMER, DELIVERY');
  console.log(`  → Super Admin: superadmin@windels.com (${credentials.superAdmin === DEV_SUPER_ADMIN_PASSWORD ? 'local development password, see README' : 'password not printed'})`);
  if (!credentials.local && await bcrypt.compare(DEV_SUPER_ADMIN_PASSWORD, superAdmin.password_hash)) {
    console.warn('  ⚠ SECURITY: superadmin@windels.com still has the published development password. Change it now.');
  }

  // ---- Session 2: Fraud Rules ----
  const fraudRules = [
    { name: 'multi_account_detection', rule_type: 'MULTI_ACCOUNT', threshold: 50, description: 'Same device/IP used by multiple accounts' },
    { name: 'suspicious_transaction', rule_type: 'SUSPICIOUS_TRANSACTION', threshold: 60, description: 'High-value or unusual transaction patterns' },
    { name: 'fake_vendor', rule_type: 'FAKE_VENDOR', threshold: 70, description: 'Vendor with suspicious profile or patterns' },
    { name: 'gift_card_abuse', rule_type: 'GIFT_CARD_ABUSE', threshold: 55, description: 'Gift card velocity or redemption abuse' },
    { name: 'velocity_attack', rule_type: 'VELOCITY_ATTACK', threshold: 65, description: 'Rapid successive transactions' },
    { name: 'high_risk_ip', rule_type: 'HIGH_RISK_IP', threshold: 50, description: 'Login/transaction from known high-risk IP' },
  ];

  for (const rule of fraudRules) {
    await prisma.fraudRule.upsert({
      where: { name: rule.name },
      update: {},
      create: { ...rule, tenant_id: defaultTenant.id } as never,
    });
  }

  console.log('  → Fraud Rules: 6 default rules seeded');

  // ============================================================
  // Session 3 — Core Platform Services demo data
  // ============================================================

  // ---- Demo users: vendors, customers, delivery staff ----
  const demoUsers = [
    { email: 'vendor@windels.com', first: 'Ada', last: 'Okafor', role: 'VENDOR', password: 'Vendor@2024', vendor: { vendor_type: 'GENERAL', business_name: 'Ada Fashion Hub', what_are_you_selling: 'African fashion and accessories' } },
    { email: 'foodvendor@windels.com', first: 'Emeka', last: 'Nwosu', role: 'VENDOR', password: 'Vendor@2024', vendor: { vendor_type: 'FOOD', business_name: 'Naija Bites', what_are_you_selling: 'Nigerian cuisine and catering' } },
    { email: 'customer@windels.com', first: 'Chidinma', last: 'Eze', role: 'CUSTOMER', password: 'Customer@2024' },
    { email: 'customer2@windels.com', first: 'Tunde', last: 'Bello', role: 'CUSTOMER', password: 'Customer@2024' },
    { email: 'delivery@windels.com', first: 'Kelechi', last: 'Okoye', role: 'DELIVERY', password: 'Delivery@2024' },
  ] as const;

  const roleByName = {
    SUPER_ADMIN: superAdminRole,
    ADMIN: adminRole,
    VENDOR: vendorRole,
    CUSTOMER: customerRole,
    DELIVERY: deliveryRole,
  };

  const createdUsers = new Map<string, number>();
  for (const u of demoUsers) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (existing) {
      createdUsers.set(u.email, existing.id);
      continue;
    }
    const user = await prisma.user.create({
      data: {
        email: u.email,
        password_hash: await bcrypt.hash(credentials.demo(u.password), 12),
        first_name: u.first,
        last_name: u.last,
        role_id: roleByName[u.role].id,
        account_status: 'ACTIVE',
        email_verified: true,
        phone: u.role === 'DELIVERY' ? '+2348012345678' : undefined,
        tenant_id: defaultTenant.id,
      },
    });
    if ('vendor' in u && u.vendor) {
      await prisma.vendorProfile.create({
        data: {
          tenant_id: defaultTenant.id,
          user_id: user.id,
          vendor_type: u.vendor.vendor_type as never,
          business_name: u.vendor.business_name,
          what_are_you_selling: u.vendor.what_are_you_selling,
          is_verified: true,
        },
      });
    }
    createdUsers.set(u.email, user.id);
  }
  console.log('  → Demo users: vendors, customers, delivery staff');

  const vendorId = createdUsers.get('vendor@windels.com')!;
  const foodVendorId = createdUsers.get('foodvendor@windels.com')!;
  const customerId = createdUsers.get('customer@windels.com')!;
  const customer2Id = createdUsers.get('customer2@windels.com')!;
  const deliveryId = createdUsers.get('delivery@windels.com')!;

  // ---- Product categories ----
  const fashionCategory = await prisma.productCategory.findUniqueOrThrow({ where: { slug: 'fashion' } });
  const foodCategory = await prisma.productCategory.findUniqueOrThrow({ where: { slug: 'food-drinks' } });
  const digitalCategory = await prisma.productCategory.findUniqueOrThrow({ where: { slug: 'digital-products' } });
  console.log('  → Marketplace departments and subcategories ready');

  // Canonical demo catalog uses the same relational importer as local preview.
  // Legacy names are explicit aliases; existing product IDs and vendor edits survive.
  const { importDemoCatalog } = await import('../src/services/demoCatalog.service.js');
  const demoReport = await importDemoCatalog();
  console.log('  → Demo catalog:', demoReport);

  // ---- Subscription plans ----
  const plans = [
    { name: 'WMPC Basic', slug: 'wmpc-basic', description: 'Free access to marketplace features', price: 0, billing_cycle: 'MONTHLY', features: { features: ['Standard product browsing', 'Order tracking', 'Community access'] } },
    { name: 'WMPC Prime', slug: 'wmpc-prime', description: 'Prime-style recurring benefits', price: 2900, billing_cycle: 'MONTHLY', features: { features: ['Fast delivery on eligible items', 'Exclusive deals', 'Priority support', 'Early event access'] } },
    // Quarterly sits between monthly and annual: three months paid up front for
    // less than three monthly charges (₦7,900 vs ₦8,700). The cycle is a first
    // class value in the enum, so billing, proration and period maths all use
    // cycleMonths('QUARTERLY') = 3 — no plan-specific code path.
    { name: 'WMPC Prime Quarterly', slug: 'wmpc-prime-quarterly', description: '3 months of Prime with a quarterly price break', price: 7900, billing_cycle: 'QUARTERLY', features: { features: ['Everything in Prime', 'Quarterly price break'] } },
    { name: 'WMPC Prime Annual', slug: 'wmpc-prime-annual', description: '12 months of Prime for the price of 10', price: 29000, billing_cycle: 'ANNUAL', features: { features: ['Everything in Prime', 'Annual price break', 'Gift card bonus'] } },
  ];
  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { slug: plan.slug },
      update: {},
      create: { ...plan, tenant_id: defaultTenant.id, billing_cycle: plan.billing_cycle as never },
    });
  }
  console.log('  → Subscription plans: 4');

  // ---- Affiliate program for a vendor ----
  await prisma.affiliateProgram.upsert({
    where: { vendor_id: vendorId },
    update: {},
    create: { tenant_id: defaultTenant.id, vendor_id: vendorId, commission_rate: 8, min_payout: 2000, description: 'Earn 8% commission promoting Ada Fashion Hub products' },
  });
  console.log('  → Affiliate program: Ada Fashion Hub (8%)');

  // ---- Demo event + tickets ----
  const eventSlug = 'lagos-fashion-week-live';
  const existingEvent = await prisma.event.findUnique({ where: { slug: eventSlug } });
  if (!existingEvent) {
    const start = new Date();
    start.setDate(start.getDate() + 14);
    start.setHours(16, 0, 0, 0);
    const end = new Date(start);
    end.setHours(end.getHours() + 3);
    const event = await prisma.event.create({
      data: {
        tenant_id: defaultTenant.id,
        vendor_id: vendorId,
        title: 'Lagos Fashion Week Live',
        slug: eventSlug,
        description: 'An exclusive runway showcase streamed live with Q&A and shop-the-look.',
        location_name: 'Online (virtual event)',
        city: 'Lagos',
        start_time: start,
        end_time: end,
        capacity: 500,
        status: 'PUBLISHED',
        is_virtual: true,
        is_featured: true,
        // Event artwork shipped with the web app (frontend/public/images/demo-events),
        // like every other demo record. A hotlinked third-party stock photo broke
        // the card whenever that host was unreachable from the image optimizer.
        cover_image_url: '/images/demo-events/lagos-fashion-week-live.jpg',
        tickets: {
          create: [
            { tenant_id: defaultTenant.id, name: 'General Admission', price: 5000, quantity_total: 300, description: 'Stream access + chat' },
            { tenant_id: defaultTenant.id, name: 'VIP + Gift Box', price: 15000, quantity_total: 200, description: 'Front-row virtual seat, Q&A priority, gift box' },
          ],
        },
      },
    });
    await prisma.eventWaitlist.create({ data: { tenant_id: defaultTenant.id, event_id: event.id, user_id: customer2Id } });
  }
  console.log('  → Demo event: Lagos Fashion Week Live');

  // ---- Commission rules ----
  const rules = [
    { name: 'Default platform commission', scope: 'GLOBAL', rate: 5, priority: 10 },
    { name: 'Food category commission', scope: 'CATEGORY', category_id: foodCategory.id, rate: 7, priority: 10 },
    { name: 'Ada Fashion Hub special rate', scope: 'VENDOR', vendor_id: vendorId, rate: 3, priority: 10 },
  ];
  for (const rule of rules) {
    const existing = await prisma.commissionRule.findFirst({ where: { name: rule.name } });
    if (existing) continue;
    await prisma.commissionRule.create({ data: { ...rule, tenant_id: defaultTenant.id, is_active: true } as never });
  }
  console.log('  → Commission rules: 3');

  // ---- Notification preferences for demo users ----
  for (const uid of [customerId, customer2Id, vendorId, deliveryId]) {
    for (const channel of ['IN_APP', 'EMAIL', 'SMS'] as const) {
      await prisma.notificationPreference.upsert({
        where: { user_id_channel: { user_id: uid, channel } },
        update: {},
        create: { tenant_id: defaultTenant.id, user_id: uid, channel, in_app_enabled: true, email_enabled: true, sms_enabled: false },
      });
    }
  }
  console.log('  → Notification preferences: seeded');

  // ---- Session 4: Multi-homepage template system (5 templates) ----
  const homepageTemplates = [
    { name: 'Classic Storefront', template: 'CLASSIC', config: { hero: true, categoryRail: true, dealsRail: false } },
    { name: 'Minimal', template: 'MINIMAL', config: { hero: false, categoryRail: false, singleColumn: true } },
    { name: 'Bold Promo', template: 'BOLD', config: { hero: true, promoTiles: true, highContrast: true } },
    { name: 'Editorial', template: 'EDITORIAL', config: { magazine: true, collections: true } },
    { name: 'Deals First', template: 'DEALS', config: { flashDeals: true, countdown: true } },
    {
      name: 'WMPC Premium Marketplace',
      template: 'MARKETPLACE',
      is_default: true,
      is_active: true,
      config: {
        sections: [
          { key: 'hero', enabled: true, order: 10 },
          { key: 'trust', enabled: true, order: 20 },
          { key: 'foodVendors', enabled: true, order: 31 },
          { key: 'popularCategories', enabled: true, order: 30 },
          { key: 'featuredProducts', enabled: true, order: 40 },
          { key: 'promotions', enabled: true, order: 50 },
          { key: 'topVendors', enabled: true, order: 60 },
          { key: 'announcements', enabled: true, order: 70 },
        ],
        hero: {
          eyebrow: 'MEGA DEALS',
          heading: 'Big Deals. Bigger Savings.',
          description: 'Shop top products from trusted vendors and save more today.',
          ctaText: 'Shop Now',
          ctaUrl: '/products',
          image: '/images/marketplace-hero-purple.jpg',
        },
      },
    },
    {
      name: 'WMPC Global B2B Marketplace',
      template: 'B2B',
      config: {
        sections: [
          { key: 'hero', enabled: true, order: 10 },
          { key: 'quickLinks', enabled: true, order: 20 },
          { key: 'flashDeals', enabled: true, order: 30 },
          { key: 'liveShopping', enabled: true, order: 40 },
          { key: 'categoriesForYou', enabled: true, order: 50 },
          { key: 'trending', enabled: true, order: 25 },
          { key: 'topDeals', enabled: true, order: 70 },
          { key: 'newArrivals', enabled: true, order: 80 },
          { key: 'verifiedVendors', enabled: true, order: 90 },
          { key: 'manufacturers', enabled: true, order: 100 },
          { key: 'wholesale', enabled: true, order: 110 },
          { key: 'rfq', enabled: true, order: 120 },
          { key: 'shopWithPhoto', enabled: true, order: 130 },
          { key: 'aiAssistant', enabled: true, order: 140 },
          { key: 'voiceShopping', enabled: true, order: 150 },
          { key: 'shopNearYou', enabled: true, order: 160 },
          { key: 'shopNigeria', enabled: true, order: 170 },
          { key: 'bestSellers', enabled: true, order: 180 },
          { key: 'inspiration', enabled: true, order: 190 },
          { key: 'liveNow', enabled: true, order: 200 },
          { key: 'services', enabled: true, order: 210 },
          { key: 'recommended', enabled: true, order: 220 },
          { key: 'frequentlySearched', enabled: true, order: 230 },
          { key: 'trust', enabled: true, order: 240 },
          { key: 'appPromo', enabled: true, order: 250 },
        ],
        hero: {
          eyebrow: 'BIG MARKETPLACE DEALS',
          heading: 'Save more on products from verified WMPC vendors.',
          description: 'Buy, sell and source globally — wholesale, retail, live shopping and AI search in one marketplace community.',
          ctaText: 'Shop Now',
          ctaUrl: '/products',
          image: '/images/b2b-hero-deals.jpg',
        },
      },
    },
    {
      name: 'WMPC Sourcing Marketplace',
      template: 'SOURCING',
      config: {
        sections: [
          { key: 'quickServices', enabled: true, order: 10 },
          { key: 'flashSale', enabled: true, order: 20 },
          { key: 'liveNow', enabled: true, order: 30 },
          { key: 'trending', enabled: true, order: 40 },
          { key: 'wholesale', enabled: true, order: 50 },
          { key: 'manufacturers', enabled: true, order: 60 },
          { key: 'verifiedSellers', enabled: true, order: 70 },
          { key: 'newArrivals', enabled: true, order: 80 },
          { key: 'dealsByCategory', enabled: true, order: 90 },
          { key: 'recommended', enabled: true, order: 100 },
          { key: 'nearby', enabled: true, order: 110 },
          { key: 'globalSourcing', enabled: true, order: 120 },
          { key: 'creators', enabled: true, order: 130 },
          { key: 'sellerCta', enabled: true, order: 140 },
          { key: 'promoBanner', enabled: true, order: 150 },
        ],
        hero: {
          eyebrow: 'WINDELS MARKETPLACE MEGA SALE',
          heading: 'Millions of products. Incredible prices.',
          description: 'Wholesale, retail, live shopping and verified sellers — one marketplace community.',
          ctaText: 'Shop Now',
          ctaUrl: '/products',
          image: '/images/sourcing-hero-sale.jpg',
        },
      },
    },
    {
      name: 'WMPC Marketplace Commerce',
      template: 'COMMERCE',
      config: {
        sections: [
          { key: 'hero', enabled: true, order: 10 },
          { key: 'quickCards', enabled: true, order: 20 },
          { key: 'liveNow', enabled: true, order: 30 },
          { key: 'flashDeals', enabled: true, order: 40 },
          { key: 'todaysDeals', enabled: true, order: 50 },
          { key: 'shopByCategory', enabled: true, order: 60 },
          { key: 'bestSellers', enabled: true, order: 70 },
          { key: 'trending', enabled: true, order: 80 },
          { key: 'recommended', enabled: true, order: 90 },
          { key: 'continueShopping', enabled: true, order: 100 },
          { key: 'buyAgain', enabled: true, order: 110 },
          { key: 'featuredVendors', enabled: true, order: 120 },
          { key: 'shopLocal', enabled: true, order: 130 },
          { key: 'stories', enabled: true, order: 140 },
          { key: 'creatorShopping', enabled: true, order: 150 },
          { key: 'aiShopping', enabled: true, order: 160 },
          { key: 'services', enabled: true, order: 170 },
          { key: 'digital', enabled: true, order: 180 },
          { key: 'food', enabled: true, order: 190 },
          { key: 'agriculture', enabled: true, order: 200 },
          { key: 'giftCards', enabled: true, order: 210 },
          { key: 'trust', enabled: true, order: 220 },
          { key: 'delivery', enabled: true, order: 230 },
        ],
        hero: {
          eyebrow: 'BIG MARKETPLACE SALE',
          heading: 'Save More. Shop More.',
          description: 'Everything you need — products, services, food, local vendors and live shopping in one marketplace.',
          ctaText: 'Shop Now',
          ctaUrl: '/products',
          image: '/images/commerce-hero-deals.jpg',
        },
      },
    },
    {
      name: 'WMPC Enterprise Marketplace',
      template: 'ENTERPRISE',
      config: {
        sections: [
          { key: 'hero', enabled: true, order: 10 },
          { key: 'quickCategories', enabled: true, order: 20 },
          { key: 'flashSale', enabled: true, order: 30 },
          { key: 'trending', enabled: true, order: 40 },
          { key: 'popularCategories', enabled: true, order: 50 },
          { key: 'recommended', enabled: true, order: 60 },
          { key: 'liveShopping', enabled: true, order: 70 },
          { key: 'bestSellers', enabled: true, order: 80 },
          { key: 'newArrivals', enabled: true, order: 90 },
          { key: 'popularStores', enabled: true, order: 100 },
          { key: 'nearby', enabled: true, order: 110 },
          { key: 'services', enabled: true, order: 120 },
          { key: 'creators', enabled: true, order: 130 },
          { key: 'videoShopping', enabled: true, order: 140 },
          { key: 'digital', enabled: true, order: 150 },
          { key: 'featuredVendors', enabled: true, order: 160 },
          { key: 'giftCards', enabled: true, order: 170 },
          { key: 'trust', enabled: true, order: 180 },
          { key: 'reviews', enabled: true, order: 190 },
          { key: 'discover', enabled: true, order: 200 },
        ],
        hero: {
          eyebrow: 'WMPC ENTERPRISE MARKETPLACE',
          heading: 'Big Deals. Great Products. One Marketplace.',
          description: 'Discover products, services and businesses from across your community and beyond.',
          ctaText: 'Shop Now',
          ctaUrl: '/products',
          ctaSecondaryText: 'Explore Deals',
          ctaSecondaryUrl: '/products?deals=1',
          image: '/images/enterprise-hero-tech.jpg',
        },
      },
    },
    {
      // HOMEPAGE 6 — seasonal Merry Christmas marketplace. Inactive by default;
      // admins activate + schedule it from the Homepage Manager. When the
      // campaign window closes the storefront falls back to `fallbackTemplate`.
      name: 'WMPC Merry Christmas Marketplace',
      template: 'CHRISTMAS',
      config: {
        sections: [
          { key: 'hero', enabled: true, order: 10 },
          { key: 'benefits', enabled: true, order: 20 },
          { key: 'countdown', enabled: true, order: 30 },
          { key: 'quickCards', enabled: true, order: 40 },
          { key: 'liveNow', enabled: true, order: 50 },
          { key: 'flashDeals', enabled: true, order: 60 },
          { key: 'topCategories', enabled: true, order: 70 },
          { key: 'popular', enabled: true, order: 80 },
          { key: 'giftGuide', enabled: true, order: 90 },
          { key: 'decor', enabled: true, order: 100 },
          { key: 'fashion', enabled: true, order: 110 },
          { key: 'food', enabled: true, order: 120 },
          { key: 'toys', enabled: true, order: 130 },
          { key: 'giftCards', enabled: true, order: 140 },
          { key: 'aiGiftFinder', enabled: true, order: 150 },
          { key: 'giftsByBudget', enabled: true, order: 160 },
          { key: 'featuredVendors', enabled: true, order: 170 },
          { key: 'shopNearYou', enabled: true, order: 180 },
          { key: 'creatorPicks', enabled: true, order: 190 },
          { key: 'community', enabled: true, order: 200 },
          { key: 'services', enabled: true, order: 210 },
          { key: 'delivery', enabled: true, order: 220 },
          { key: 'trust', enabled: true, order: 230 },
        ],
        campaign: {
          active: true,
          startAt: '2026-11-20T00:00:00.000Z',
          endAt: '2027-01-07T23:59:59.000Z',
          countdownTo: '2026-12-25T00:00:00.000Z',
          countdownLabel: 'Christmas Mega Sale Ends In',
          fallbackTemplate: 'MARKETPLACE',
          footerMessage: 'Merry Christmas & a Prosperous New Year from everyone at Windels Marketplace Community.',
          decorations: { snow: true, lights: true, sparkles: true, intensity: 'subtle' },
        },
        announcement: {
          enabled: true,
          rotate: true,
          rotationSeconds: 7,
          background: '#c1121f',
          audience: 'ALL',
          startAt: '2026-11-20T00:00:00.000Z',
          endAt: '2027-01-07T23:59:59.000Z',
          messages: [
            { icon: '🎁', text: 'Merry Christmas from WMPC! Enjoy up to 50% OFF across all categories. Free delivery on orders over ₦25,000!', ctaText: 'Shop Now', ctaUrl: '/products?deals=1' },
            { icon: '🎄', text: 'Christmas Mega Sale — Up to 50% Off', ctaText: 'Shop the Sale', ctaUrl: '/products?deals=1' },
            { icon: '🎁', text: 'Free Christmas Delivery This Week', ctaText: 'See Details', ctaUrl: '/delivery' },
            { icon: '✨', text: 'New Year Deals Are Here', ctaText: 'Explore Deals', ctaUrl: '/products?deals=1' },
          ],
        },
        hero: {
          eyebrow: 'WMPC CHRISTMAS — SEASON OF JOY',
          heading: 'Merry Christmas',
          subheading: '& Happy New Year!',
          description: 'Celebrate the season of joy with amazing deals, special offers and everything you love — all in one place.',
          ctaText: 'Shop Christmas Deals',
          ctaUrl: '/products?deals=1',
          image: '/images/christmas-hero-tree.jpg',
          megaSale: { enabled: true, title: 'Christmas Mega Sale', kicker: 'UP TO', amount: '50% OFF', note: 'Limited time only!', ctaText: 'Shop Now', ctaUrl: '/products?deals=1' },
          slides: [
            { eyebrow: 'WMPC CHRISTMAS — SEASON OF JOY', heading: 'Merry Christmas', subheading: '& Happy New Year!', description: 'Celebrate the season of joy with amazing deals, special offers and everything you love — all in one place.', ctaText: 'Shop Christmas Deals', ctaUrl: '/products?deals=1', image: '/images/christmas-hero-tree.jpg', active: true },
            { eyebrow: 'LIMITED TIME ONLY', heading: 'Christmas Mega Sale', subheading: 'Up to 50% OFF', description: 'Thousands of festive deals from verified WMPC vendors — while stocks last.', ctaText: 'Shop the Sale', ctaUrl: '/products?deals=1', image: '/images/christmas-hero-sale.jpg', active: true },
            { eyebrow: 'CHRISTMAS GIFT GUIDE', heading: 'Give the Perfect Gift', subheading: 'Discover gifts for everyone.', description: 'Curated gift collections for her, him, kids, parents and every budget.', ctaText: 'Explore Gift Guide', ctaUrl: '/search?q=christmas gifts', image: '/images/christmas-hero-gifts.jpg', active: true },
            { eyebrow: 'HOME FOR CHRISTMAS', heading: 'Christmas Home Decor', subheading: 'Make your home magical.', description: 'Trees, lights, ornaments, wreaths and table settings from trusted sellers.', ctaText: 'Shop Decor', ctaUrl: '/search?q=christmas decorations', image: '/images/christmas-hero-decor.jpg', active: true },
            { eyebrow: 'NEW YEAR CAMPAIGN', heading: 'New Year Deals', subheading: 'Start the new year with amazing savings.', description: 'Fresh-start savings across electronics, fashion, home and groceries.', ctaText: 'Shop New Year Deals', ctaUrl: '/products?deals=1', image: '/images/christmas-hero-newyear.jpg', active: true, startAt: '2026-12-26T00:00:00.000Z' },
          ],
        },
      },
    },
  ];
  for (const hp of homepageTemplates) {
    const existing = await prisma.homepage.findUnique({ where: { name: hp.name } });
    if (existing) {
      // Keep the default/active flags stable on re-seed; update config only.
      await prisma.homepage.update({ where: { id: existing.id }, data: { config: hp.config as never } });
      continue;
    }
    await prisma.homepage.create({
      data: {
        tenant_id: defaultTenant.id,
        name: hp.name,
        template: hp.template as never,
        config: hp.config as never,
        is_default: hp.is_default ?? false,
        is_active: hp.is_active ?? false,
      } as never,
    });
  }
  // Ensure exactly one active homepage (the default).
  const anyActive = await prisma.homepage.findFirst({ where: { is_active: true } });
  if (!anyActive) {
    const def = await prisma.homepage.findFirst({ where: { is_default: true } });
    if (def) await prisma.homepage.update({ where: { id: def.id }, data: { is_active: true } });
  }
  console.log(`  → Homepage templates: ${homepageTemplates.length} (including WMPC Premium Marketplace variant as default)`);

  // ---- Promotional shopping carousel (web marketplace homepage only) ----
  // Cards are `banner_ads` rows under the HOMEPAGE_CAROUSEL placement. The copy
  // and artwork are original WMPC content shipped in /public/images/promotions;
  // no third-party promotional material is mirrored. Keyed on the headline so a
  // re-seed never duplicates a card and never overwrites an administrator's
  // edit (the update half only re-attributes the tenant).
  const promoCarouselCards = [
    {
      title: 'Seasonal Offers', eyebrow: 'Festive season', body: 'Gifting, decor and festive essentials from verified vendors.',
      offer: 'Up to 40% off', image_url: '/images/promotions/carousel-seasonal.jpg',
      image_alt: 'Wrapped gift boxes, baubles and a paper shopping bag on a warm amber backdrop',
      background_color: '#fde8c8', ink: 'DARK', target_url: '/products?deals=1', display_order: 0,
    },
    {
      title: 'New Season Fashion', eyebrow: 'Fashion & style', body: 'Denim, bags, sneakers and accessories for the new season.',
      offer: 'From ₦4,500', image_url: '/images/promotions/carousel-fashion.jpg',
      image_alt: 'Folded denim jacket, leather handbag, white sneakers and sunglasses flat-lay',
      background_color: '#fbdcd8', ink: 'DARK', target_url: '/search?q=fashion', display_order: 1,
    },
    {
      title: 'Tech That Keeps Up', eyebrow: 'Electronics', body: 'Headphones, wearables and devices with verified warranty.',
      offer: 'Save 25%', image_url: '/images/promotions/carousel-electronics.jpg',
      image_alt: 'Wireless headphones, a smartwatch and a smartphone on a pale blue backdrop',
      background_color: '#d8e6fb', ink: 'DARK', target_url: '/search?q=electronics', display_order: 2,
    },
    {
      title: 'Home Essentials', eyebrow: 'Home & kitchen', body: 'Everyday comforts, storage and kitchenware that lasts.',
      offer: 'Bundle & save', image_url: '/images/promotions/carousel-home.jpg',
      image_alt: 'Folded linens, a ceramic mug, a small plant and a woven basket on sage green',
      background_color: '#dcece0', ink: 'DARK', target_url: '/search?q=home%20%26%20kitchen', display_order: 3,
    },
    {
      title: 'Deals of the Week', eyebrow: 'Featured deals', body: 'Hand-picked markdowns refreshed every Monday morning.',
      offer: 'Limited stock', image_url: '/images/promotions/carousel-deals.jpg',
      image_alt: 'Shopping bags, a price tag and packaged boxes on a soft lilac backdrop',
      background_color: '#e3dcfb', ink: 'DARK', target_url: '/deals', display_order: 4,
    },
    {
      title: 'Beauty & Self-Care', eyebrow: 'Beauty', body: 'Skincare and personal care from trusted beauty sellers.',
      offer: 'Buy 2, get 1', image_url: '/images/promotions/carousel-beauty.jpg',
      image_alt: 'Skincare bottles, a cream jar, a folded towel and eucalyptus on soft peach',
      background_color: '#fbe0d3', ink: 'DARK', target_url: '/search?q=beauty', display_order: 5,
    },
  ];
  for (const card of promoCarouselCards) {
    const existingCard = await prisma.bannerAd.findFirst({
      where: { placement: 'HOMEPAGE_CAROUSEL', title: card.title },
    });
    if (existingCard) {
      await prisma.bannerAd.update({ where: { id: existingCard.id }, data: { tenant_id: defaultTenant.id } });
      continue;
    }
    // The card copy uses `offer`; the banner_ads column is `offer_text`.
    const { offer, ...cardFields } = card;
    await prisma.bannerAd.create({
      data: {
        ...cardFields,
        offer_text: offer,
        tenant_id: defaultTenant.id,
        placement: 'HOMEPAGE_CAROUSEL',
        // An open-ended campaign: the service serializes this sentinel back to
        // a null end date, so the card shows no misleading "ends on" date.
        start_at: new Date('2026-01-01T00:00:00.000Z'),
        end_at: new Date('9999-12-31T23:59:59.000Z'),
        is_active: true,
      } as never,
    });
  }
  console.log(`  → Promotional carousel cards: ${promoCarouselCards.length} (web marketplace homepage)`);

  // ---- Blog / Journal (2026-10-21): categories + sample articles ----
  // Category and article copy lives in `prisma/blog-sample-content.mjs` so the
  // editorial content is reviewable without reading seed logic. Upserts are
  // keyed on the slug, so re-seeding never duplicates an article and never
  // overwrites an edit made in Dashboard → Blog (update is intentionally empty
  // apart from the tenant attribution).
  const { BLOG_CATEGORIES, BLOG_ARTICLES } = await import('./blog-sample-content.mjs');
  const categoryIds: Record<string, number> = {};
  for (const name of BLOG_CATEGORIES) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const category = await prisma.blogCategory.upsert({
      where: { slug },
      update: { tenant_id: defaultTenant.id },
      create: { tenant_id: defaultTenant.id, name, slug },
    });
    categoryIds[slug] = category.id;
  }

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  let seededArticles = 0;
  let scheduledArticles = 0;
  for (const article of BLOG_ARTICLES) {
    // publishedOffsetDays is relative to seed time — no back-dated claims.
    const publishedAt = article.publishedOffsetDays === null
      ? null
      : new Date(now - article.publishedOffsetDays * day);
    // A scheduled article is PUBLISHED with a future timestamp; the service
    // keeps it out of every public surface until that instant.
    const publication = article.scheduled
      ? new Date(now + (article.publishedOffsetDays ?? 7) * day)
      : publishedAt;
    if (article.scheduled) scheduledArticles += 1;
    const data = {
      tenant_id: defaultTenant.id,
      author_id: superAdmin.id,
      category_id: categoryIds[article.categorySlug] ?? null,
      title: article.title,
      slug: article.slug,
      excerpt: article.excerpt,
      body: article.body,
      tags: article.tags,
      cover_image_url: article.cover,
      status: article.status as never,
      published_at: publication,
      is_featured: false,
    };
    await prisma.blogPost.upsert({
      where: { slug: article.slug },
      update: { tenant_id: defaultTenant.id },
      create: data as never,
    });
    seededArticles += 1;
  }
  console.log(`  → Blog: ${Object.keys(categoryIds).length} categories, ${seededArticles} sample articles (${scheduledArticles} scheduled, 1 draft)`);

  // ---- Session 10: Location database (subset; full GeoNames in production) ----
  const countries = [
    { iso2: 'NG', iso3: 'NGA', name: 'Nigeria', phone_code: '+234', currency: 'NGN', region: 'Africa', subregion: 'Western Africa' },
    { iso2: 'GH', iso3: 'GHA', name: 'Ghana', phone_code: '+233', currency: 'GHS', region: 'Africa', subregion: 'Western Africa' },
    { iso2: 'KE', iso3: 'KEN', name: 'Kenya', phone_code: '+254', currency: 'KES', region: 'Africa', subregion: 'Eastern Africa' },
    { iso2: 'ZA', iso3: 'ZAF', name: 'South Africa', phone_code: '+27', currency: 'ZAR', region: 'Africa', subregion: 'Southern Africa' },
    { iso2: 'US', iso3: 'USA', name: 'United States', phone_code: '+1', currency: 'USD', region: 'Americas', subregion: 'Northern America' },
    { iso2: 'GB', iso3: 'GBR', name: 'United Kingdom', phone_code: '+44', currency: 'GBP', region: 'Europe', subregion: 'Northern Europe' },
    { iso2: 'CA', iso3: 'CAN', name: 'Canada', phone_code: '+1', currency: 'CAD', region: 'Americas', subregion: 'Northern America' },
  ];
  const countryMap: Record<string, number> = {};
  for (const c of countries) {
    const existing = await prisma.country.findUnique({ where: { iso2: c.iso2 } });
    if (existing) { countryMap[c.iso2] = existing.id; continue; }
    const created = await prisma.country.create({ data: c });
    countryMap[c.iso2] = created.id;
  }
  // Nigerian states (subset) + a few cities
  const ngId = countryMap['NG'];
  const ngStates = [
    { code: 'FC', name: 'Federal Capital Territory' }, { code: 'LA', name: 'Lagos' },
    { code: 'RV', name: 'Rivers' }, { code: 'KD', name: 'Kaduna' }, { code: 'EN', name: 'Enugu' },
    { code: 'OY', name: 'Oyo' }, { code: 'KT', name: 'Kano' },
  ];
  const stateMap: Record<string, number> = {};
  for (const s of ngStates) {
    const existing = await prisma.state.findUnique({ where: { country_id_code: { country_id: ngId, code: s.code } } }).catch(() => null);
    if (existing) { stateMap[s.code] = existing.id; continue; }
    const created = await prisma.state.create({ data: { country_id: ngId, code: s.code, name: s.name } as never });
    stateMap[s.code] = created.id;
  }
  const ngCities: Array<{ state: string; name: string }> = [
    { state: 'FC', name: 'Abuja' }, { state: 'LA', name: 'Ikeja' }, { state: 'LA', name: 'Lagos Island' },
    { state: 'RV', name: 'Port Harcourt' }, { state: 'KD', name: 'Kaduna City' }, { state: 'EN', name: 'Enugu' },
    { state: 'OY', name: 'Ibadan' }, { state: 'KT', name: 'Kano' },
  ];
  for (const c of ngCities) {
    const sid = stateMap[c.state];
    if (!sid) continue;
    const exists = await prisma.city.findFirst({ where: { state_id: sid, name: c.name } });
    if (!exists) await prisma.city.create({ data: { state_id: sid, country_id: ngId, name: c.name } as never });
  }
  console.log(`  → Location DB: ${countries.length} countries, ${ngStates.length} NG states, ${ngCities.length} NG cities`);

  // ---- Session 12: Location Control feature flags (spec §9 migration) ----
  const locationFlags = [
    { key: 'location_control_v1', label: 'Vendor Location Control', description: 'Enable the vendor location control panel + location DB', enabled: true, rolloutPercentage: 100 },
    { key: 'geo_filtering_v1', label: 'Geo-Filtering', description: 'Apply geo-filtering to storefront feed + search + recommendations', enabled: true, rolloutPercentage: 100 },
    { key: 'geo_ip_detection_v1', label: 'Geo-IP Detection', description: 'Auto-detect customer country via Geo-IP', enabled: true, rolloutPercentage: 100 },
    { key: 'region_pricing_v1', label: 'Region-Based Pricing', description: 'Resolve most-specific region price at checkout/display', enabled: true, rolloutPercentage: 100 },
  ];
  for (const f of locationFlags) {
    const existing = await prisma.featureFlag.findUnique({ where: { key: f.key } });
    if (existing) continue;
    await prisma.featureFlag.create({ data: { key: f.key, label: f.label, description: f.description, enabled: f.enabled, rollout_percentage: f.rolloutPercentage } } as never);
  }
  console.log('  → Location feature flags: 4 (all enabled, 100% rollout)');

  // ---- Tenant backfill for migration-seeded reference data ----
  // Some reference inventory is inserted by SQL migrations (e.g. the flight
  // airline/route network in 20260815040000_ng_services_completion), which run
  // before any tenant exists and therefore leave `tenant_id` NULL. Those rows
  // are invisible once a request carries tenant context, because the
  // `tenant_isolation` RLS policy matches on `tenant_id`. Attribute them to the
  // default tenant so a freshly seeded database is actually usable.
  const backfilled: string[] = [];
  for (const table of ['flight_airlines', 'flight_routes', 'homepages'] as const) {
    const updated = await prisma.$executeRawUnsafe(
      `UPDATE ${table} SET tenant_id = $1 WHERE tenant_id IS NULL`,
      defaultTenant.id,
    );
    if (updated > 0) backfilled.push(`${table}: ${updated}`);
  }
  console.log(
    backfilled.length
      ? `  → Tenant backfill for migration-seeded rows — ${backfilled.join(', ')}`
      : '  → Tenant backfill: nothing to do',
  );

  console.log('✅ Session 3 seed complete!');
  console.log(credentials.local
    ? '  → Demo logins: vendor@windels.com, customer@windels.com, delivery@windels.com (development passwords are in seed.ts)'
    : '  → Demo accounts have passwords that are not printed (SEED_DEMO_PASSWORD, or random)');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
