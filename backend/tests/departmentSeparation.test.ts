/**
 * Department separation (2026-10-31) — unit tests for the pure classification
 * and where-builder logic in department.service.ts.
 *
 * The homepage must show only general marketplace products; food listings and
 * professional service listings are filtered out at the SQL level by the
 * where fragments built here (never by frontend hiding).
 */
import { describe, it, expect } from 'vitest';
import { Prisma } from '@prisma/client';
import {
  classifyProductDepartment,
  departmentCategoryIds,
  foodDepartmentWhere,
  marketplaceDepartmentWhere,
  normalizeDepartment,
  servicesDepartmentWhere,
  applyDepartmentWhere,
  invalidateDepartmentCategoryCache,
} from '../src/services/department.service.js';

const FOOD_IDS = [156, 437, 617];
const SERVICE_IDS = [401, 630, 631];

describe('normalizeDepartment', () => {
  it('accepts the four departments case-insensitively', () => {
    expect(normalizeDepartment('FOOD')).toBe('food');
    expect(normalizeDepartment(' Services ')).toBe('services');
    expect(normalizeDepartment('marketplace')).toBe('marketplace');
    expect(normalizeDepartment('all')).toBe('all');
  });

  it('falls back for unknown values', () => {
    expect(normalizeDepartment('nope')).toBe('marketplace');
    expect(normalizeDepartment(undefined)).toBe('marketplace');
    expect(normalizeDepartment(42)).toBe('marketplace');
    expect(normalizeDepartment('nope', 'all')).toBe('all');
  });
});

describe('classifyProductDepartment', () => {
  it('classifies food by food_attributes, vendor type or category tree', () => {
    expect(classifyProductDepartment({ food_attributes: { prep_time_minutes: 20 } }, FOOD_IDS, SERVICE_IDS)).toBe('food');
    expect(classifyProductDepartment({ vendor_type: 'FOOD' }, FOOD_IDS, SERVICE_IDS)).toBe('food');
    expect(classifyProductDepartment({ category_id: 617 }, FOOD_IDS, SERVICE_IDS)).toBe('food');
  });

  it('classifies professional services by type, vendor type or category tree', () => {
    expect(classifyProductDepartment({ product_type: 'SERVICE' }, FOOD_IDS, SERVICE_IDS)).toBe('services');
    expect(classifyProductDepartment({ product_type: 'BOOKING' }, FOOD_IDS, SERVICE_IDS)).toBe('services');
    expect(classifyProductDepartment({ vendor_type: 'SERVICE' }, FOOD_IDS, SERVICE_IDS)).toBe('services');
    expect(classifyProductDepartment({ category_id: 631 }, FOOD_IDS, SERVICE_IDS)).toBe('services');
  });

  it('classifies everything else as general marketplace', () => {
    expect(classifyProductDepartment({ product_type: 'PHYSICAL', category_id: 1, vendor_type: 'GENERAL' }, FOOD_IDS, SERVICE_IDS)).toBe('marketplace');
    expect(classifyProductDepartment({ product_type: 'DIGITAL' }, FOOD_IDS, SERVICE_IDS)).toBe('marketplace');
    // A category merely NAMED like food but outside the food roots stays general.
    expect(classifyProductDepartment({ product_type: 'PHYSICAL', category_id: 128 }, FOOD_IDS, SERVICE_IDS)).toBe('marketplace');
  });

  it('food wins over services when both signals exist (food vendor selling a service-typed row)', () => {
    expect(classifyProductDepartment({ product_type: 'SERVICE', food_attributes: {} }, FOOD_IDS, SERVICE_IDS)).toBe('food');
  });
});

describe('department where-builders', () => {
  it('marketplace filter excludes SERVICE/BOOKING types, service extensions, food attributes, FOOD/SERVICE vendors and department categories', () => {
    const where = marketplaceDepartmentWhere(FOOD_IDS, SERVICE_IDS) as { AND: Record<string, unknown>[] };
    expect(Array.isArray(where.AND)).toBe(true);
    const json = JSON.stringify(where);
    expect(json).toContain('"notIn":["SERVICE","BOOKING"]');
    expect(json).toContain('"is":null'); // service_extension
    expect(json).toContain('"notIn":["FOOD","SERVICE"]');
    expect(json).toContain('"notIn":[156,437,617,401,630,631]');
    expect(json).toContain('"category_id":null'); // uncategorized products remain marketplace-visible
    // food_attributes must be DB-NULL (Prisma.DbNull sentinel), not JSON null.
    const foodClause = where.AND.find((clause) => 'food_attributes' in (clause as object)) as { food_attributes: { equals: unknown } };
    expect(foodClause.food_attributes.equals).toBe(Prisma.DbNull);
  });

  it('food filter includes food categories, food attributes and FOOD vendors', () => {
    const json = JSON.stringify(foodDepartmentWhere(FOOD_IDS));
    expect(json).toContain('"in":[156,437,617]');
    expect(json).toContain('"not":'); // food_attributes not null (DbNull serialized)
    expect(json).toContain('"in":["FOOD"]');
  });

  it('services filter includes SERVICE/BOOKING types, service extension, SERVICE vendors and service categories', () => {
    const json = JSON.stringify(servicesDepartmentWhere(SERVICE_IDS));
    expect(json).toContain('"in":["SERVICE","BOOKING"]');
    expect(json).toContain('"isNot":null');
    expect(json).toContain('"in":["SERVICE"]');
    expect(json).toContain('"in":[401,630,631]');
  });

  it('applyDepartmentWhere AND-merges without dropping existing clauses', () => {
    const base = { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' }, OR: [{ name: { contains: 'x' } }] };
    const filter = foodDepartmentWhere(FOOD_IDS);
    const merged = applyDepartmentWhere(base, filter) as typeof base & { AND: unknown[] };
    expect(merged.status).toBe('ACTIVE');
    expect(merged.vendor).toEqual({ account_status: 'ACTIVE' });
    expect(merged.OR).toHaveLength(1);
    expect(merged.AND).toEqual([filter]);
  });

  it('applyDepartmentWhere is a no-op for null filter (department=all)', () => {
    const base = { status: 'ACTIVE' };
    expect(applyDepartmentWhere(base, null)).toBe(base);
  });
});

describe('departmentCategoryIds (category tree resolution)', () => {
  const fakeDb = (rows: Array<{ id: number; slug: string; parent_id: number | null }>) => ({
    productCategory: {
      findMany: async () => rows,
    },
  });

  it('collects roots and all descendants of the department roots', async () => {
    invalidateDepartmentCategoryCache();
    const rows = [
      { id: 1, slug: 'electronics', parent_id: null },
      { id: 156, slug: 'food-drinks', parent_id: null },
      { id: 157, slug: 'food-drinks--fresh-fruits', parent_id: 156 },
      { id: 158, slug: 'food-drinks--fresh-vegetables', parent_id: 156 },
      { id: 437, slug: 'food-restaurants-catering', parent_id: null },
      { id: 617, slug: 'food-restaurants-catering--nigerian-restaurants--prepared-meals', parent_id: 440 },
      { id: 440, slug: 'food-restaurants-catering--nigerian-restaurants', parent_id: 437 },
      { id: 401, slug: 'services-professional-services', parent_id: null },
      { id: 630, slug: 'services-professional-services--electronics-repairs', parent_id: 401 },
      { id: 631, slug: 'services-professional-services--electronics-repairs--phone-laptop-repair', parent_id: 630 },
      { id: 128, slug: 'kitchen-dining--food-storage-containers', parent_id: 119 },
      { id: 119, slug: 'kitchen-dining', parent_id: null },
    ];
    const food = await departmentCategoryIds(fakeDb(rows) as never, 'food');
    expect(food.sort((a, b) => a - b)).toEqual([156, 157, 158, 437, 440, 617]);
    const services = await departmentCategoryIds(fakeDb(rows) as never, 'services');
    expect(services.sort((a, b) => a - b)).toEqual([401, 630, 631]);
    // "Food Storage Containers" under Kitchen & Dining is NOT food.
    expect(food).not.toContain(128);
  });
});

// Silence the unused-import lint for Prisma (used only as a namespace check).
void Prisma;
