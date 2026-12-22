/**
 * WMPC — Seed a realistic SubscriptionPlan catalog.
 *
 * Idempotent: plans are upserted by `slug`, so re-running never duplicates.
 * Mirrors the pattern used by `prisma/seed.ts` (direct PrismaClient write with
 * `tenant_id` set to the default `wmpc` tenant) so tenant/RLS handling stays
 * consistent with the rest of the seed data.
 *
 * Run:
 *   DATABASE_URL='postgresql://wmpc:<db-password>@127.0.0.1:5432/wmpc' \
 *     npx tsx scripts/seed-subscription-plans.ts
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';

const prisma = new PrismaClient(prismaClientOptions());

// Default platform tenant (slug `wmpc`, id 1) created by prisma/seed.ts.
const TENANT_ID = 1;

type PlanSeed = {
  name: string;
  slug: string;
  description: string;
  price: number;
  billing_cycle: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
  trial_days?: number;
  features: string[];
};

const plans: PlanSeed[] = [
  {
    name: 'WMPC Free',
    slug: 'wmpc-free',
    description: 'Get started on the marketplace at no cost.',
    price: 0,
    billing_cycle: 'MONTHLY',
    features: [
      'Standard product browsing & search',
      'Order tracking',
      'Community & forum access',
      'Wishlist & saved carts',
    ],
  },
  {
    name: 'WMPC Plus',
    slug: 'wmpc-plus',
    description: 'For shoppers who want more from every order.',
    price: 4900,
    billing_cycle: 'MONTHLY',
    trial_days: 30,
    features: [
      'Everything in Free',
      'Faster delivery on eligible items',
      'Exclusive member-only deals',
      'Priority customer support',
    ],
  },
  {
    name: 'WMPC Premium',
    slug: 'wmpc-premium',
    description: 'The full WMPC membership experience.',
    price: 12000,
    billing_cycle: 'MONTHLY',
    trial_days: 30,
    features: [
      'Everything in Plus',
      'Monthly free-shipping allowance',
      'Early access to events & product drops',
      'Monthly gift-card bonus',
      'Advanced order insights',
    ],
  },
  {
    name: 'WMPC Premium Annual',
    slug: 'wmpc-premium-annual',
    description: 'All Premium benefits, billed yearly — 2 months free.',
    price: 120000,
    billing_cycle: 'ANNUAL',
    trial_days: 30,
    features: [
      'Everything in Premium',
      'Equivalent to ₦10,000/month',
      'Bonus welcome gift card',
      'Locked-in yearly price',
    ],
  },
  {
    name: 'WMPC Premium Quarterly',
    slug: 'wmpc-premium-quarterly',
    description: '3 months of Premium with a quarterly price break.',
    price: 32000,
    billing_cycle: 'QUARTERLY',
    trial_days: 30,
    features: [
      'Everything in Premium',
      'Quarterly price break vs 3 monthly payments',
      'Early access to events & product drops',
      'Monthly gift-card bonus',
      'Advanced order insights',
    ],
  },
  {
    name: 'WMPC Seller Starter',
    slug: 'wmpc-seller-starter',
    description: 'Launch your storefront on WMPC.',
    price: 9900,
    billing_cycle: 'MONTHLY',
    trial_days: 30,
    features: [
      'Branded storefront',
      'Up to 100 active product listings',
      'Basic sales analytics',
      'Community seller support',
    ],
  },
  {
    name: 'WMPC Seller Pro',
    slug: 'wmpc-seller-pro',
    description: 'Grow faster with lower fees and more reach.',
    price: 29900,
    billing_cycle: 'MONTHLY',
    trial_days: 30,
    features: [
      'Everything in Seller Starter',
      'Unlimited product listings',
      'Reduced platform commission',
      'Featured storefront placement',
      'Advanced vendor analytics',
      'Priority listing review',
    ],
  },
];

async function main() {
  console.log(`Seeding ${plans.length} subscription plans for tenant ${TENANT_ID}…`);
  for (const plan of plans) {
    const result = await prisma.subscriptionPlan.upsert({
      where: { slug: plan.slug },
      update: {
        name: plan.name,
        description: plan.description,
        price: plan.price,
        billing_cycle: plan.billing_cycle as never,
        trial_days: plan.trial_days ?? 0,
        is_active: true,
        features: { features: plan.features },
      },
      create: {
        name: plan.name,
        slug: plan.slug,
        description: plan.description,
        price: plan.price,
        currency: 'NGN',
        billing_cycle: plan.billing_cycle as never,
        trial_days: plan.trial_days ?? 0,
        is_active: true,
        features: { features: plan.features },
        tenant_id: TENANT_ID,
      },
    });
    console.log(`  • ${result.name} (${result.billing_cycle}) — ₦${result.price} [id ${result.id}]`);
  }
  console.log('✅ Subscription plan seed complete.');
}

main()
  .catch((err) => {
    console.error('❌ Plan seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
