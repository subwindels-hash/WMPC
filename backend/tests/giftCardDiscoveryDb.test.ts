import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { publicAssistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { searchDiscovery } from '../src/services/discovery.service.js';
import { searchUnified } from '../src/services/search.service.js';
import { searchPublicCatalogueSources } from '../src/services/catalogueSources.service.js';
import { understand } from '../src/services/assistantConversation.js';

const db = tenantPrisma(), tag = `catalogue-${uniq()}`;
let vendor: number, category: number, parent: number, brand: number, product: number, course: number;
const ids: number[] = [];

describeDb('gift card and polymorphic catalogue discovery against real PostgreSQL', () => {
  beforeAllDb(async () => {
    const role = await db.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
    vendor = (await db.user.create({ data: { tenant_id: 1, email: `${tag}@example.test`, password_hash: 'no-login', first_name: 'Catalogue', last_name: 'Fixture', role_id: role.id, account_status: 'ACTIVE', email_verified: true } })).id;
    await db.vendorProfile.create({ data: { tenant_id: 1, user_id: vendor, business_name: `${tag} Store`, vendor_type: 'GENERAL', what_are_you_selling: 'Published catalogue fixtures' } });
    parent = (await db.productCategory.create({ data: { tenant_id: 1, name: `${tag} Appliances`, slug: `${tag}-parent` } })).id;
    category = (await db.productCategory.create({ data: { tenant_id: 1, name: `${tag} Computers`, slug: tag, parent_id: parent } })).id;
    brand = (await db.productBrand.create({ data: { tenant_id: 1, name: `${tag} Brand`, slug: tag } })).id;
    for (const [i, status] of ['ACTIVE', 'ACTIVE', 'DRAFT', 'ARCHIVED'].entries()) {
      const row = await db.product.create({ data: { tenant_id: 1, vendor_id: vendor, category_id: category, brand_id: brand, name: i === 0 ? `${tag} Portable Computer` : `${tag} item ${i}`, slug: `${tag}-${i}`, price: 42000 + i * 1000, currency: 'NGN', status: status as 'ACTIVE' | 'DRAFT' | 'ARCHIVED', stock: 5, product_type: i === 1 ? 'COURSE' : 'PHYSICAL', images: ['/brand/wmpc-ai-agent.png'] } });
      ids.push(row.id);
    }
    [product, course] = ids;
    await db.courseProduct.create({ data: { tenant_id: 1, product_id: course } });
    await db.searchSynonym.create({ data: { tenant_id: 1, term: `${tag}alias`, synonyms: [tag], is_active: true } });
  });
  afterAllDb(async () => {
    await db.searchSynonym.deleteMany({ where: { term: `${tag}alias` } });
    await db.product.deleteMany({ where: { id: { in: ids } } });
    await db.productBrand.deleteMany({ where: { id: brand } });
    await db.productCategory.deleteMany({ where: { id: { in: [category, parent] } } });
    await db.vendorProfile.deleteMany({ where: { user_id: vendor } });
    await db.user.deleteMany({ where: { id: vendor } });
  });
  itDb('reads the migration-populated specialized catalogue without provisioning duplicate Product rows', async () => {
    const before = await db.product.count();
    const result = await publicAssistantTurn('I want WMPC gift card.');
    expect(result.intent).toBe('gift_card_buy');
    expect(result.answer).toMatch(/Which currency|Which denomination|configured gift-card/);
    expect(result.groups.products.length).toBeGreaterThan(0);
    expect(await db.product.count()).toBe(before);
    expect(result.grounding.source).toBe('catalogue.gift_cards');
  });
  itDb('all gift cards and synonyms use the same specialized source', async () => {
    for (const text of ['Show me all WMPC gift cards.', 'I want to purchase a gift card.', 'Show gift vouchers', 'Digital gift card', 'Gift certificate', 'I want a voucher', 'Where can I buy a WMPC gift card?']) {
      const result = await publicAssistantTurn(text);
      expect(result.groups.products.length, text).toBeGreaterThan(0);
      expect(result.groups.products.every(row => row.source === 'gift_card_denominations')).toBe(true);
    }
  });
  itDb('does not replace an unsupported gift-card brand with WMPC offers', async () => {
    const result = await publicAssistantTurn('I want an Amazon gift card');
    expect(result.groups.products).toEqual([]);
  });
  itDb('NGN 50,000 is an exact denomination, not a converted or invented price', async () => {
    const actual = await db.giftCardDenomination.findFirst({ where: { currency: 'NGN', face_value: 50000, is_active: true, product: { is_active: true } } });
    const result = await publicAssistantTurn('I want a ₦50,000 gift card.');
    if (!result.groups.products.length) {
      expect(result.answer).toContain('does not mean WMPC has no gift-card feature');
      expect(!actual || actual.derivation === 'LEGACY_SEED').toBe(true);
      return;
    }
    expect(actual).not.toBeNull();
    expect(result.groups.products).toHaveLength(1);
    expect(result.groups.products[0]).toMatchObject({ id: actual!.id, price: 50000, denomination: 50000, currency: 'NGN', priceUnit: 'face value', availabilityStatus: 'CONFIGURED_OFFER', image: `/api/v1/gift-cards/store/designs/${actual!.id}/front.png` });
    expect(result.groups.products[0].url).toContain(`denominationId=${actual!.id}`);
    expect(result.answer).toContain('not final checkout totals');
  });
  itDb('currency and denomination follow-ups retain the gift-card source', async () => {
    const first = await publicAssistantTurn('USD', ['I want WMPC gift card']);
    expect(first.answer).toContain('Which denomination');
    const selected = await publicAssistantTurn('5', ['I want WMPC gift card', 'USD']);
    expect(selected.groups.products).toHaveLength(1);
    expect(selected.groups.products[0]).toMatchObject({ currency: 'USD', denomination: 5 });
    expect(understand('Find shoes', understand('I want gift card').state).state?.productType).toBeUndefined();
  });
  itDb('missing denominations are not evidence that the gift-card feature is missing', async () => {
    const result = await publicAssistantTurn('I want a NGN 12345 gift card');
    expect(result.groups.products).toEqual([]);
    expect(result.answer).toContain('does not mean WMPC has no gift-card feature');
    expect(result.actions.some(action => action.url === '/gift-cards')).toBe(true);
  });
  itDb('help comes from published documentation, not fake product results', async () => {
    for (const text of ['How do WMPC gift cards work?', 'Can I send a gift card to someone?']) {
      const result = await publicAssistantTurn(text);
      expect(result.grounding.source).toBe('public_content');
      expect(result.answer).toContain('Gift cards');
      expect(result.groups.products).toEqual([]);
    }
  });
  itDb('redemption, balance and trading are distinct authenticated workflows; no secret is requested', async () => {
    for (const [text, intent] of [['How do I redeem a WMPC gift card?', 'gift_card_redeem'], ['I want to check my gift card balance.', 'gift_card_balance'], ['I want to sell a gift card.', 'gift_card_sell'], ['I want to sell or redeem a gift card.', 'gift_card_clarify']]) {
      const result = await publicAssistantTurn(text);
      expect(result.intent).toBe(intent);
      expect(result.groups.products).toEqual([]);
      expect(result.answer).toMatch(/Sign in|Do you want/);
      expect(result.answer).toMatch(/Never/);
    }
  });
  itDb('general requests clarify missing subjects while explicit all-products requests browse', async () => {
    expect((await publicAssistantTurn('Find products.')).answer).toContain('What products');
    const result = await publicAssistantTurn('Show me all available products.');
    expect(result.groups.products.length).toBeGreaterThan(0);
  });
  itDb('finds exact names, synonyms, brand, parent category, store and specialized product type', async () => {
    for (const q of [`${tag} Portable Computer`, `${tag}alias`, `${tag} Brand`, `${tag} Appliances`, `${tag} Store`]) {
      const rows = (await searchDiscovery({ q, entityTypes: ['PRODUCT'], strictErrors: true, limit: 100 })).items;
      expect(rows.some(row => row.id === product), q).toBe(true);
      expect(rows.some(row => ids.slice(2).includes(row.id))).toBe(false);
    }
    const laptop = await publicAssistantTurn('Find laptop');
    expect(laptop.groups.products.some(row => row.id === product)).toBe(true);
    for (const q of ['course', 'courses']) {
      const rows = (await searchDiscovery({ q, entityTypes: ['PRODUCT'], productType: 'COURSE', strictErrors: true })).items;
      expect(rows.some(row => row.id === course)).toBe(true);
      expect((await searchUnified({ q })).products.some(row => row.id === course)).toBe(true);
    }
  });
  itDb('exact product names survive more than 300 higher-popularity candidates', async () => {
    const prefix = `${tag}-pool-`;
    try {
      await db.product.createMany({ data: Array.from({ length: 301 }, (_, i) => ({ tenant_id: 1, vendor_id: vendor, category_id: category, name: `${tag} Portable Computer extra ${i}`, slug: `${prefix}${i}`, price: 50000, stock: 5, status: 'ACTIVE' as const, sales_count: 1000 })) });
      const result = await searchDiscovery({ q: `${tag} Portable Computer`, entityTypes: ['PRODUCT'], strictErrors: true });
      expect(result.items.some(row => row.id === product)).toBe(true);
    } finally { await db.product.deleteMany({ where: { slug: { startsWith: prefix } } }); }
  });
  itDb('does not publish a suspended vendor’s otherwise active products', async () => {
    try {
      await db.user.update({ where: { id: vendor }, data: { account_status: 'SUSPENDED' } });
      expect((await searchDiscovery({ q: tag, entityTypes: ['PRODUCT'], strictErrors: true })).items).toEqual([]);
    } finally { await db.user.update({ where: { id: vendor }, data: { account_status: 'ACTIVE' } }); }
  });
  itDb('price ranges are enforced on actual rows in the database', async () => {
    const result = await searchDiscovery({ q: tag, entityTypes: ['PRODUCT'], maxPrice: 42500, strictErrors: true });
    expect(result.items.some(row => row.id === product)).toBe(true);
    expect(result.items.some(row => row.id === course)).toBe(false);
    expect(result.items.every(row => Number(row.price) <= 42500)).toBe(true);
  });
  itDb('website unified search uses the same source and never returns issued-card secrets', async () => {
    const result = await searchUnified({ q: 'WMPC gift voucher', entityType: 'product', currency: 'USD', denomination: 5 });
    expect(result.catalogueOffers).toHaveLength(1);
    const json = JSON.stringify(result.catalogueOffers);
    expect(json).not.toMatch(/pin|security_code|code_hash|encrypted|recipient_email|balance|card_number/i);
    expect(result.catalogueOffers[0].sourceKey).toMatch(/^gift-card-denomination:/);
  });
  itDb('specialized offers paginate without repeating previous offers', async () => {
    const a = await searchUnified({ q: 'gift card', page: 1, limit: 3 });
    const b = await searchUnified({ q: 'gift card', page: 2, limit: 3 });
    expect(a.catalogueOffers).toHaveLength(3);
    expect(b.catalogueOffers).toHaveLength(3);
    expect(b.catalogueOffers.some(row => a.catalogueOffers.some(first => first.sourceKey === row.sourceKey))).toBe(false);
    expect(a.meta.catalogueOffers.total).toBeGreaterThan(6);
  });
  itDb('available products excludes out-of-stock physical rows without discarding configured digital offers', async () => {
    try {
      await db.product.update({ where: { id: product }, data: { stock: 0 } });
      const result = await searchDiscovery({ q: tag, entityTypes: ['PRODUCT'], availableOnly: true, strictErrors: true });
      expect(result.items.some(row => row.id === product)).toBe(false);
      expect(result.items.some(row => row.id === course)).toBe(true);
    } finally { await db.product.update({ where: { id: product }, data: { stock: 5 } }); }
  });
  itDb('disabled denomination, product and purchase regions fail closed', async () => {
    const offer = await db.giftCardDenomination.findFirstOrThrow({ where: { currency: 'USD', face_value: 5, is_active: true } });
    try {
      await db.giftCardDenomination.update({ where: { id: offer.id }, data: { is_active: false } });
      expect(await searchPublicCatalogueSources({ q: 'gift card', currency: 'USD', denomination: 5 })).toEqual([]);
    } finally { await db.giftCardDenomination.update({ where: { id: offer.id }, data: { is_active: true } }); }
    const region = await db.giftCardRegion.findUniqueOrThrow({ where: { country_code: 'NG' } });
    try {
      await db.giftCardRegion.update({ where: { id: region.id }, data: { purchase_enabled: false } });
      expect(await searchPublicCatalogueSources({ q: 'gift card', country: 'NG', currency: 'NGN' })).toEqual([]);
    } finally { await db.giftCardRegion.update({ where: { id: region.id }, data: { purchase_enabled: region.purchase_enabled } }); }
    const parent = await db.giftCardProduct.findUniqueOrThrow({ where: { id: offer.product_id } });
    try {
      await db.giftCardProduct.update({ where: { id: parent.id }, data: { is_active: false } });
      expect(await searchPublicCatalogueSources({ q: 'gift card' })).toEqual([]);
    } finally { await db.giftCardProduct.update({ where: { id: parent.id }, data: { is_active: parent.is_active } }); }
  });
});
