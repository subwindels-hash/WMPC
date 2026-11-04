#!/usr/bin/env node
// Populate only the isolated local preview with the public sample articles.
// Existing editorial content is preserved. Only untouched default covers on
// posts created by the local preview author may be upgraded. This script must
// never run against a hosted database.
import { BLOG_ARTICLES, BLOG_CATEGORIES } from '../prisma/blog-sample-content.mjs';
import { withTenantContext } from '../src/config/database.js';
import { closeSharedPgPools } from '../src/config/prismaAdapter.js';

const url = new URL(process.env.DATABASE_URL || '');
if (process.env.NODE_ENV !== 'development' || url.hostname !== '127.0.0.1' || url.port !== '55433' || url.pathname !== '/wmpc_local') {
  throw new Error('Blog preview seeding requires the isolated local development database');
}

const articles = BLOG_ARTICLES.filter((article) => article.status === 'PUBLISHED' && !article.scheduled);
if (articles.length !== 21) throw new Error(`Expected 21 public sample articles, got ${articles.length}`);

// Previous preview defaults, used only to upgrade our own placeholder-author
// posts. Custom covers and posts owned by other authors remain untouched.
const previousSharedCovers = {
  'planning-a-shopping-budget': '/images/blog/wallet-and-refunds.jpg',
  'what-to-check-before-confirming-delivery': '/images/blog/delivery-checkout.jpg',
  'preparing-clear-product-photos': '/images/blog/opening-a-store.jpg',
  'writing-a-useful-product-listing': '/images/blog/opening-a-store.jpg',
  'organising-inventory-for-your-store': '/images/blog/opening-a-store.jpg',
  'creating-a-clear-returns-policy': '/images/blog/delivery-checkout.jpg',
  'preparing-to-fulfil-your-first-order': '/images/blog/opening-a-store.jpg',
  'keeping-your-marketplace-account-secure': '/images/blog/safe-shopping.jpg',
  'finding-help-with-an-order': '/images/blog/safe-shopping.jpg',
  'a-guide-to-marketplace-categories': '/images/blog/welcome-marketplace.jpg',
};

try {
  const result = await withTenantContext({ tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'local-blog-preview' }, async (tx) => {
    const tenant = await tx.tenant.findUnique({ where: { slug: 'wmpc' } });
    const role = await tx.role.findUnique({ where: { name: 'CUSTOMER' } });
    if (!tenant || !role) throw new Error('Run npm run db:local:reference first');

    // The CMS requires an author. This deactivated, non-login identity is
    // explicitly a preview placeholder, not an editor account or a real person.
    const author = await tx.user.upsert({
      where: { email: 'preview-editor@wmpc.invalid' },
      update: {},
      create: { tenant_id: tenant.id, email: 'preview-editor@wmpc.invalid', password_hash: '!', first_name: 'Preview', last_name: 'Editorial', role_id: role.id, account_status: 'DEACTIVATED', is_demo: true },
    });
    const categoryIds = {};
    for (const name of BLOG_CATEGORIES) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const category = await tx.blogCategory.upsert({ where: { slug }, update: {}, create: { tenant_id: tenant.id, name, slug } });
      categoryIds[slug] = category.id;
    }
    let created = 0;
    let coversUpdated = 0;
    for (const article of articles) {
      if (await tx.blogPost.findUnique({ where: { slug: article.slug }, select: { id: true } })) {
        if (article.cover !== article.previousCover) {
          // Limit this upgrade to the unmodified legacy cover on a post owned
          // by the isolated preview identity. Never replace an editor's image.
          const eligibleCovers = [article.previousCover, previousSharedCovers[article.slug]].filter(Boolean);
          const updated = await tx.blogPost.updateMany({
            where: { slug: article.slug, author_id: author.id, tags: { has: 'sample-content' }, cover_image_url: { in: eligibleCovers } },
            data: { cover_image_url: article.cover },
          });
          coversUpdated += updated.count;
        }
        continue;
      }
      await tx.blogPost.create({ data: {
        tenant_id: tenant.id, author_id: author.id, category_id: categoryIds[article.categorySlug],
        title: article.title, slug: article.slug, excerpt: article.excerpt, body: article.body,
        tags: article.tags, cover_image_url: article.cover, status: 'PUBLISHED',
        published_at: new Date(), is_featured: article.slug === 'welcome-to-wmpc',
      } });
      created++;
    }
    return { created, coversUpdated };
  }, { timeout: 30000 });
  console.log(`Local blog preview: ${result.created} sample article(s) created; ${result.coversUpdated} untouched default cover(s) upgraded.`);
} finally {
  await closeSharedPgPools();
}
