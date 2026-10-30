import { describe, expect, it } from 'vitest';
import { MARKETPLACE_CATEGORIES, categorySlug, seedMarketplaceCategories } from '../prisma/marketplace-categories.js';

describe('marketplace category seed', () => {
  it('provides 31 departments and distinct, parent-scoped child slugs', () => {
    expect(MARKETPLACE_CATEGORIES).toHaveLength(31);
    const slugs = MARKETPLACE_CATEGORIES.flatMap(([, slug, children]) => [slug, ...children.split('|').map(child => `${slug}--${categorySlug(child)}`)]);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.length).toBeGreaterThan(550);
  });
  it('preserves admin changes on subsequent runs and permits the same name in different departments', async () => {
    const rows: any[] = [{ id: 1, slug: 'fashion', name: 'Fashion', is_active: true }, { id: 2, slug: 'additional-marketplace-departments', name: 'Additional Marketplace Departments', is_active: true }];
    const db = { productCategory: {
      findUnique: async ({ where }: any) => rows.find(row => row.slug === where.slug) ?? null,
      create: async ({ data }: any) => { const row = { ...data, id: rows.length + 1, is_active: true }; rows.push(row); return row; },
      update: async ({ where, data }: any) => Object.assign(rows.find(row => row.id === where.id), data),
      upsert: async ({ where, create }: any) => { const row = rows.find(r => r.slug === where.slug); if (!row) rows.push({ ...create, id: rows.length + 1, is_active: true }); },
    } };
    await seedMarketplaceCategories(db as never, 1);
    expect(rows.find(row => row.slug === 'fashion').name).toBe('Fashion & Clothing');
    expect(rows.find(row => row.slug === 'additional-marketplace-departments')).toMatchObject({ id: 2, name: 'More Finds' });
    expect(rows.filter(row => row.parent_id === 2)).toHaveLength(16);
    expect(rows.filter(row => row.name === 'Baby Clothing')).toHaveLength(2);
    const child = rows.find(row => row.slug === 'electronics--drones'); child.name = 'Custom drones'; child.is_active = false;
    rows.find(row => row.id === 2).name = 'Custom collection';
    await seedMarketplaceCategories(db as never, 1);
    expect(rows.find(row => row.slug === 'electronics--drones')).toMatchObject({ name: 'Custom drones', is_active: false });
    expect(rows.find(row => row.id === 2).name).toBe('Custom collection');
    expect(new Set(rows.map(row => row.slug)).size).toBe(rows.length);
  });
});

it('guards category management routes with a Super Admin role check', async () => {
  const { readFileSync } = await import('node:fs');
  const routes = readFileSync('src/routes/product.routes.ts', 'utf8');
  for (const route of ["router.get('/categories/manage'", "router.post('/categories'", "router.patch('/categories/:id'"]) {
    const line = routes.split('\n').find(entry => entry.includes(route));
    expect(line).toContain('authenticate');
    expect(line).toContain("requireRoles('SUPER_ADMIN')");
  }
});
