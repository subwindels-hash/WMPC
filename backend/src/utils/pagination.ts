// ---- Shared pagination helpers ----

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export function getPagination(query: PaginationParams): { page: number; limit: number; skip: number } {
  const page = Math.max(1, Number(query.page) || 1);
  const rawLimit = query.limit === undefined ? 20 : Number(query.limit);
  const limit = Math.min(100, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 20));
  return { page, limit, skip: (page - 1) * limit };
}

export function paginationMeta(page: number, limit: number, total: number) {
  return {
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

