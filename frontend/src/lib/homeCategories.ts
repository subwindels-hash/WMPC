import { categoryIcon } from './categoryIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';

type CategoryRow = Record<string, unknown>;

function isCategory(row: unknown): row is CategoryRow {
  if (!row || typeof row !== 'object') return false;
  const value = row as CategoryRow;
  return Number.isSafeInteger(value.id) && Number(value.id) > 0
    && typeof value.name === 'string' && value.name.trim().length > 0
    && value.is_active !== false;
}

function toHomeCategory(row: CategoryRow, parentId: number | null = null): HomeCategory {
  const slug = typeof row.slug === 'string' ? row.slug : '';
  const name = String(row.name).trim();
  return {
    id: Number(row.id),
    name,
    slug,
    icon: categoryIcon(slug, name, typeof row.icon === 'string' ? row.icon : null),
    ...(typeof row.image === 'string' ? { image: row.image } : {}),
    parent_id: parentId,
    children: [],
  };
}

/**
 * Normalize the public category read model for every homepage navigation surface.
 * The API returns active departments AND their children as flat rows, with the
 * same children nested on each department. Merge both representations without
 * duplicating a child, preserve API order, and resolve its saved category icon.
 * This is deliberately data-only: an empty catalog never becomes demo content.
 */
export function normalizeHomeCategories(payload: unknown): HomeCategory[] {
  if (!Array.isArray(payload)) return [];
  const rows = payload.filter(isCategory);
  const roots = new Map<number, HomeCategory>();
  for (const row of rows) {
    if (row.parent_id !== null && row.parent_id !== undefined) continue;
    const category = toHomeCategory(row);
    if (!roots.has(category.id)) roots.set(category.id, category);
  }

  function addChildren(parent: HomeCategory, candidates: unknown[]) {
    const children = new Map((parent.children ?? []).map(child => [child.id, child]));
    for (const row of candidates) {
      if (!isCategory(row) || Number(row.id) === parent.id) continue;
      if (row.parent_id != null && Number(row.parent_id) !== parent.id) continue;
      const id = Number(row.id);
      if (!children.has(id)) children.set(id, toHomeCategory(row, parent.id));
    }
    parent.children = [...children.values()];
  }

  for (const row of rows) {
    const root = roots.get(Number(row.id));
    if (root && Array.isArray(row.children)) addChildren(root, row.children);
  }
  for (const row of rows) {
    if (row.parent_id == null) continue;
    const parent = roots.get(Number(row.parent_id));
    if (parent) addChildren(parent, [row]);
  }
  return [...roots.values()];
}
