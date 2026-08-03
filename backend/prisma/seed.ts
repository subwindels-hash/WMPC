import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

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

  // ---- Create Default Super Admin ----
  const bcrypt = await import('bcryptjs');
  const passwordHash = await bcrypt.hash('SuperAdmin@2024', 12);

  await prisma.user.upsert({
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
    },
  });

  console.log('✅ Seed complete!');
  console.log('  → Roles: SUPER_ADMIN, ADMIN, VENDOR, CUSTOMER, DELIVERY');
  console.log('  → Default Super Admin: superadmin@windels.com / SuperAdmin@2024');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
