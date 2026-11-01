import { expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import {
  UNVERIFIED_INFORMATION,
  answerVerifiedFact,
  resolvePublishedProduct,
} from '../src/services/marketplaceFactKnowledge.service.js';

/**
 * DB-harness proof for Phase 1 of docs/AI_KNOWLEDGE_SYSTEM.md.
 *
 * The offline suite (aiKnowledgeFacts.test.ts) proves the answer CONTRACT. These
 * cases prove the part that only PostgreSQL can: that the layer reads the LIVE
 * row on every request, so a price edit, a stock edit or an unpublish is
 * reflected — or refused — on the very next question, with no retraining step.
 *
 * Skipped (never faked) unless the harness is enabled:
 *   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npx vitest run tests/aiKnowledgeFactsDb.test.ts
 *
 * Acceptance coverage: #4 (new product findable), #5 (price change), #6 (stock
 * change), #7 (vendor information), #10 (unpublished product no longer
 * recommended), #13 (nothing invented when no record exists).
 */
const prisma = tenantPrisma();
const tag = `ai-facts-${uniq()}`;
let tenant: number;
let vendorUser: number;
let category: number;
let subcategory: number;
let product: number;
let reviewerUser: number;
const reviewIds: number[] = [];

const PRODUCT_NAME = `${tag} Hoverboard Pro`;

describeDb('website AI — verified marketplace facts come from the live database', () => {
  beforeAllDb(async () => {
    const tenantRow = await prisma.tenant.create({ data: { name: `${tag}-tenant`, slug: `${tag}-tenant` } } as never);
    tenant = (tenantRow as { id: number }).id;

    const vendorRole = await prisma.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
    vendorUser = (await prisma.user.create({
      data: {
        tenant_id: tenant,
        email: `${tag}-vendor@example.test`,
        password_hash: 'not-a-login-hash',
        first_name: 'Ada',
        last_name: 'Vendor',
        role_id: vendorRole.id,
        account_status: 'ACTIVE',
      } as never,
    })).id;
    await prisma.vendorProfile.create({
      data: {
        tenant_id: tenant,
        user_id: vendorUser,
        business_name: `${tag} Gadgets Ltd`,
        what_are_you_selling: 'electronics',
        is_verified: true,
      } as never,
    });

    category = (await prisma.productCategory.create({
      data: { tenant_id: tenant, name: `${tag} Electronics`, slug: `${tag}-electronics`, parent_id: null } as never,
    })).id;
    subcategory = (await prisma.productCategory.create({
      data: { tenant_id: tenant, name: `${tag} Personal Transport`, slug: `${tag}-personal-transport`, parent_id: category } as never,
    })).id;

    product = (await prisma.product.create({
      data: {
        tenant_id: tenant,
        vendor_id: vendorUser,
        category_id: subcategory,
        name: PRODUCT_NAME,
        slug: `${tag}-hoverboard-pro`,
        description: 'A test listing created by the AI knowledge suite.',
        price: 250_000,
        currency: 'NGN',
        stock: 7,
        status: 'ACTIVE',
      } as never,
    })).id;
  }, 60_000);

  // CLEANUP SAFETY: Prisma DROPS `undefined` from a where clause, so
  // `deleteMany({ where: { id: someUndefinedVariable } })` is silently
  // `deleteMany({})` and empties the whole table. Every delete below is either
  // skipped or filtered through `in: [...]` of known ids.
  afterAllDb(async () => {
    const reviewIdsKnown = reviewIds.filter((id): id is number => Number.isInteger(id));
    if (reviewIdsKnown.length) await prisma.review.deleteMany({ where: { id: { in: reviewIdsKnown } } });
    if (Number.isInteger(reviewerUser)) await prisma.user.deleteMany({ where: { id: { in: [reviewerUser] } } });
    const productIds = [product].filter((id): id is number => Number.isInteger(id));
    if (productIds.length) await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    const categoryIds = [subcategory, category].filter((id): id is number => Number.isInteger(id));
    if (categoryIds.length) await prisma.productCategory.deleteMany({ where: { id: { in: categoryIds } } });
    const userIds = [vendorUser].filter((id): id is number => Number.isInteger(id));
    if (userIds.length) {
      await prisma.vendorProfile.deleteMany({ where: { user_id: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    const tenantIds = [tenant].filter((id): id is number => Number.isInteger(id));
    if (tenantIds.length) await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
  }, 60_000);

  itDb('resolves the published listing named in the question', async () => {
    const facts = await resolvePublishedProduct(`What is the price of the ${PRODUCT_NAME}?`);
    expect(facts?.id).toBe(product);
    expect(facts?.name).toBe(PRODUCT_NAME);
    expect(facts?.vendorName).toBe(`${tag} Gadgets Ltd`);
    expect(facts?.vendorVerified).toBe(true);
  }, 30_000);

  itDb('returns the current price, and the NEW price immediately after an edit (#5)', async () => {
    const first = await answerVerifiedFact(`What is the price of the ${PRODUCT_NAME}?`);
    expect(first?.answer).toContain('250,000');

    await prisma.product.update({ where: { id: product }, data: { price: 199_999 } });
    const second = await answerVerifiedFact(`What is the price of the ${PRODUCT_NAME}?`);
    expect(second?.answer).toContain('199,999');
    expect(second?.answer).not.toContain('250,000');
  }, 30_000);

  itDb('reports the current stock level, and the NEW level after an edit (#6)', async () => {
    const inStock = await answerVerifiedFact(`Is the ${PRODUCT_NAME} in stock?`);
    expect(inStock?.answer).toMatch(/in stock/i);

    await prisma.product.update({ where: { id: product }, data: { stock: 0, status: 'OUT_OF_STOCK' } });
    const outOfStock = await answerVerifiedFact(`Is the ${PRODUCT_NAME} in stock?`);
    expect(outOfStock?.answer).toContain('out of stock');
  }, 30_000);

  itDb('names the real vendor and the full category path (#3, #7)', async () => {
    await prisma.product.update({ where: { id: product }, data: { stock: 5, status: 'ACTIVE' } });

    const vendorAnswer = await answerVerifiedFact(`Which vendor sells the ${PRODUCT_NAME}?`);
    expect(vendorAnswer?.answer).toContain(`${tag} Gadgets Ltd`);

    const categoryAnswer = await answerVerifiedFact(`Which subcategory is the ${PRODUCT_NAME} in?`);
    expect(categoryAnswer?.answer).toContain(`${tag} Electronics`);
    expect(categoryAnswer?.answer).toContain(`${tag} Personal Transport`);
  }, 30_000);

  itDb('answers review questions from published reviews, and never invents a rating', async () => {
    await prisma.product.update({ where: { id: product }, data: { stock: 5, status: 'ACTIVE' } });

    // No reviews yet: a verified absence, not an invented rating.
    const empty = await answerVerifiedFact(`What do reviews say about the ${PRODUCT_NAME}?`);
    expect(empty?.answer).toContain('no published reviews yet');
    expect(empty?.answer).not.toMatch(/rated \d/);

    const reviewerRole = await prisma.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    const reviewer = await prisma.user.create({
      data: {
        tenant_id: tenant,
        email: `${tag}-reviewer@example.test`,
        password_hash: 'not-a-login-hash',
        first_name: 'Bola',
        last_name: 'Reviewer',
        role_id: reviewerRole.id,
        account_status: 'ACTIVE',
      } as never,
    });
    reviewerUser = reviewer.id;

    const review = await prisma.review.create({
      data: {
        tenant_id: tenant,
        product_id: product,
        user_id: reviewer.id,
        rating: 4,
        title: 'Solid build',
        body: 'Battery lasts a full working day and the stand is sturdy.',
        status: 'PUBLISHED',
      } as never,
    });
    reviewIds.push(review.id);

    const answered = await answerVerifiedFact(`What do reviews say about the ${PRODUCT_NAME}?`);
    expect(answered?.answer).toContain('4 out of 5');
    expect(answered?.answer).toContain('Battery lasts a full working day');
    // Reviewer identity is never exposed.
    expect(answered?.answer).not.toContain('Bola');
    expect(answered?.answer).not.toContain(`${tag}-reviewer@example.test`);

    // A hidden review must drop out of the count immediately.
    await prisma.review.update({ where: { id: review.id }, data: { status: 'HIDDEN' } });
    const afterHide = await answerVerifiedFact(`What do reviews say about the ${PRODUCT_NAME}?`);
    expect(afterHide?.answer).toContain('no published reviews yet');
  }, 30_000);

  itDb('stops recommending a listing the moment it is unpublished (#10)', async () => {
    await prisma.product.update({ where: { id: product }, data: { status: 'DRAFT' } });

    expect(await resolvePublishedProduct(PRODUCT_NAME)).toBeUndefined();
    const answer = await answerVerifiedFact(`What is the price of the ${PRODUCT_NAME}?`);
    // Either the layer declines (the discovery pipeline then answers) or it says
    // plainly that no published record matches. It must NEVER state a price.
    if (answer) {
      expect(answer.answer).not.toContain('199,999');
      expect(answer.answer).not.toContain('₦');
    }

    await prisma.product.update({ where: { id: product }, data: { status: 'ACTIVE' } });
  }, 30_000);

  itDb('invents nothing when no record matches (#13)', async () => {
    // The fact layer declines (returns undefined) so the discovery pipeline
    // answers — and it answers with no record rather than a plausible one.
    const answer = await answerVerifiedFact(`Is the ${tag} Quantum Teleporter in stock?`);
    expect(answer).toBeUndefined();

    const search = await resolvePublishedProduct(`${tag} Quantum Teleporter`);
    expect(search).toBeUndefined();
  }, 30_000);

  itDb('never exposes a vendor user account or private fields', async () => {
    const answer = await answerVerifiedFact(`Which vendor sells the ${PRODUCT_NAME}?`);
    const text = JSON.stringify(answer ?? {});
    expect(text).not.toContain(`${tag}-vendor@example.test`);
    expect(text).not.toContain('password');
    expect(answer?.answer).toContain(`${tag} Gadgets Ltd`);
  }, 30_000);
});
