import { expect } from 'vitest';
import { advanceFixtureSequence, describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import {
  createDocument, saveDraft, publishDocument, unpublishDocument, validateDraft,
  listVersions, restoreVersion, renderDocument, listDocuments, getDocument,
  saveTheme, saveComponent, deleteComponent, deleteDocument,
  exportDocument, importDocument, listActivePopups, renderChrome,
  resolveActor, getBuilderCatalog,
} from '../src/services/visualBuilder.service.js';
import {
  createExperiment, setExperimentStatus, resolveExperimentDocument, recordConversion,
  saveForm, listForms, formSubmissions, submitPublicForm, subscribePublicNewsletter,
} from '../src/services/builderStudio.service.js';
import { emptyTree } from '../src/services/builder/schema.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Visual Store & Page Builder — DB integration against real PostgreSQL 17
// under FORCE RLS.
//
// The unit suites cover sanitisation and validation; this proves what only a
// database can: a draft edit never touches the live page, publishing snapshots
// a version, restore lands in the draft, a merchant cannot reach another
// store's document, and the storefront render returns real catalog rows.
//
// ID range 873xxx (unclaimed).
// ---------------------------------------------------------------------------

const OWNER = 873001;      // merchant who owns the storefront
const INTRUDER = 873002;   // merchant who owns a different storefront
const VENDOR_A = 873101;
const VENDOR_B = 873102;

let documentId = 0;

function ctx(userId: number) {
  return {
    tenantId: 1, userId, platformRole: 'VENDOR' as const, tenantRole: 'VENDOR' as const,
    serviceIdentity: 'vitest.builder', requestId: 'builder-db',
  };
}

const OWNER_ACTOR = { userId: OWNER, role: 'VENDOR', vendorIds: [VENDOR_A] };
const INTRUDER_ACTOR = { userId: INTRUDER, role: 'VENDOR', vendorIds: [VENDOR_B] };
const ADMIN_ACTOR = { userId: 873003, role: 'SUPER_ADMIN', vendorIds: [] };

function treeWith(headingText: string) {
  const base = emptyTree('PAGE');
  return {
    version: 1 as const,
    root: {
      ...base.root,
      children: [
        { id: 'h1', type: 'heading', props: { text: headingText, level: 1 } },
        { id: 'grid', type: 'product_grid', props: { columns: 4, showPrice: true }, query: { source: 'products', sort: 'newest', limit: 8, offset: 0 } },
      ],
    },
  };
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT (name) DO NOTHING`);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9003, 'CUSTOMER', NOW()) ON CONFLICT (name) DO NOTHING`);
    for (const [userId, vendorId, email] of [[OWNER, VENDOR_A, 'builder-owner'], [INTRUDER, VENDOR_B, 'builder-intruder']] as Array<[number, number, string]>) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${userId}, 1, '${email}-${userId}@example.com', 'x', 'Build', 'Er', (SELECT id FROM roles WHERE name = 'VENDOR'), NOW()) ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO vendor_profiles (id, tenant_id, user_id, vendor_type, business_name, what_are_you_selling, is_verified, updated_at)
               VALUES (${vendorId}, 1, ${userId}, 'GENERAL', 'Store ${vendorId}', 'things', true, NOW()) ON CONFLICT (id) DO NOTHING`);
    }
    // Self-registered NULL-tenant vendor (header-less production flow)
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (873004, NULL, 'builder-nulltenant-873004@example.com', 'x', 'Null', 'Merchant', (SELECT id FROM roles WHERE name = 'VENDOR'), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO vendor_profiles (id, tenant_id, user_id, vendor_type, business_name, what_are_you_selling, is_verified, updated_at)
             VALUES (873104, NULL, 873004, 'GENERAL', 'Abuja Craft Studio', 'handmade crafts', true, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (873003, 1, 'builder-admin-873003@example.com', 'x', 'Build', 'Admin', (SELECT id FROM roles WHERE name = 'VENDOR'), NOW()) ON CONFLICT (id) DO NOTHING`);
    // A published product so the product_grid widget has real data to resolve.
    await q(`INSERT INTO products (id, tenant_id, vendor_id, name, slug, price, currency, status, stock, updated_at)
             VALUES (873201, 1, ${OWNER}, 'Builder Test Product', 'builder-test-product-${uniq()}', 4500, 'NGN', 'PUBLISHED', 10, NOW())
             ON CONFLICT (id) DO NOTHING`);
    await advanceFixtureSequence('users', 873004);
    await advanceFixtureSequence('vendor_profiles', 873104);
    await advanceFixtureSequence('products', 873201);
  });
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`DELETE FROM form_submissions WHERE form_id IN (SELECT id FROM dynamic_forms WHERE slug LIKE 'store-${VENDOR_A}-%' OR slug LIKE 'store-${VENDOR_B}-%' OR slug LIKE 'store-873104-%')`);
    await q(`DELETE FROM dynamic_forms WHERE slug LIKE 'store-${VENDOR_A}-%' OR slug LIKE 'store-${VENDOR_B}-%' OR slug LIKE 'store-873104-%'`);
    await q(`DELETE FROM builder_experiment_variants WHERE experiment_id IN (SELECT id FROM builder_experiments WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}, 873104))`);
    await q(`DELETE FROM builder_experiments WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}, 873104)`);
    await q(`DELETE FROM builder_document_versions WHERE document_id IN (SELECT id FROM builder_documents WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}, 873104))`);
    await q(`DELETE FROM builder_documents WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}, 873104)`);
    await q(`DELETE FROM builder_components WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}, 873104)`);
    await q(`DELETE FROM builder_themes WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}, 873104)`);
    await q(`DELETE FROM builder_media_assets WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}, 873104)`);
    await q(`DELETE FROM products WHERE id = 873201`);
  });
}

describeDb('visual builder (DB): draft/publish lifecycle on real PostgreSQL', () => {
  beforeAllDb(async () => { await cleanup(); await seed(); }, 120_000);
  afterAllDb(cleanup, 60_000);

  itDb('resolves a merchant actor to the storefront they own', async () => {
    const actor = await runWithTenantContext(ctx(OWNER), () => resolveActor(OWNER, 'VENDOR'));
    expect(actor.vendorIds).toEqual([VENDOR_A]);
  });

  itDb('creates a document pinned to the merchant’s own store', async () => {
    const created = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'PAGE', title: 'Summer campaign', slug: `summer-${uniq()}`,
    }));
    documentId = created.id;
    expect(created.vendorId).toBe(VENDOR_A);
    expect(created.status).toBe('DRAFT');

    const row = await prisma.builderDocument.findUnique({ where: { id: documentId } });
    expect(row?.tenant_id).toBe(1); // RLS attribution stamped
  });

  itDb('saves a draft WITHOUT touching the published page', async () => {
    await runWithTenantContext(ctx(OWNER), () => saveDraft(OWNER_ACTOR, documentId, { tree: treeWith('Draft heading') }));
    const beforePublish = await prisma.builderDocument.findUnique({ where: { id: documentId } });
    expect(beforePublish?.published_tree).toBeNull(); // nothing live yet

    const validation = await runWithTenantContext(ctx(OWNER), () => validateDraft(OWNER_ACTOR, documentId));
    expect(validation.ok).toBe(true);

    const published = await runWithTenantContext(ctx(OWNER), () => publishDocument(OWNER_ACTOR, documentId, { label: 'v1' }));
    expect(published.status).toBe('PUBLISHED');

    // Now edit the draft again — the live tree must NOT change.
    await runWithTenantContext(ctx(OWNER), () => saveDraft(OWNER_ACTOR, documentId, { tree: treeWith('Edited after publish') }));
    const afterEdit = await prisma.builderDocument.findUnique({ where: { id: documentId } });
    const liveTree = JSON.stringify(afterEdit?.published_tree);
    expect(liveTree).toContain('Draft heading');
    expect(liveTree).not.toContain('Edited after publish');
    expect(JSON.stringify(afterEdit?.draft_tree)).toContain('Edited after publish');
  });

  itDb('snapshots a version on publish and restores it INTO THE DRAFT', async () => {
    await runWithTenantContext(ctx(OWNER), () => publishDocument(OWNER_ACTOR, documentId, { label: 'v2' }));
    const versions = await runWithTenantContext(ctx(OWNER), () => listVersions(OWNER_ACTOR, documentId));
    expect(versions.length).toBeGreaterThanOrEqual(2);

    const first = versions[versions.length - 1]; // oldest = "Draft heading"
    await runWithTenantContext(ctx(OWNER), () => restoreVersion(OWNER_ACTOR, documentId, first.id));

    const restored = await prisma.builderDocument.findUnique({ where: { id: documentId } });
    // Restore lands in the DRAFT; the live page still shows what was published.
    expect(JSON.stringify(restored?.draft_tree)).toContain('Draft heading');
    expect(JSON.stringify(restored?.published_tree)).toContain('Edited after publish');
    // The restore itself was snapshotted, so it is undoable.
    const after = await runWithTenantContext(ctx(OWNER), () => listVersions(OWNER_ACTOR, documentId));
    expect(after.some((version) => version.reason === 'RESTORE')).toBe(true);
  });

  itDb('refuses to publish a document with a validation blocker', async () => {
    const broken = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'PAGE', title: 'Broken', slug: `broken-${uniq()}`,
    }));
    await runWithTenantContext(ctx(OWNER), () => saveDraft(OWNER_ACTOR, broken.id, {
      tree: {
        version: 1,
        root: { ...emptyTree('PAGE').root, children: [{ id: 'img', type: 'image', props: { src: 'https://cdn.test/a.png' } }] },
      },
    }));
    // Missing alt text is a publish blocker.
    await expect(runWithTenantContext(ctx(OWNER), () => publishDocument(OWNER_ACTOR, broken.id)))
      .rejects.toThrow(/problem/i);
    const row = await prisma.builderDocument.findUnique({ where: { id: broken.id } });
    expect(row?.status).toBe('DRAFT');
    expect(row?.published_tree).toBeNull();
  });

  itDb('keeps one merchant out of another merchant’s document', async () => {
    await expect(runWithTenantContext(ctx(INTRUDER), () => getDocument(INTRUDER_ACTOR, documentId)))
      .rejects.toThrow(/not allowed/i);
    await expect(runWithTenantContext(ctx(INTRUDER), () => saveDraft(INTRUDER_ACTOR, documentId, { title: 'hijacked' })))
      .rejects.toThrow(/not allowed/i);
    await expect(runWithTenantContext(ctx(INTRUDER), () => publishDocument(INTRUDER_ACTOR, documentId)))
      .rejects.toThrow(/not allowed/i);

    // And it is absent from their listing.
    const theirs = await runWithTenantContext(ctx(INTRUDER), () => listDocuments(INTRUDER_ACTOR, {}));
    expect(theirs.some((document) => document.id === documentId)).toBe(false);
  });

  itDb('renders the published document with REAL catalog rows resolved', async () => {
    const rendered = await renderDocument({ kind: 'PAGE', slug: (await prisma.builderDocument.findUnique({ where: { id: documentId } }))!.slug, vendorId: VENDOR_A });
    expect(rendered.id).toBe(documentId);
    const gridData = rendered.data.grid as Array<{ id: number; name: string }>;
    expect(Array.isArray(gridData)).toBe(true);
    // The store's own published product is present; the tree itself holds no data.
    expect(gridData.some((product) => product.id === 873201)).toBe(true);
    expect(JSON.stringify(rendered.tree)).not.toContain('Builder Test Product');
  });

  itDb('drops a section whose server-side condition fails', async () => {
    const gated = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'PAGE', title: 'Gated', slug: `gated-${uniq()}`,
    }));
    await runWithTenantContext(ctx(OWNER), () => saveDraft(OWNER_ACTOR, gated.id, {
      tree: {
        version: 1,
        root: {
          ...emptyTree('PAGE').root,
          children: [
            { id: 'members', type: 'text', props: { text: 'Members only' }, conditions: [{ type: 'authenticated', operator: 'is' }] },
            { id: 'public', type: 'text', props: { text: 'Everyone' } },
          ],
        },
      },
    }));
    await runWithTenantContext(ctx(OWNER), () => publishDocument(OWNER_ACTOR, gated.id));

    const forGuest = await renderDocument({ kind: 'PAGE', slug: (await prisma.builderDocument.findUnique({ where: { id: gated.id } }))!.slug, vendorId: VENDOR_A, context: { authenticated: false } });
    const guestHtml = JSON.stringify(forGuest.tree);
    // Absent from the payload entirely — not hidden with CSS.
    expect(guestHtml).not.toContain('Members only');
    expect(guestHtml).toContain('Everyone');

    const forMember = await renderDocument({ kind: 'PAGE', slug: forGuest.slug, vendorId: VENDOR_A, context: { authenticated: true } });
    expect(JSON.stringify(forMember.tree)).toContain('Members only');
  });

  itDb('unpublishes without destroying the published tree', async () => {
    await runWithTenantContext(ctx(OWNER), () => unpublishDocument(OWNER_ACTOR, documentId));
    const row = await prisma.builderDocument.findUnique({ where: { id: documentId } });
    expect(row?.status).toBe('UNPUBLISHED');
    expect(row?.published_tree).toBeTruthy(); // recoverable
  });

  itDb('serves popups and chrome only when published', async () => {
    const popup = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'POPUP', title: 'Welcome offer', slug: `welcome-${uniq()}`,
    }));
    await runWithTenantContext(ctx(OWNER), () => saveDraft(OWNER_ACTOR, popup.id, {
      tree: { version: 1, root: { ...emptyTree('POPUP').root, children: [{ id: 'p', type: 'text', props: { text: '10% off today' } }] } },
      settings: { trigger: 'delay', triggerValue: 5, frequency: 'once_per_session' },
    }));

    // Draft popup: not served.
    expect(await listActivePopups(VENDOR_A)).toHaveLength(0);

    await runWithTenantContext(ctx(OWNER), () => publishDocument(OWNER_ACTOR, popup.id));
    const active = await listActivePopups(VENDOR_A);
    expect(active).toHaveLength(1);
    expect(active[0].settings).toMatchObject({ trigger: 'delay', delaySeconds: 5, frequency: 'once_per_session' });

    const chrome = await renderChrome(VENDOR_A);
    // No header/footer designed for this store or the marketplace → nulls, not a crash.
    expect(chrome).toHaveProperty('header');
    expect(chrome).toHaveProperty('footer');
  });

  itDb('round-trips a document through export and import', async () => {
    const exported = await runWithTenantContext(ctx(OWNER), () => exportDocument(OWNER_ACTOR, documentId));
    expect(exported.schema).toBe('windels.builder.document/1');

    const imported = await runWithTenantContext(ctx(OWNER), () => importDocument(OWNER_ACTOR, exported as unknown as Record<string, unknown>, { vendorId: VENDOR_A }));
    expect(imported.id).not.toBe(documentId);
    const row = await prisma.builderDocument.findUnique({ where: { id: imported.id } });
    expect(row?.vendor_id).toBe(VENDOR_A);
    expect(JSON.stringify(row?.draft_tree)).toContain('heading');
  });

  itDb('persists theme tokens and a reusable component', async () => {
    const theme = await runWithTenantContext(ctx(OWNER), () => saveTheme(OWNER_ACTOR, {
      vendorId: VENDOR_A, name: 'Store theme', colors: { primary: '#112233', bogus: 'red' },
      typography: { heading: { family: 'Inter', size: '32px' } },
    }));
    expect((theme.colors as Record<string, string>).primary).toBe('#112233');
    expect((theme.colors as Record<string, string>).bogus).toBeUndefined();

    const component = await runWithTenantContext(ctx(OWNER), () => saveComponent(OWNER_ACTOR, {
      name: 'Promo band', vendorId: VENDOR_A,
      tree: { version: 1, root: { id: 'c', type: 'container', children: [{ id: 'c1', type: 'text', props: { text: 'Free delivery' } }] } },
    }));
    expect(component.vendor_id).toBe(VENDOR_A);
  });

  itDb('saves a designed form and rejects an invalid field definition', async () => {
    const form = await runWithTenantContext(ctx(OWNER), () => saveForm(OWNER_ACTOR, {
      name: `Contact ${uniq()}`,
      fields: [
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'topic', label: 'Topic', type: 'select', options: ['Sales', 'Support'] },
      ],
    }));
    expect(form.fields).toHaveLength(2);

    await expect(runWithTenantContext(ctx(OWNER), () => saveForm(OWNER_ACTOR, {
      name: 'Broken', fields: [{ name: 'plan', label: 'Plan', type: 'select' }],
    }))).rejects.toThrow(/at least one option/i);
  });

  itDb('assigns A/B variants deterministically and counts impressions', async () => {
    const variantDoc = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'PAGE', title: 'Variant B', slug: `variant-b-${uniq()}`,
    }));
    await runWithTenantContext(ctx(OWNER), () => saveDraft(OWNER_ACTOR, variantDoc.id, { tree: treeWith('Variant B heading') }));
    await runWithTenantContext(ctx(OWNER), () => publishDocument(OWNER_ACTOR, variantDoc.id));

    const experiment = await runWithTenantContext(ctx(OWNER), () => createExperiment(OWNER_ACTOR, {
      documentId,
      name: 'Headline test',
      variants: [{ key: 'A', documentId, weight: 50 }, { key: 'B', documentId: variantDoc.id, weight: 50 }],
    }));
    expect(experiment.variants).toHaveLength(2);

    // A DRAFT experiment must not affect what visitors see.
    const beforeStart = await resolveExperimentDocument(documentId, 'visitor-1');
    expect(beforeStart.documentId).toBe(documentId);
    expect(beforeStart.experimentId).toBeNull();

    await runWithTenantContext(ctx(OWNER), () => setExperimentStatus(OWNER_ACTOR, experiment.id, 'RUNNING'));
    const first = await resolveExperimentDocument(documentId, 'visitor-1');
    expect(first.experimentId).toBe(experiment.id);
    // Sticky: the same visitor gets the same variant on every visit.
    for (let i = 0; i < 5; i += 1) {
      expect((await resolveExperimentDocument(documentId, 'visitor-1')).variantKey).toBe(first.variantKey);
    }
    await recordConversion(experiment.id, 'visitor-1');

    // Impressions are counted fire-and-forget: resolveExperimentDocument
    // deliberately does not await the increment (the storefront response
    // must not wait on an analytics write; failures are swallowed). The
    // six resolves above therefore land asynchronously — poll until every
    // increment has committed instead of asserting against writes that
    // may still be in flight (the previous immediate assert flaked in CI
    // at 4/6 under load). Conversions, by contrast, are awaited inside
    // recordConversion, so the equality assert below stays exact.
    const impressionsOf = async () => {
      const rows = await prisma.builderExperimentVariant.findMany({ where: { experiment_id: experiment.id } });
      return rows.find((variant) => variant.key === first.variantKey)?.impressions ?? -1;
    };
    await expect.poll(impressionsOf, { timeout: 10_000 }).toBeGreaterThanOrEqual(6);

    const variants = await prisma.builderExperimentVariant.findMany({ where: { experiment_id: experiment.id } });
    const chosen = variants.find((variant) => variant.key === first.variantKey)!;
    expect(chosen.conversions).toBe(1);
  }, 60_000);

  itDb('enforces expectedRevision optimistic concurrency and returns restored trees directly', async () => {
    const doc = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'PAGE',
      title: 'Concurrency Page',
      slug: `concurrency-${uniq()}`,
      initialTree: treeWith('Initial seeded heading'),
    }));
    expect(doc.revision).toBe(0);

    const saved = await runWithTenantContext(ctx(OWNER), () => saveDraft(OWNER_ACTOR, doc.id, {
      tree: treeWith('Second revision'),
      expectedRevision: 0,
    }));
    expect(saved.revision).toBe(1);

    // Stale expectedRevision must be rejected with 409 so newer edits are never clobbered
    await expect(runWithTenantContext(ctx(OWNER), () => saveDraft(OWNER_ACTOR, doc.id, {
      tree: treeWith('Stale overwrite'),
      expectedRevision: 0,
    }))).rejects.toThrow(/newer edits/i);

    await runWithTenantContext(ctx(OWNER), () => publishDocument(OWNER_ACTOR, doc.id, { label: 'rev1-live' }));
    const versions = await runWithTenantContext(ctx(OWNER), () => listVersions(OWNER_ACTOR, doc.id));
    const restored = await runWithTenantContext(ctx(OWNER), () => restoreVersion(OWNER_ACTOR, doc.id, versions[0].id));
    expect(restored.draftTree).toBeTruthy();
    expect(JSON.stringify(restored.draftTree)).toContain('Second revision');
  });

  itDb('deduplicates colliding slugs and hides archived documents by default', async () => {
    const baseSlug = `promo-landing-${uniq()}`;
    const first = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'PAGE', title: 'Promo 1', slug: baseSlug,
    }));
    const second = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'PAGE', title: 'Promo 2', slug: baseSlug,
    }));
    expect(first.slug).toBe(baseSlug);
    expect(second.slug).toBe(`${baseSlug}-2`);

    await runWithTenantContext(ctx(OWNER), () => deleteDocument(OWNER_ACTOR, second.id));
    const activeList = await runWithTenantContext(ctx(OWNER), () => listDocuments(OWNER_ACTOR, {}));
    expect(activeList.some((d) => d.id === second.id)).toBe(false);
    const archivedList = await runWithTenantContext(ctx(OWNER), () => listDocuments(OWNER_ACTOR, { status: 'ARCHIVED' }));
    expect(archivedList.some((d) => d.id === second.id)).toBe(true);
  });

  itDb('expands saved component_ref blocks on render and blocks cross-vendor component tampering', async () => {
    const savedBlock = await runWithTenantContext(ctx(OWNER), () => saveComponent(OWNER_ACTOR, {
      name: 'Guarantee Banner',
      vendorId: VENDOR_A,
      tree: {
        version: 1,
        root: {
          id: 'blk-root',
          type: 'section',
          children: [{ id: 'blk-txt', type: 'text', props: { text: '100% Authentic Guarantee' } }],
        },
      },
    }));

    // Intruder cannot overwrite or delete OWNER's saved component
    await expect(runWithTenantContext(ctx(INTRUDER), () => saveComponent(INTRUDER_ACTOR, {
      id: savedBlock.id,
      name: 'Tampered',
      tree: emptyTree('SECTION'),
    }))).rejects.toThrow(/not allowed/i);
    await expect(runWithTenantContext(ctx(INTRUDER), () => deleteComponent(INTRUDER_ACTOR, savedBlock.id)))
      .rejects.toThrow(/not allowed/i);

    const pageWithRef = await runWithTenantContext(ctx(OWNER), () => createDocument(OWNER_ACTOR, {
      kind: 'PAGE',
      title: 'Ref Page',
      slug: `ref-page-${uniq()}`,
      initialTree: {
        version: 1,
        root: {
          ...emptyTree('PAGE').root,
          children: [
            { id: 'sh', type: 'store_header', props: { showLogo: true, showStats: true } },
            { id: 'ref1', type: 'component_ref', props: { componentId: savedBlock.id } },
          ],
        },
      },
    }));

    const preview = await renderDocument({
      id: pageWithRef.id,
      kind: 'PAGE',
      slug: pageWithRef.slug,
      vendorId: VENDOR_A,
      preview: true,
    });
    expect(preview.id).toBe(pageWithRef.id);
    expect(JSON.stringify(preview.tree)).toContain('100% Authentic Guarantee');
    expect((preview.data.sh as { business_name?: string })?.business_name).toBe(`Store ${VENDOR_A}`);
  });

  itDb('isolates vendor forms, accepts public form & newsletter submissions, and exposes real catalog', async () => {
    const catalog = await runWithTenantContext(ctx(OWNER), () => getBuilderCatalog(OWNER_ACTOR));
    expect(catalog.store?.id).toBe(VENDOR_A);
    expect(catalog.products.some((p) => p.id === 873201)).toBe(true);

    const ownerForm = await runWithTenantContext(ctx(OWNER), () => saveForm(OWNER_ACTOR, {
      name: 'Wholesale Inquiry',
      fields: [
        { name: 'buyer_email', label: 'Buyer Email', type: 'email', required: true },
        { name: 'message', label: 'Message', type: 'textarea', required: true },
      ],
    }));
    const intruderForms = await runWithTenantContext(ctx(INTRUDER), () => listForms(INTRUDER_ACTOR));
    expect(intruderForms.some((f) => f.id === ownerForm.id)).toBe(false);
    await expect(runWithTenantContext(ctx(INTRUDER), () => formSubmissions(INTRUDER_ACTOR, ownerForm.id)))
      .rejects.toThrow(/permission/i);

    const sub = await submitPublicForm(ownerForm.id, {
      buyer_email: 'buyer@lagosmarket.ng',
      message: 'Need 50 cartons delivered to Ikeja',
    });
    expect(sub.submitted).toBe(true);

    const submissions = await runWithTenantContext(ctx(OWNER), () => formSubmissions(OWNER_ACTOR, ownerForm.id));
    expect(submissions).toHaveLength(1);
    expect((submissions[0].data as Record<string, string>).buyer_email).toBe('buyer@lagosmarket.ng');

    const news = await subscribePublicNewsletter({ email: 'shopper@abuja.ng', vendorId: VENDOR_A });
    expect(news.subscribed).toBe(true);
  });

  itDb('blocks CUSTOMER role and supports header-less NULL-tenant self-registered vendors under FORCE RLS', async () => {
    const customerActor = { userId: 873999, role: 'CUSTOMER', vendorIds: [] };
    await expect(createDocument(customerActor, { kind: 'PAGE', title: 'Nope', slug: 'nope' }))
      .rejects.toThrow(/cannot create/i);

    // Header-less request context (tenantId: null) for self-registered vendor 873004 -> profile 873104
    const nullCtx = { tenantId: null, userId: 873004, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.nullVendor' };
    const resolved = await runWithTenantContext(nullCtx, () => resolveActor(873004, 'VENDOR'));
    expect(resolved.vendorIds).toEqual([873104]);
    expect(resolved.tenantId).toBeNull();

    const homeDoc = await runWithTenantContext(nullCtx, () => createDocument(resolved, {
      kind: 'PAGE',
      title: 'Abuja Craft Home',
      slug: 'home',
      initialTree: {
        version: 1,
        root: {
          ...emptyTree('PAGE').root,
          children: [
            { id: 'hdr', type: 'store_header', props: { showLogo: true, showVerified: true } },
            { id: 'hero', type: 'hero', props: { heading: 'Handcrafted in Abuja', subheading: 'Authentic Nigerian artistry', ctaLabel: 'Shop All', ctaHref: '/products' } },
          ],
        },
      },
    }));
    await runWithTenantContext(nullCtx, () => publishDocument(resolved, homeDoc.id, { label: 'launch' }));

    // Public storefront render by human-readable store handle ('abuja-craft-studio')
    const renderedByHandle = await renderDocument({ kind: 'PAGE', slug: 'home', store: 'abuja-craft-studio' });
    expect(renderedByHandle.id).toBe(homeDoc.id);
    expect(JSON.stringify(renderedByHandle.tree)).toContain('Handcrafted in Abuja');
    expect((renderedByHandle.data.hdr as { business_name?: string })?.business_name).toBe('Abuja Craft Studio');
  });
});
