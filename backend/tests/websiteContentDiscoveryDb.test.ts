import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq, TEST_TENANT_CONTEXT } from './dbGate.js';
import { runWithTenantContext } from '../src/config/database.js';
import { publicAssistantTurn, assistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import {
  clearWebsiteIndexStateForTest,
  getWebsiteIndexingFailures,
  getWebsiteIndexingStatus,
  reindexAllWebsiteContent,
  retryFailedWebsiteIndexOps,
  runWebsiteContentSyncSweep,
  setWebsiteIndexWriteInterceptorForTest,
  syncDueScheduledContent,
  syncWebsiteContentEntity,
} from '../src/services/websiteContentIndex.service.js';
import * as blogService from '../src/services/blog.service.js';
import * as pageBuilderService from '../src/services/pageBuilder.service.js';

const db = tenantPrisma();
const tag = `webdisc-${uniq()}`;
const cleanKey = tag.replace(/[^a-z0-9]/gi, '');

let customerId: number;
let vendorId: number;
let adminId: number;
let superAdminId: number;
let parentCategoryId: number;
let subCategoryAId: number;
let subCategoryBId: number;
let blogCatId: number;
let laptopProductId: number;
let cmsPageId: number;
let draftPageId: number;
let landingPageId: number;
let builderDocId: number;
let publishedPostOldId: number;
let publishedPostLatestId: number;
let draftPostId: number;
let scheduledPostId: number;
let helpArticleId: number;
let forumCatPublicId: number;
let paidCommunityProductId: number;
let forumTopicPublicId: number;
const createdUsers: number[] = [];

describeDb('Website Content Discovery, Indexing, RBAC & Multi-Turn Orchestration (Real PostgreSQL — All 16 Required Areas)', () => {
  beforeAllDb(async () => {
    const [customerRole, vendorRole, adminRole, superAdminRole] = await Promise.all([
      db.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } }),
      db.role.findUniqueOrThrow({ where: { name: 'VENDOR' } }),
      db.role.findUniqueOrThrow({ where: { name: 'ADMIN' } }),
      db.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } }),
    ]);

    const rolesToCreate = [
      { role: customerRole, first: 'Ada', last: 'Buyer' },
      { role: vendorRole, first: 'Chinedu', last: 'Merchant' },
      { role: adminRole, first: 'Ngozi', last: 'Moderator' },
      { role: superAdminRole, first: 'Tunde', last: 'PlatformRoot' },
    ];
    for (const [idx, entry] of rolesToCreate.entries()) {
      const u = await db.user.create({
        data: {
          tenant_id: 1,
          email: `${tag}-${idx}@example.test`,
          password_hash: 'not-a-login-hash',
          first_name: entry.first,
          last_name: entry.last,
          role_id: entry.role.id,
          account_status: 'ACTIVE',
        },
      });
      createdUsers.push(u.id);
    }
    [customerId, vendorId, adminId, superAdminId] = createdUsers;

    await db.vendorProfile.create({
      data: {
        tenant_id: 1,
        user_id: vendorId,
        business_name: `${tag} Horizon Laptops`,
        what_are_you_selling: 'Business laptops and accessories',
        vendor_type: 'GENERAL',
        is_verified: true,
      },
    });

    // Category + Subcategory hierarchy
    const parentCat = await db.productCategory.create({
      data: {
        tenant_id: 1,
        name: `${tag} Apparel Hub`,
        slug: `${tag}-apparel-hub`,
        is_active: true,
      },
    });
    parentCategoryId = parentCat.id;

    const subCatA = await db.productCategory.create({
      data: {
        tenant_id: 1,
        name: `${tag} Tailored Blazers`,
        slug: `${tag}-tailored-blazers`,
        parent_id: parentCategoryId,
        is_active: true,
      },
    });
    subCategoryAId = subCatA.id;

    const subCatB = await db.productCategory.create({
      data: {
        tenant_id: 1,
        name: `${tag} Handcrafted Loafers`,
        slug: `${tag}-handcrafted-loafers`,
        parent_id: parentCategoryId,
        is_active: true,
      },
    });
    subCategoryBId = subCatB.id;

    // Inactive category (must NEVER surface)
    await db.productCategory.create({
      data: {
        tenant_id: 1,
        name: `${tag} Retired Hidden Category`,
        slug: `${tag}-retired-hidden`,
        parent_id: parentCategoryId,
        is_active: false,
      },
    });

    // Real Product for combined product + content queries
    const laptop = await db.product.create({
      data: {
        tenant_id: 1,
        vendor_id: vendorId,
        category_id: parentCategoryId,
        name: `ZenithBook Pro 14 Laptop ${tag}`,
        slug: `${tag}-zenithbook-pro-14`,
        description: 'Lightweight NVMe business notebook with 16GB RAM.',
        price: 410000,
        stock: 6,
        status: 'ACTIVE',
        product_type: 'PHYSICAL',
        images: ['/brand/wmpc-ai-agent.png'],
      },
    });
    laptopProductId = laptop.id;

    // CMS Page + Draft Page + LandingPage + BuilderDocument (draft_tree vs published_tree)
    const cmsPage = await db.page.create({
      data: {
        tenant_id: 1,
        slug: `${tag}-merchant-assurance-charter`,
        title: `${tag} Merchant Assurance Charter`,
        status: 'PUBLISHED',
        blocks: {
          create: {
            tenant_id: 1,
            type: 'TEXT',
            position: 0,
            config: {
              heading: 'Escrow Milestone Protection',
              body: 'Official WMPC charter governing escrow milestones and buyer protection. Funds remain safeguarded in escrow until delivery confirmation is recorded.',
            },
          },
        },
      },
    });
    cmsPageId = cmsPage.id;

    const draftPg = await db.page.create({
      data: {
        tenant_id: 1,
        slug: `${tag}-secret-unpublished-roadmap`,
        title: `${tag} Secret Unpublished Roadmap`,
        status: 'DRAFT',
        blocks: {
          create: {
            tenant_id: 1,
            type: 'TEXT',
            position: 0,
            config: { body: 'Confidential internal draft body token confidentialdraft991.' },
          },
        },
      },
    });
    draftPageId = draftPg.id;

    const lp = await db.landingPage.create({
      data: {
        tenant_id: 1,
        slug: `${tag}-diaspora-gifting-showcase`,
        title: `${tag} Diaspora Gifting Showcase`,
        status: 'PUBLISHED',
        blocks: [{ type: 'hero', config: { title: 'Cross-border gifting', text: 'Send verified marketplace gifts across Nigeria.' }, position: 0 }],
      },
    });
    landingPageId = lp.id;

    const bdoc = await db.builderDocument.create({
      data: {
        tenant_id: 1,
        slug: `${tag}-artisan-collective-page`,
        title: `${tag} Artisan Collective Page`,
        kind: 'PAGE',
        status: 'PUBLISHED',
        is_template: false,
        published_at: new Date('2026-09-10T10:00:00.000Z'),
        draft_tree: { text: 'UNRELEASED_DRAFT_TREE_SECRET_TOKEN_8821' },
        published_tree: { text: 'Published showcase celebrating Nigerian textile and ceramic artisans.' },
      },
    });
    builderDocId = bdoc.id;

    // Blog Category + Published Posts (older + newer + unique body token) + Draft + Future Scheduled
    const bCat = await db.blogCategory.create({
      data: {
        tenant_id: 1,
        name: `${tag} Vendor Growth`,
        slug: `${tag}-vendor-growth`,
      },
    });
    blogCatId = bCat.id;

    const oldPost = await db.blogPost.create({
      data: {
        tenant_id: 1,
        author_id: vendorId,
        category_id: blogCatId,
        title: `Packaging Fragile Ceramics for Intercity Transit (${tag})`,
        slug: `${tag}-packaging-fragile-ceramics`,
        excerpt: 'Step-by-step cushioning rules for nationwide courier dispatch.',
        body: `# Cushioning Standards\n\nDouble-corrugated cartons prevent transit breakage. Include silica desiccant sachets and unique token bodyphrase${cleanKey}kilncraft inside every crate.`,
        tags: ['logistics', 'packaging', tag],
        status: 'PUBLISHED',
        published_at: new Date('2026-06-15T09:00:00.000Z'),
      },
    });
    publishedPostOldId = oldPost.id;

    const latestPost = await db.blogPost.create({
      data: {
        tenant_id: 1,
        author_id: superAdminId,
        category_id: blogCatId,
        title: `Choosing High-Endurance Laptops & Seller Verification (${tag})`,
        slug: `${tag}-high-endurance-laptops-verification`,
        excerpt: 'How shoppers evaluate battery cycles, NVMe storage, and verified seller badges.',
        body: `# Laptop & Seller Verification Guide\n\n**Always check** the green Verified Seller badge on WMPC before ordering a laptop. Inspect battery cycle declarations, warranty coverage, and confirmed buyer reviews. Keep checkout inside WMPC escrow so your payment stays protected until inspection.`,
        tags: ['laptops', 'verification', 'electronics', tag],
        status: 'PUBLISHED',
        published_at: new Date('2026-10-20T12:00:00.000Z'),
      },
    });
    publishedPostLatestId = latestPost.id;

    const draftPost = await db.blogPost.create({
      data: {
        tenant_id: 1,
        author_id: superAdminId,
        category_id: blogCatId,
        title: `Unreleased Draft Post ${tag}`,
        slug: `${tag}-unreleased-draft-post`,
        body: `Hidden draft content draftsecret${cleanKey}nevershow.`,
        status: 'DRAFT',
      },
    });
    draftPostId = draftPost.id;

    const schedPost = await db.blogPost.create({
      data: {
        tenant_id: 1,
        author_id: superAdminId,
        category_id: blogCatId,
        title: `Future Scheduled Post 2099 ${tag}`,
        slug: `${tag}-future-scheduled-2099`,
        body: `Future embargoed announcement futuresecret${cleanKey}2099.`,
        status: 'PUBLISHED',
        published_at: new Date('2099-05-01T00:00:00.000Z'),
      },
    });
    scheduledPostId = schedPost.id;

    const helpArt = await db.helpArticle.create({
      data: {
        tenant_id: 1,
        slug: `${tag}-seller-verification-checklist`,
        title: `Seller Verification & KYC Checklist (${tag})`,
        category: 'Selling on WMPC',
        body: 'Submit your CAC registration or government ID in the Vendor Verification portal. Reviews complete within 24 to 48 business hours.',
        is_published: true,
      },
    });
    helpArticleId = helpArt.id;

    // Public Forum Discussion vs Private PAID Community Discussion
    const fCatPub = await db.forumCategory.create({
      data: { tenant_id: 1, name: `${tag} Buyer Tips`, slug: `${tag}-buyer-tips` },
    });
    forumCatPublicId = fCatPub.id;

    const fTopicPub = await db.forumTopic.create({
      data: {
        tenant_id: 1,
        category_id: forumCatPublicId,
        author_id: customerId,
        title: `Best surge protectors for Abuja power fluctuations (${tag})`,
        slug: `${tag}-surge-protectors-abuja`,
        body: 'Community members recommend voltage stabilizers for home offices.',
      },
    });
    forumTopicPublicId = fTopicPub.id;

    const paidCommProd = await db.product.create({
      data: {
        tenant_id: 1,
        vendor_id: vendorId,
        category_id: parentCategoryId,
        name: `VIP Private Lounge ${tag}`,
        slug: `${tag}-vip-private-lounge`,
        description: 'Members-only community.',
        price: 25000,
        stock: 10,
        status: 'ACTIVE',
        product_type: 'COMMUNITY',
        images: ['/brand/wmpc-ai-agent.png'],
      },
    });
    paidCommunityProductId = paidCommProd.id;
    await db.communityProduct.create({
      data: { tenant_id: 1, product_id: paidCommunityProductId, access_type: 'PAID' },
    });
    await db.communityPost.create({
      data: {
        tenant_id: 1,
        product_id: paidCommunityProductId,
        author_id: customerId,
        title: `Private Lounge Thread ${tag}`,
        body: `Private forum secret privforum${cleanKey}hidden.`,
      },
    });
  }, 45000);

  afterAllDb(async () => {
    await db.aiCopilotMessage.deleteMany({ where: { session: { user_id: { in: createdUsers } } } });
    await db.aiCopilotSession.deleteMany({ where: { user_id: { in: createdUsers } } });
    await db.forumTopic.deleteMany({ where: { id: { in: [forumTopicPublicId].filter(Boolean) } } });
    await db.forumCategory.deleteMany({ where: { id: { in: [forumCatPublicId].filter(Boolean) } } });
    await db.helpArticle.deleteMany({ where: { id: helpArticleId } });
    await db.blogPost.deleteMany({ where: { slug: { startsWith: tag } } });
    await db.blogCategory.deleteMany({ where: { id: blogCatId } });
    await db.builderDocument.deleteMany({ where: { id: builderDocId } });
    await db.landingPage.deleteMany({ where: { id: landingPageId } });
    await db.page.deleteMany({ where: { slug: { startsWith: tag } } });
    await db.product.deleteMany({ where: { id: { in: [laptopProductId, paidCommunityProductId].filter(Boolean) } } });
    await db.productCategory.deleteMany({ where: { slug: { startsWith: tag } } });
    await db.vendorProfile.deleteMany({ where: { user_id: vendorId } });
    await db.searchIndex.deleteMany({ where: { content: { contains: tag } } });
    await db.user.deleteMany({ where: { id: { in: createdUsers } } });
    clearWebsiteIndexStateForTest();
    void cmsPageId;
    void draftPageId;
    void publishedPostOldId;
    void publishedPostLatestId;
    void draftPostId;
    void scheduledPostId;
    void subCategoryAId;
    void subCategoryBId;
  });

  // Areas (1) & (2): Exact and partial page-title searches (static + CMS + LandingPage + BuilderDocument)
  itDb('(1) & (2) discovers published static, CMS, Landing, and Builder pages by exact & partial title', async () => {
    const aboutRes = await publicAssistantTurn('Where is the About Us page?');
    expect(aboutRes.websiteIntent).toBe('find_page');
    expect(aboutRes.answer).toContain('/about');
    expect(aboutRes.contentResults?.some((c) => c.url === '/about' && c.contentType === 'page')).toBe(true);

    const helpRes = await publicAssistantTurn('Show me the Help Centre');
    expect(helpRes.answer).toContain('/help');
    expect(helpRes.contentResults?.some((c) => c.url === '/help')).toBe(true);

    const giftPageRes = await publicAssistantTurn('Open the Gift Cards page');
    expect(giftPageRes.websiteIntent).toBe('find_page');
    expect(giftPageRes.contentResults?.some((c) => c.url === '/gift-cards')).toBe(true);

    const deliveryPageRes = await publicAssistantTurn('What does the delivery page say?');
    expect(deliveryPageRes.contentResults?.some((c) => c.url === '/shipping')).toBe(true);

    // Partial title on live DB CMS Page, LandingPage & BuilderDocument
    const cmsPartial = await publicAssistantTurn(`Find the ${tag} Merchant Assurance page`);
    expect(cmsPartial.contentResults?.some((c) => c.url === `/pages/${tag}-merchant-assurance-charter`)).toBe(true);

    const landingPartial = await publicAssistantTurn(`Show me the ${tag} Diaspora Gifting page`);
    expect(landingPartial.contentResults?.some((c) => c.url === `/pages/${tag}-diaspora-gifting-showcase`)).toBe(true);

    const builderPartial = await publicAssistantTurn(`Open the ${tag} Artisan Collective page`);
    expect(builderPartial.contentResults?.some((c) => c.url === `/pages/${tag}-artisan-collective-page`)).toBe(true);
    expect(JSON.stringify(builderPartial)).not.toContain('UNRELEASED_DRAFT_TREE_SECRET_TOKEN_8821');
  });

  // Areas (3), (4), (6), (11): Post body words, article summaries, category-filtered posts, latest date sorting
  itDb('(3), (4), (6) & (11) retrieves posts by body-only words, category filter, latest date sort, and summarizes cleanly', async () => {
    // (3) Unique word present ONLY inside BlogPost.body (not title, slug, or excerpt!)
    const byBody = await publicAssistantTurn(`Find blog posts mentioning bodyphrase${cleanKey}kilncraft`);
    expect(byBody.websiteIntent).toBe('find_post');
    expect(byBody.contentResults?.[0]?.url).toBe(`/blog/${tag}-packaging-fragile-ceramics`);

    // (6) Posts filtered by category
    const byCategory = await publicAssistantTurn(
      `Find posts about ceramics in the ${tag} Vendor Growth category`,
    );
    expect(byCategory.contentResults?.some((c) => c.url === `/blog/${tag}-packaging-fragile-ceramics`)).toBe(true);

    // (11) Latest posts sorted newest-first
    const latestInCat = await publicAssistantTurn(
      `Show me the latest blog posts in the ${tag} Vendor Growth category`,
    );
    const urls = (latestInCat.contentResults ?? []).map((c) => c.url);
    const latestIdx = urls.indexOf(`/blog/${tag}-high-endurance-laptops-verification`);
    const olderIdx = urls.indexOf(`/blog/${tag}-packaging-fragile-ceramics`);
    expect(latestIdx).toBeGreaterThanOrEqual(0);
    expect(olderIdx).toBeGreaterThan(latestIdx);

    // (4) Article summarization grounded in real body text without Markdown artifacts
    const summaryRes = await publicAssistantTurn(
      `Summarize the article about high-endurance laptops and seller verification ${tag}`,
    );
    expect(summaryRes.answer).toContain('Verified Seller badge');
    expect(summaryRes.answer).not.toContain('#');
    expect(summaryRes.answer).not.toContain('**');
    expect(summaryRes.actions.some((a) => a.url.startsWith('/blog/') || a.url === '/help')).toBe(true);
  });

  // Area (5): Category & Subcategory hierarchy searches
  itDb('(5) discovers main categories and nested subcategories with canonical browse links', async () => {
    const allCats = await publicAssistantTurn('What categories are available on WMPC?');
    expect(allCats.websiteIntent).toBe('find_category');
    expect((allCats.contentResults ?? []).length).toBeGreaterThan(0);

    const parentLookup = await publicAssistantTurn(`Show me the ${tag} Apparel Hub category`);
    const matchedParent = parentLookup.contentResults?.find((c) => c.title.includes(`${tag} Apparel Hub`));
    expect(matchedParent).toBeDefined();
    expect(matchedParent?.url).toBe(`/products?categoryId=${parentCategoryId}`);
    expect(matchedParent?.subcategories?.some((s) => s.title.includes('Tailored Blazers'))).toBe(true);

    const subLookup = await publicAssistantTurn(`Find the subcategories under ${tag} Apparel Hub`);
    expect(subLookup.websiteIntent).toBe('find_subcategory');
    const subTitles = (subLookup.contentResults ?? []).map((c) => c.title);
    expect(subTitles.some((t) => t.includes('Tailored Blazers'))).toBe(true);
    expect(subTitles.some((t) => t.includes('Handcrafted Loafers'))).toBe(true);
    // Inactive child category must NEVER appear
    expect(subTitles.some((t) => t.includes('Retired Hidden Category'))).toBe(false);
  });

  // Areas (7) & (8): Internal link discovery & navigation hierarchy explanations
  itDb('(7) & (8) resolves verified internal links and explains WMPC navigation paths dynamically', async () => {
    const vendorLink = await publicAssistantTurn('Give me the link to vendor registration');
    expect(vendorLink.websiteIntent).toBe('find_link');
    expect(vendorLink.contentResults?.some((c) => c.url === '/vendor/register' || c.url === '/sell')).toBe(true);

    const privacyLink = await publicAssistantTurn("Where can I read WMPC's privacy policy?");
    expect(privacyLink.contentResults?.some((c) => c.url === '/privacy')).toBe(true);

    const accountLinkGuest = await publicAssistantTurn('Give me the link to my wallet');
    expect(accountLinkGuest.contentResults?.some((c) => c.url === '/wallet' && c.requiresAuth === true)).toBe(true);
    // Guest action routes to /login while preserving destination transparency
    expect(accountLinkGuest.actions.some((a) => a.url === '/login')).toBe(true);

    const navCategories = await publicAssistantTurn('Where are categories located in the main menu?');
    expect(navCategories.websiteIntent).toBe('navigate_section');
    expect(navCategories.answer).toContain('/categories');

    const navGiftSection = await publicAssistantTurn('Take me to the Gift Cards section');
    expect(navGiftSection.websiteIntent).toBe('navigate_section');
    expect(navGiftSection.answer).toContain('/gift-cards');
  });

  // Areas (9) & (10): Combined product + content queries & misspellings/natural language
  itDb('(9) & (10) handles combined product + article requests and misspelled natural-language queries', async () => {
    const combined = await publicAssistantTurn(
      `Show me laptops ${tag} and articles about seller verification ${tag}`,
    );
    expect(combined.websiteIntents).toEqual(['search_product', 'find_article']);
    expect(combined.groups.products.some((p) => String(p.title).includes('ZenithBook Pro 14'))).toBe(true);
    expect((combined.contentResults ?? []).length).toBeGreaterThan(0);
    expect(combined.answer).toContain('Also —');

    // Misspelled queries
    const typoPrivacy = await publicAssistantTurn('Where can I read WMPC privasy polisy page?');
    expect(typoPrivacy.contentResults?.some((c) => c.url === '/privacy')).toBe(true);

    const typoSubcat = await publicAssistantTurn(`Find subcatgories under ${tag} Apparel Hub`);
    expect(typoSubcat.websiteIntent).toBe('find_subcategory');
    expect(typoSubcat.contentResults?.some((c) => c.title.includes('Tailored Blazers'))).toBe(true);

    const typoVendor = await publicAssistantTurn('Give me the link to vendr regstration');
    expect(typoVendor.contentResults?.some((c) => c.url === '/vendor/register' || c.url === '/sell')).toBe(true);
  });

  // Areas (12), (13) & (14): Unpublished/deleted/private exclusion, RBAC role enforcement, broken links & zero raw IDs/APIs
  itDb('(12), (13) & (14) blocks drafts/scheduled/private content, enforces backend RBAC across all roles, and rejects broken links', async () => {
    // (12) Drafts, future-scheduled posts, and private forum threads never leak
    const draftProbe = await publicAssistantTurn(`Find posts mentioning draftsecret${cleanKey}nevershow`);
    expect(draftProbe.contentResults ?? []).toEqual([]);
    // The probe query contains the draft-only secret, and the answer may echo the user's own query back,
    // so this probe cannot prove absence of the token. The draft-only token exists only in the draft body
    // (fixture: "Hidden draft content draftsecret<key>nevershow."), so a probe that does NOT contain it must
    // not return it anywhere in the response. The check runs on the whole serialised response, not one sentence.
    const draftByTitle = await publicAssistantTurn(`Find posts titled Unreleased Draft Post ${tag}`);
    // The shared run tag also matches published fixture posts, so this probe may legitimately return those.
    // What must never appear is the draft itself: its URL slug, and its body token anywhere in the response.
    expect((draftByTitle.contentResults ?? []).some((c) => String(c.url).includes(`${tag}-unreleased-draft-post`))).toBe(false);
    const draftByTitleResponse = JSON.stringify(draftByTitle);
    expect(draftByTitleResponse).not.toContain(`draftsecret${cleanKey}nevershow`);
    expect(draftByTitleResponse).not.toContain('Hidden draft content');
    expect(draftProbe.answer).not.toContain('Hidden draft content');

    const schedProbe = await publicAssistantTurn(`Find posts mentioning futuresecret${cleanKey}2099`);
    expect(schedProbe.contentResults ?? []).toEqual([]);

    const privForumProbe = await publicAssistantTurn(`Search forum discussions about privforum${cleanKey}hidden`);
    expect(privForumProbe.contentResults ?? []).toEqual([]);

    const pubForumProbe = await publicAssistantTurn(`Search forum discussions about surge protectors Abuja ${tag}`);
    expect(pubForumProbe.contentResults?.some((c) => c.url === `/forum/${forumTopicPublicId}`)).toBe(true);

    // (13) Backend RBAC across PUBLIC, CUSTOMER, VENDOR, ADMIN, and SUPER_ADMIN
    const guestAdminAttempt = await publicAssistantTurn('Open the Admin Moderation page');
    expect(guestAdminAttempt.contentResults ?? []).toEqual([]);
    expect(guestAdminAttempt.grounding.source).toBe('website.rbac_denied');

    const customerAdminAttempt = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      assistantTurn({
        userId: customerId,
        roleName: 'CUSTOMER',
        message: 'Open the Admin Moderation page',
      }),
    );
    expect(customerAdminAttempt.contentResults ?? []).toEqual([]);
    expect(['website.rbac_denied', 'policy.staff_scope']).toContain(customerAdminAttempt.grounding.source);

    const customerVendorAttempt = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      assistantTurn({
        userId: customerId,
        roleName: 'CUSTOMER',
        message: 'Open the Vendor Analytics page',
      }),
    );
    expect(customerVendorAttempt.contentResults ?? []).toEqual([]);
    expect(customerVendorAttempt.grounding.source).toBe('website.rbac_denied');

    const vendorOwnAllowed = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      assistantTurn({
        userId: vendorId,
        roleName: 'VENDOR',
        message: 'Open the Vendor Analytics page',
      }),
    );
    expect(vendorOwnAllowed.contentResults?.some((c) => c.url.includes('vendor'))).toBe(true);

    const adminModAllowed = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      assistantTurn({
        userId: adminId,
        roleName: 'ADMIN',
        message: 'Navigate to the admin moderation page',
      }),
    );
    expect(adminModAllowed.contentResults?.some((c) => c.url.includes('/dashboard/admin'))).toBe(true);

    const adminSuperDenied = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      assistantTurn({
        userId: adminId,
        roleName: 'ADMIN',
        message: 'Open the Super Admin Platform Settings page',
      }),
    );
    expect(adminSuperDenied.contentResults ?? []).toEqual([]);
    expect(adminSuperDenied.grounding.source).toBe('website.rbac_denied');

    const superAdminAllowed = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      assistantTurn({
        userId: superAdminId,
        roleName: 'SUPER_ADMIN',
        message: 'Open the Super Admin Platform Settings page',
      }),
    );
    expect((superAdminAllowed.contentResults ?? []).length).toBeGreaterThan(0);

    // (14) Broken/non-existent links are rejected — never guessed, no /api/v1 leaks
    const brokenPage = await publicAssistantTurn('Open the page /non-existent-ghost-route-998877');
    expect(brokenPage.contentResults ?? []).toEqual([]);
    expect(brokenPage.answer).toContain('won’t guess');
    expect(JSON.stringify(brokenPage)).not.toContain('/api/v1');
  });

  // Area (15): Full re-index, real-time incremental create/update/unpublish/delete sync, scheduled due sync & retry queue
  itDb('(15) indexes existing content, syncs newly published & updated content, invalidates unpublished/deleted items, and retries failures', async () => {
    const fullStats = await reindexAllWebsiteContent();
    expect(fullStats.indexed + fullStats.unchanged).toBeGreaterThan(50);

    // Draft post & future-scheduled post must NOT exist as active in SearchIndex
    const leakedDraft = await db.searchIndex.findFirst({
      where: { entity_type: 'BLOG_POST', entity_id: draftPostId, is_active: true },
    });
    expect(leakedDraft).toBeNull();

    const leakedSched = await db.searchIndex.findFirst({
      where: { entity_type: 'BLOG_POST', entity_id: scheduledPostId, is_active: true },
    });
    expect(leakedSched).toBeNull();

    // Create & publish a brand-new BlogPost through blog.service -> auto-indexed + discoverable!
    const liveSlug = `${tag}-live-synced-editorial`;
    const createdPost = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      blogService.createPost(superAdminId, {
        title: `Live Synced Editorial ${tag}`,
        slug: liveSlug,
        body: `Initial published body uniquesyncv1${cleanKey} for instant discovery.`,
        categoryId: blogCatId,
        status: 'PUBLISHED',
      }),
    );
    await syncWebsiteContentEntity({ entityType: 'BLOG_POST', entityId: createdPost.id, action: 'UPSERT' });

    const indexedV1 = await db.searchIndex.findFirst({
      where: { entity_type: 'BLOG_POST', entity_id: createdPost.id, is_active: true },
    });
    expect(indexedV1?.content).toContain(`uniquesyncv1${cleanKey}`);

    const turnV1 = await publicAssistantTurn(`Find blog posts mentioning uniquesyncv1${cleanKey}`);
    expect(turnV1.contentResults?.[0]?.url).toBe(`/blog/${liveSlug}`);

    // Update the post body -> SearchIndex updates & assistant sees V2!
    await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      blogService.updatePost(liveSlug, superAdminId, 'SUPER_ADMIN', {
        body: `Updated published body uniquesyncv2${cleanKey} replacing earlier draft wording.`,
      }),
    );
    await syncWebsiteContentEntity({ entityType: 'BLOG_POST', entityId: createdPost.id, action: 'UPSERT' });

    const turnV2 = await publicAssistantTurn(`Find blog posts mentioning uniquesyncv2${cleanKey}`);
    expect(turnV2.contentResults?.[0]?.url).toBe(`/blog/${liveSlug}`);

    // Unpublish (set status to DRAFT) -> immediately deactivated in SearchIndex & hidden from assistant!
    await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      blogService.updatePost(liveSlug, superAdminId, 'SUPER_ADMIN', { status: 'DRAFT' }),
    );
    await syncWebsiteContentEntity({ entityType: 'BLOG_POST', entityId: createdPost.id, action: 'UNPUBLISH' });

    const afterUnpublishIdx = await db.searchIndex.findFirst({
      where: { entity_type: 'BLOG_POST', entity_id: createdPost.id, is_active: true },
    });
    expect(afterUnpublishIdx).toBeNull();

    const turnAfterUnpublish = await publicAssistantTurn(`Find blog posts mentioning uniquesyncv2${cleanKey}`);
    expect(turnAfterUnpublish.contentResults ?? []).toEqual([]);

    // CMS Page create -> publish -> delete lifecycle
    const livePage = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      pageBuilderService.createPage(superAdminId, {
        slug: `${tag}-dynamic-cms-guide`,
        title: `Dynamic CMS Guide ${tag}`,
      }),
    );
    await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      pageBuilderService.setBlocks(livePage.id, [
        {
          type: 'TEXT',
          config: { text: `Dynamic CMS Guide body ${cleanKey} published live.` },
          position: 0,
        },
      ]),
    );
    await runWithTenantContext(TEST_TENANT_CONTEXT, () => pageBuilderService.publishPage(livePage.id));
    await syncWebsiteContentEntity({ entityType: 'WEBSITE_PAGE', entityId: livePage.id, action: 'UPSERT' });
    expect(
      (await publicAssistantTurn(`Open the Dynamic CMS Guide ${tag} page`)).contentResults?.[0]?.url,
    ).toBe(`/pages/${tag}-dynamic-cms-guide`);

    await db.pageBlock.deleteMany({ where: { page_id: livePage.id } });
    await db.page.delete({ where: { id: livePage.id } });
    await syncWebsiteContentEntity({ entityType: 'WEBSITE_PAGE', entityId: livePage.id, action: 'DELETE' });
    expect(
      await db.searchIndex.findFirst({ where: { entity_type: 'WEBSITE_PAGE', entity_id: livePage.id, is_active: true } }),
    ).toBeNull();

    // Scheduled publishing due transition
    const duePost = await db.blogPost.create({
      data: {
        tenant_id: 1,
        author_id: superAdminId,
        title: `Scheduled Release ${tag}`,
        slug: `${tag}-scheduled-release`,
        body: `Scheduled body content due_token_${tag}.`,
        status: 'PUBLISHED',
        published_at: new Date('2026-10-28T08:00:00.000Z'),
      },
    });
    const dueSync = await syncDueScheduledContent(new Date('2026-10-29T12:00:00.000Z'));
    expect(dueSync.promoted).toBeGreaterThanOrEqual(1);
    expect(
      await db.searchIndex.findFirst({ where: { entity_type: 'BLOG_POST', entity_id: duePost.id, is_active: true } }),
    ).not.toBeNull();

    // Failure queue tracking + safe retry recovery
    setWebsiteIndexWriteInterceptorForTest(() => {
      throw new Error('Simulated transient DB timeout');
    });
    try {
      const failedSync = await syncWebsiteContentEntity(
        { entityType: 'BLOG_POST', entityId: duePost.id, action: 'UPSERT' },
        { safe: true },
      );
      expect(failedSync.status).toBe('FAILED');
      expect(getWebsiteIndexingFailures().some((f) => f.entityId === duePost.id && f.status === 'PENDING_RETRY')).toBe(
        true,
      );
    } finally {
      setWebsiteIndexWriteInterceptorForTest(null);
    }
    const retryRes = await retryFailedWebsiteIndexOps({ force: true });
    expect(retryRes.succeeded).toBeGreaterThanOrEqual(1);
    expect(getWebsiteIndexingFailures().some((f) => f.entityId === duePost.id && f.status === 'PENDING_RETRY')).toBe(
      false,
    );
    const statusSnapshot = await getWebsiteIndexingStatus();
    expect(statusSnapshot.lastFullReindexAt).not.toBeNull();
  }, 45000);

  // Area (16): Multi-turn follow-up conversations across both public history[] and signed-in DB sessions
  itDb('(16) maintains multi-turn website discovery context across category -> posts -> ordinal summary & page -> menu follow-ups', async () => {
    const history: Array<{ role: 'user' | 'assistant'; text: string }> = [];

    // Turn 1: Category discovery
    const t1Msg = `Show me all ${tag} Vendor Growth categories`;
    const t1 = await publicAssistantTurn(t1Msg, history);
    history.push({ role: 'user', text: t1Msg }, { role: 'assistant', text: t1.answer });
    expect(t1.websiteIntent).toBe('find_category');
    expect(t1.answer).toContain(`${tag} Vendor Growth`);

    // Turn 2: Follow-up referring to "this category"
    const t2Msg = 'Show me the most recent posts in this category';
    const t2 = await publicAssistantTurn(t2Msg, history);
    history.push({ role: 'user', text: t2Msg }, { role: 'assistant', text: t2.answer });
    expect(t2.websiteIntent).toBe('find_post');
    expect(t2.contentResults?.[0]?.url).toBe(`/blog/${tag}-high-endurance-laptops-verification`);

    // Turn 3: Ordinal follow-up ("Summarize the first post")
    const t3 = await publicAssistantTurn('Summarize the first post', history);
    expect(t3.websiteIntent).toBe('summarize_content');
    expect(t3.answer).toContain('Verified Seller badge');
    expect(t3.actions.some((a) => a.url === `/blog/${tag}-high-endurance-laptops-verification`)).toBe(true);

    // Stateful authenticated DB session follow-up: Page discovery -> "Where is it in the menu?"
    const s1 = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      assistantTurn({
        userId: customerId,
        roleName: 'CUSTOMER',
        message: 'Find the Gift Cards page',
      }),
    );
    expect(s1.sessionId).toEqual(expect.any(Number));
    expect(s1.contentResults?.some((c) => c.url === '/gift-cards')).toBe(true);

    const s2 = await runWithTenantContext(TEST_TENANT_CONTEXT, () =>
      assistantTurn({
        userId: customerId,
        roleName: 'CUSTOMER',
        sessionId: s1.sessionId!,
        message: 'Where is it in the menu?',
      }),
    );
    expect(s2.websiteIntent).toBe('navigate_section');
    expect(s2.answer).toContain('/gift-cards');
  });

  // Area (17): Automated background sweep promotes due scheduled BuilderDocument pages & drains retries
  itDb('(17) promotes due scheduled BuilderDocument pages and drains due retries via runWebsiteContentSyncSweep', async () => {
    const futureTime = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const schedSlug = `${tag}-scheduled-builder-launch`;
    const createdDoc = await db.builderDocument.create({
      data: {
        tenant_id: 1,
        kind: 'PAGE',
        status: 'PUBLISHED',
        slug: schedSlug,
        title: `${tag} Scheduled Solar Launch Page`,
        draft_tree: {
          type: 'root',
          children: [{ type: 'text', text: 'INTERNAL UNRELEASED DRAFT NOTE' }],
        },
        published_tree: {
          type: 'root',
          children: [{ type: 'heading', text: `${tag} Scheduled Solar Launch` }],
        },
        seo: { metaDescription: 'Nationwide solar inverter launch showcase.' },
        published_at: futureTime,
      },
    });

    try {
      await syncWebsiteContentEntity({ entityType: 'BUILDER_PAGE', entityId: createdDoc.id, action: 'UPSERT' });

      const beforeDueIdx = await db.searchIndex.findFirst({
        where: { entity_type: 'BUILDER_PAGE', entity_id: createdDoc.id },
      });
      expect(beforeDueIdx).toBeNull();

      const beforeTurn = await publicAssistantTurn(`Find the ${tag} Scheduled Solar Launch Page`);
      expect(beforeTurn.contentResults?.some((c) => c.url === `/pages/${schedSlug}`) ?? false).toBe(false);

      // Advance clock past published_at and run the worker sweep
      const afterDue = new Date(futureTime.getTime() + 60_000);
      const sweepRes = await runWebsiteContentSyncSweep({
        now: afterDue,
        fullReindexIntervalMs: 24 * 60 * 60 * 1000,
      });
      expect(sweepRes.skipped).toBe(false);
      expect(sweepRes.scheduled.promoted).toBeGreaterThanOrEqual(1);

      const afterDueIdx = await db.searchIndex.findFirst({
        where: { entity_type: 'BUILDER_PAGE', entity_id: createdDoc.id },
      });
      expect(afterDueIdx?.is_active).toBe(true);
    } finally {
      await db.searchIndex.deleteMany({
        where: { entity_type: 'BUILDER_PAGE', entity_id: createdDoc.id },
      });
      await db.builderDocument.delete({ where: { id: createdDoc.id } });
    }
  }, 30000);
});
