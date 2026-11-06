import { describe, expect, it } from 'vitest';
import { normalizeHomeCategories } from '@/lib/homeCategories';

describe('homepage category read model', () => {
  it('keeps API order, saved icons and nested subcategories without duplicating flat child rows', () => {
    const child = { id: 20, name: 'Cameras', slug: 'cameras', icon: '📷', parent_id: 2 };
    const payload = [
      { id: 2, name: 'Electronics', slug: 'electronics', icon: '📱', parent_id: null, children: [child] },
      { id: 1, name: 'Home & Living', slug: 'home-living', icon: null, parent_id: null, children: [] },
      child,
      { id: 21, name: 'Televisions', slug: 'televisions', parent_id: 2 },
    ];
    const result = normalizeHomeCategories(payload);
    expect(result.map(category => category.id)).toEqual([2, 1]);
    expect(result[0].icon).toBe('📱');
    expect(result[0].children).toEqual([
      { id: 20, name: 'Cameras', slug: 'cameras', icon: '📷', parent_id: 2, children: [] },
      { id: 21, name: 'Televisions', slug: 'televisions', icon: '🏷️', parent_id: 2, children: [] },
    ]);
    expect(result[1].icon).toBe('🛋️');
    expect(payload[0]).toMatchObject({ children: [child] });
  });

  it('merges children supplied only in flat rows and ignores hidden or orphaned rows', () => {
    const result = normalizeHomeCategories([
      { id: 1, name: 'Department', slug: 'department' },
      { id: 2, name: 'Child', slug: 'child', parent_id: 1 },
      { id: 3, name: 'Hidden child', slug: 'hidden', parent_id: 1, is_active: false },
      { id: 4, name: 'Orphan', slug: 'orphan', parent_id: 99 },
      { id: 5, name: 'Hidden department', slug: 'hidden-root', is_active: false },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].children?.map(child => child.id)).toEqual([2]);
  });

  it('never manufactures categories for empty or malformed responses', () => {
    for (const payload of [[], null, undefined, {}, 'categories', [{ id: -1, name: 'Demo' }, { id: 1, name: '' }]]) {
      expect(normalizeHomeCategories(payload)).toEqual([]);
    }
  });
});
