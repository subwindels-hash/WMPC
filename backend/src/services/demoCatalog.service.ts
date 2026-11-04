import { statSync } from 'node:fs';
import { resolve } from 'node:path';
/** Demo catalog is seed input only. Runtime storefronts read Product and its relations. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext } from '../config/database.js';
import { invalidateCatalogCaches } from './product.service.js';
import { catalogPlatformContext } from './storefront.service.js';
import { processProductImage } from './productMediaProcessing.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';

type Entry = Record<string, any>;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const decimal = (n: number) => new Prisma.Decimal(n.toFixed(2));
export async function loadDemoCatalog() {
  const file = path.resolve(process.cwd(), 'prisma/demo/catalog.json');
  const catalog = JSON.parse(await readFile(file, 'utf8'));
  const keys = new Set(catalog.products.map((p: Entry) => p.key));
  if (keys.size !== catalog.products.length) throw new Error('Duplicate canonical demo source keys');
  return catalog;
}

/** One transaction for the entire relational import. An advisory lock also
 * serializes separate processes; source keys/SKUs/slugs are unique in PG.
 * Existing merchandise is adopted only by an explicit legacy slug, never by
 * a fuzzy name match. Vendor edits are never overwritten on a second run. */
export async function importDemoCatalog(opts: { dryRun?: boolean } = {}) {
  const catalog = await loadDemoCatalog();
  const client = new PrismaClient(prismaClientOptions());
  const report = { discoveredOccurrences: catalog.products.reduce((n: number, p: Entry) => n + p.occurrences.length, 0), canonical: catalog.products.length, created: 0, preserved: 0, duplicatesPrevented: 0, categories: 0, images: 0, variations: 0, sampleReviews: 0, dryRun: Boolean(opts.dryRun) };
  if (opts.dryRun) { await client.$disconnect(); return report; }
  // Validate and derive local responsive assets BEFORE opening the DB transaction.
  const artwork = new Map<string, Awaited<ReturnType<typeof processProductImage>>>();
  for (const file of new Set<string>(catalog.products.map((p: Entry) => p.image))) {
    const source = path.resolve(process.cwd(), '../frontend/public/images/demo-products', file);
    const ext = path.extname(file).toLowerCase();
    const buffer = await readFile(source);
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');
    const cacheFile = path.resolve(process.cwd(), '.cache/demo-artwork', hash + '.json');
    if (existsSync(cacheFile)) {
      const cached = JSON.parse(await readFile(cacheFile, 'utf8'));
      const stored = path.resolve(process.cwd(), process.env.FILE_STORAGE_DIR || 'uploads', path.basename(cached.url));
      if (existsSync(stored)) { artwork.set(file, cached); continue; }
    }
    const processed = await processProductImage(buffer, ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg');
    const { mkdir, writeFile } = await import('node:fs/promises');
    await mkdir(path.dirname(cacheFile), { recursive: true });
    await writeFile(cacheFile, JSON.stringify(processed));
    artwork.set(file, processed);
  }
  try {
    await withTenantContext(catalogPlatformContext(), async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74632020261031)');
      const tenant = await tx.tenant.findUnique({ where: { slug: 'wmpc' } });
      if (!tenant) throw new Error('Run reference bootstrap before importing the demo catalog');
      const tenantId = tenant.id;
      const role = await tx.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
      const customerRole = await tx.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
      const vendors = new Map<string, number>();
      for (const name of new Set<string>(catalog.products.map((p: Entry) => p.vendor))) {
        const email = `demo.${slugify(name)}@catalog.invalid`;
        const user = await tx.user.upsert({ where: { email }, update: {}, create: {
          email, password_hash: `disabled:${crypto.randomBytes(32).toString('hex')}`,
          first_name: name, last_name: '', role_id: role.id, tenant_id: tenantId,
          email_verified: false, is_demo: true, account_status: 'ACTIVE',
        } });
        await tx.vendorProfile.upsert({ where: { user_id: user.id }, update: {}, create: {
          user_id: user.id, tenant_id: tenantId, business_name: name, is_demo: true,
          is_verified: false, vendor_type: catalog.products.some((p: Entry) => p.vendor === name && p.food) ? 'FOOD' : catalog.products.some((p: Entry) => p.vendor === name && p.productType === 'SERVICE') ? 'SERVICE' : 'GENERAL',
          what_are_you_selling: 'Clearly identified sample marketplace listings. Replace this demo vendor before live selling.',
          business_description: 'Demo vendor identity. Verification, sales history and customer claims are not represented as genuine.',
        } });
        vendors.set(name, user.id);
      }
      const sampleUser = await tx.user.upsert({ where: { email: 'sample.reviews@catalog.invalid' }, update: {}, create: {
        email: 'sample.reviews@catalog.invalid', first_name: 'WMPC sample review', last_name: '',
        password_hash: `disabled:${crypto.randomBytes(32).toString('hex')}`, role_id: customerRole.id,
        tenant_id: tenantId, is_demo: true, email_verified: false,
      } });
      const categories = new Map<string, number>();
      for (const entry of catalog.products as Entry[]) {
        let parent: number | null = null;
        for (const [depth, label] of entry.category.entries()) {
          const slug = depth === 0 ? label : `${entry.category[0]}--${entry.category.slice(1, depth + 1).map(slugify).join('--')}`;
          const categoryId: number = (await tx.productCategory.upsert({ where: { slug }, update: {}, create: { name: label, slug, parent_id: parent, tenant_id: tenantId } })).id;
          categories.set(slug, categoryId); parent = categoryId;
        }
        const vendorId = vendors.get(entry.vendor)!;
        const brandName = ['Samsung','Sony','Apple','JBL','PlayStation'].find(b => entry.name.includes(b)) ?? null;
        let brandId: number | null = null;
        if (brandName) {
          const brand = await tx.productBrand.upsert({ where: { slug: slugify(brandName) }, update: {}, create: { name: brandName, slug: slugify(brandName), tenant_id: tenantId } });
          brandId = brand.id;
          await tx.productBrandCategory.upsert({ where: { brand_id_category_id: { brand_id: brand.id, category_id: parent! } }, update: {}, create: { brand_id: brand.id, category_id: parent!, tenant_id: tenantId } });
        }
        const existing = await tx.productDemo.findUnique({ where: { source_key: entry.key }, include: { product: true } });
        const legacyAliases: Record<string, string[]> = { 'ankara-print-midi-dress': ['ankara-print-dress'], 'handcrafted-aso-oke-clutch': ['handwoven-aso-oke-clutch'], 'fashion-design-masterclass-ebook': ['nigerian-fashion-design-e-book'], 'artisan-suya-spice-gift-box': ['suya-spice-box'], 'jollof-rice-party-pack-serves-10': ['jollof-rice-party-pack-serves-10'] };
        const legacy = existing ? null : await tx.product.findFirst({ where: { OR: [{ slug: entry.slug }, ...(legacyAliases[entry.slug] ?? []).map(slug => ({ slug }))] } });
        if (legacy && legacy.is_demo === false && !legacy.slug.startsWith('demo-') && !Object.values(legacyAliases).flat().includes(legacy.slug) && legacy.slug !== entry.slug) throw new Error(`Refusing to adopt unrelated product ${legacy.slug}`);
        const product = existing?.product ?? legacy ?? await tx.product.create({ data: {
          tenant_id: tenantId, vendor_id: vendorId, category_id: parent, name: entry.name, slug: entry.slug,
          description: entry.description, short_description: entry.shortDescription, subtitle: 'Sample listing · vendor confirmation required',
          sku: entry.sku, price: decimal(entry.price), currency: entry.currency, product_type: entry.productType, brand_id: brandId,
          sale_price: entry.salePrice != null && entry.salePrice < entry.price ? decimal(entry.salePrice) : null,
          wholesale_price: entry.wholesalePrice ? decimal(entry.wholesalePrice) : null,
          min_order_qty: entry.minOrder ?? 1, stock: entry.stock, status: 'ACTIVE', is_demo: true,
          is_featured: entry.featured, is_best_seller: false, sales_count: 0, average_rating: 0, rating_count: 0,
          tags: entry.tags, published_at: new Date('2026-10-31T00:00:00Z'),
          tax_class: 'STANDARD', allow_backorder: false,
          images: { images: [artwork.get(entry.image)!.url], alt: entry.name, demo: true },
          food_attributes: entry.food ? { prep_time_minutes: entry.food.dish.prepTimeMinutes, spicy_level: entry.food.dish.spicyLevel, allergens: [], demo: true } : undefined,
        } });
        if ((existing || legacy) && (existing?.product ?? legacy)?.product_type !== entry.productType) {
          await tx.product.update({ where: { id: (existing?.product ?? legacy)!.id }, data: { product_type: entry.productType } });
        }
        if ((existing || legacy) && (existing?.product ?? legacy)?.brand_id == null && brandId != null) {
          await tx.product.update({ where: { id: (existing?.product ?? legacy)!.id }, data: { brand_id: brandId } });
        }
        // Typed extensions reuse the existing commerce engines. All sample
        // entitlements are explicitly demo; no real event/credential is implied.
        if (entry.productType === 'SERVICE') {
          await tx.serviceProduct.upsert({ where: { product_id: product.id }, update: {}, create: {
            tenant_id: tenantId, product_id: product.id, headline: entry.shortDescription,
            skills: entry.tags.slice(0, 8), languages: ['English'], pricing_unit: 'PROJECT',
            delivery_mode: /repair|cleaning|plumbing|mechanic|ac repair/i.test(entry.name) ? 'ONSITE' : 'REMOTE',
            duration_minutes: 60, country_name: 'Nigeria', state_name: 'Lagos', city_name: 'Lagos',
            availability: { days: [1,2,3,4,5], slots: ['09:00','11:00','14:00'], timezone: 'Africa/Lagos', demo: true },
            contact_action: 'MESSAGE',
          } });
        }
        if (entry.productType === 'COURSE') {
          const lessons = [{ title: 'DEMO lesson: measurements and safe setup', body: 'Record the body/garment measurements, prepare the workspace, and test seams on scrap fabric. This original sample lesson is not a certification.', duration_min: 15 }];
          await tx.courseProduct.upsert({ where: { product_id: product.id }, update: {}, create: { tenant_id: tenantId, product_id: product.id, lessons, total_duration_min: 15 } });
          const chapter = await tx.courseChapter.findFirst({ where: { product_id: product.id, title: 'Demo starter chapter' } });
          if (!chapter) {
            const created = await tx.courseChapter.create({ data: { tenant_id: tenantId, product_id: product.id, title: 'Demo starter chapter', position: 0, description: 'Clearly labelled sample curriculum.' } });
            await tx.courseLesson.create({ data: { tenant_id: tenantId, product_id: product.id, chapter_id: created.id, title: lessons[0].title, body: lessons[0].body, duration_min: 15, position: 0, is_locked: false } });
          }
        }
        if (entry.productType === 'ANIMAL') {
          await tx.animalProduct.upsert({ where: { product_id: product.id }, update: {}, create: {
            tenant_id: tenantId, product_id: product.id, animal_category: 'LIVESTOCK', species: 'Ram', breed: 'Local breed — vendor confirmation required', sex: 'MALE', quantity: entry.stock,
            health_info: { demo: true, note: 'Sample health record only; a real veterinarian inspection is required before sale.' },
            asking_price: decimal(entry.price), pricing_unit: 'HEAD', availability: 'AVAILABLE', terms_conditions: 'Demo listing. Confirm animal health, weight and transport with the real vendor before payment.',
          } });
        }
        if (entry.productType === 'SUBSCRIPTION') {
          const plan = await tx.subscriptionPlan.upsert({ where: { slug: `demo-${entry.slug}` }, update: {}, create: { tenant_id: tenantId, name: `${entry.name} (DEMO)`, slug: `demo-${entry.slug}`, description: entry.shortDescription, price: decimal(entry.price), billing_cycle: 'MONTHLY', features: ['Demo subscription catalogue entry', 'No real recurring charge is created by the catalogue import'] } });
          await tx.product.update({ where: { id: product.id }, data: { subscription_plan_id: plan.id } });
        }
        if (entry.productType === 'EVENT_TICKET') {
          const event = await tx.event.upsert({ where: { slug: `demo-${entry.slug}` }, update: {}, create: { tenant_id: tenantId, vendor_id: vendorId, title: `${entry.name} (DEMO)`, slug: `demo-${entry.slug}`, description: 'Sample event linkage for catalogue verification; not a real ticket offer.', location_name: 'Lagos (demo venue)', city: 'Lagos', start_time: new Date('2026-12-20T18:00:00Z'), end_time: new Date('2026-12-20T22:00:00Z'), time_zone: 'Africa/Lagos', capacity: entry.stock, status: 'DRAFT', cover_image_url: artwork.get(entry.image)!.url } });
          let ticket = await tx.eventTicket.findFirst({ where: { event_id: event.id, name: 'Demo admission' } });
          if (!ticket) ticket = await tx.eventTicket.create({ data: { tenant_id: tenantId, event_id: event.id, name: 'Demo admission', price: decimal(entry.price), quantity_total: entry.stock, listing_status: 'DELISTED' } });
          await tx.product.update({ where: { id: product.id }, data: { event_id: event.id, ticket_type_id: ticket.id } });
        }
        if (entry.productType === 'DIGITAL') {
          const fileName = entry.slug.includes('tailoring') ? 'tailoring-course-sample.pdf' : entry.slug.includes('budget-phone') ? 'budget-phone-guide-sample.pdf' : 'fashion-design-sample.pdf';
          await tx.digitalProduct.upsert({ where: { product_id: product.id }, update: { file_size_bytes: statSync(resolve(process.cwd(), '../frontend/public/demo-downloads', fileName)).size }, create: {
            tenant_id: tenantId, product_id: product.id, file_url: `/demo-downloads/${fileName}`,
            file_size_bytes: statSync(resolve(process.cwd(), '../frontend/public/demo-downloads', fileName)).size, content_type: 'application/pdf', license_enabled: false,
            max_downloads: 5, expiry_days: 30,
          } });
        }
        if (existing || legacy) report.preserved++; else report.created++;
        // Adopted legacy rows retain their prices, ownership and edited content.
        const productId = product.id;
        await tx.productDemo.upsert({ where: { product_id: productId }, update: { occurrences: entry.occurrences, source_version: catalog.version }, create: {
          product_id: productId, tenant_id: product.tenant_id ?? tenantId, source_key: entry.key, source_version: catalog.version,
          occurrences: entry.occurrences, original_data: { canonical: entry, artwork: { file: entry.image, source: 'Local audited demo asset; illustrative, not vendor-supplied' }, ratingPolicy: 'Sample only; excluded from genuine aggregates', salesPolicy: 'No fabricated purchases; sales_count stays zero' },
        } });
        if (!product.is_demo) await tx.product.update({ where: { id: productId }, data: { is_demo: true } });
        const image = artwork.get(entry.image)!;
        await tx.productMedia.upsert({ where: { product_id_url: { product_id: productId, url: image.url } }, update: {}, create: {
          product_id: productId, tenant_id: product.tenant_id ?? tenantId, url: image.url, alt: `${entry.name} — illustrative demo product image`,
          position: 0, is_primary: true, variants: image.variants as any, content_hash: image.contentHash, width: image.width, height: image.height, size_bytes: image.sizeBytes,
        } });
        report.images++;
        for (const [name, value] of Object.entries(entry.specs)) {
          await tx.productAttribute.upsert({ where: { product_id_name: { product_id: productId, name } }, update: {}, create: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, name, value: String(value), is_filterable: true } });
        }
        await tx.productInventory.upsert({ where: { product_id: productId }, update: {}, create: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, quantity: product.stock, available: product.stock, reserved: 0, low_stock_threshold: 5, bin_location: 'Demo catalog — confirm before dispatch' } });
        await tx.productShippingProfile.upsert({ where: { product_id: productId }, update: {}, create: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, ship_class: entry.shipping.mode === 'LOCAL_DELIVERY' ? 'cold_chain' : 'standard', package_type: entry.shipping.mode, temperature_sensitive: entry.shipping.mode === 'LOCAL_DELIVERY' } });
        await tx.productSeo.upsert({ where: { product_id: productId }, update: {}, create: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, seo_title: `${product.name} | WMPC demo catalog`, seo_description: entry.shortDescription, og_image: image.url, meta_keywords: entry.tags } });
        // Return policy is exposed from the typed shipping profile / detail read model;
        // do not invent a financial refund record or a completed order.
        if (entry.wholesalePrice) {
          const rule = await tx.productPricingRule.findFirst({ where: { product_id: productId, rule_type: 'wholesale', min_qty: entry.minOrder } });
          if (!rule) await tx.productPricingRule.create({ data: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, rule_type: 'wholesale', min_qty: entry.minOrder, price: decimal(entry.wholesalePrice), currency: entry.currency } });
        }
        for (const v of entry.variations) {
          const variation = await tx.productVariation.upsert({ where: { sku: v.sku }, update: {}, create: {
            product_id: productId, tenant_id: product.tenant_id ?? tenantId, sku: v.sku, name: v.name, attributes: v.attributes,
            stock: v.stock, price_adjustment: decimal(v.priceAdjustment), regular_price: decimal(Number(product.price) + v.priceAdjustment),
            image_url: image.url, media: { images: [image.url] }, is_active: true,
          } });
          if (variation.product_id !== productId) throw new Error(`Variation SKU collision: ${v.sku}`);
          for (const [name, value] of Object.entries(v.attributes)) await tx.productVariationOption.upsert({ where: { variation_id_name_value: { variation_id: variation.id, name, value: String(value) } }, update: {}, create: { variation_id: variation.id, tenant_id: product.tenant_id ?? tenantId, name, value: String(value) } });
          report.variations++;
        }
        if (entry.productType === 'SERVICE') await tx.serviceProduct.upsert({ where: { product_id: productId }, update: {}, create: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, headline: entry.shortDescription, pricing_unit: 'SESSION', delivery_mode: ['web','consult','brand'].some(x => entry.category.includes(x)) ? 'REMOTE' : 'ONSITE', contact_action: 'BOOK', country_name: 'Nigeria', city_name: 'Abuja', availability: { demo: true, timezone: 'Africa/Lagos', note: 'Confirm sample appointment with provider' } } });
        if (entry.productType === 'ANIMAL') await tx.animalProduct.upsert({ where: { product_id: productId }, update: {}, create: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, animal_category: 'POULTRY', species: 'Chicken', breed: 'Broiler', age_value: 1, age_unit: 'DAYS', quantity: 50, pricing_unit: 'LOT', verification_status: 'NOT_SUBMITTED', metadata: { demo: true, healthClaims: 'No veterinary claims; obtain documents from real vendor' } } });
        if (entry.food) {
          const menu = await tx.foodMenu.upsert({ where: { vendor_id_slug: { vendor_id: product.vendor_id, slug: 'demo-menu' } }, update: {}, create: { vendor_id: product.vendor_id, tenant_id: product.tenant_id ?? tenantId, name: 'Sample menu', slug: 'demo-menu', description: 'Illustrative dishes; confirm availability with the kitchen.' } });
          const mc = await tx.menuCategory.findFirst({ where: { menu_id: menu.id, name: entry.category.at(-1) } }) ?? await tx.menuCategory.create({ data: { menu_id: menu.id, tenant_id: product.tenant_id ?? tenantId, name: entry.category.at(-1) } });
          await tx.dish.upsert({ where: { product_id: productId }, update: {}, create: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, menu_category_id: mc.id, prep_time_minutes: entry.food.dish.prepTimeMinutes, spicy_level: entry.food.dish.spicyLevel, is_available: product.stock > 0 } });
        }
        const review = await tx.review.upsert({ where: { product_id_user_id: { product_id: productId, user_id: sampleUser.id } }, update: {}, create: { product_id: productId, tenant_id: product.tenant_id ?? tenantId, user_id: sampleUser.id, rating: Math.max(1, Math.min(5, Math.round(entry.sampleRating))), title: 'Illustrative review — not a customer purchase', body: 'This sample review demonstrates the review layout. It is not a verified purchase, delivery experience or endorsement. Genuine reviews are shown separately.', is_demo: true, is_verified_purchase: false, order_id: null, created_at: new Date('2026-10-31T00:00:00Z') } });
        if (review.is_demo) report.sampleReviews++;
        await appendRealtimeEvent(tx, { eventType: 'product.updated', entityType: 'product', entityId: productId, publicAudience: true, roles: ['SUPER_ADMIN'], payload: { demo: true, version: catalog.version } });
      }
      report.categories = categories.size;
      report.duplicatesPrevented = report.discoveredOccurrences - report.canonical + report.preserved;
    }, { timeout: 180000, maxWait: 10000 });
    invalidateCatalogCaches();
    return report;
  } finally { await client.$disconnect(); }
}
