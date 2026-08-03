import { describe, it, expect } from 'vitest';
import { getPagination, paginationMeta } from '../src/utils/pagination.js';

describe('pagination utils', () => {
  it('clamps page to >= 1', () => {
    expect(getPagination({ page: 0 }).page).toBe(1);
    expect(getPagination({ page: -5 }).page).toBe(1);
  });

  it('clamps limit to 1..100', () => {
    expect(getPagination({ limit: 0 }).limit).toBe(1);
    expect(getPagination({ limit: 500 }).limit).toBe(100);
    expect(getPagination({ limit: 25 }).limit).toBe(25);
  });

  it('computes skip correctly', () => {
    expect(getPagination({ page: 3, limit: 20 }).skip).toBe(40);
  });

  it('builds pagination meta', () => {
    expect(paginationMeta(2, 20, 95)).toEqual({
      pagination: { page: 2, limit: 20, total: 95, totalPages: 5 },
    });
  });
});
