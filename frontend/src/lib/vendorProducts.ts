import api from '@/lib/api';

/** Product Management Engine client — talks to /api/v1/vendor-products + /api/v1/admin-products. */

export interface VendorProductRow {
  id: number; name: string; slug: string; sku: string | null; image: string | null;
  category: { id: number; name: string } | null; productType: string; saleMode: string;
  price: string | number; salePrice: string | number | null; currency: string;
  stock: number; reserved: number; lowStock: boolean; status: string; isFeatured: boolean;
  qualityScore: number; views: number; sales: number;
  rating: string | number; ratingCount: number;
  scheduledAt: string | null; updatedAt: string; createdAt: string;
}

export interface VendorStats {
  total: number; published: number; pendingApproval: number; drafts: number; rejected: number;
  scheduled: number; archived: number; suspended: number; outOfStock: number; lowStock: number;
  totalViews: number; totalUnitsSold: number;
}

export interface CategoryNode { id: number; name: string; slug: string; icon: string | null; parentId: number | null; children: CategoryNode[] }
export interface CategoryAttributeDef {
  id: number; category_id: number; name: string; field_type: string; unit: string | null;
  options: string[] | null; is_required: boolean; is_searchable: boolean; is_filterable: boolean;
  sort_order: number; help_text: string | null;
}
export interface PostingLimits {
  maxImages: number; maxVideos: number; maxDocuments: number;
  maxImageMb: number; maxVideoMb: number; maxDocumentMb: number;
  maxProductsPerVendor: number | null; requireApproval: boolean; allowedProductTypes: string[] | null;
}
export interface ProcessedImage {
  url: string; variants: { thumb: string; medium: string; large: string; avif?: string };
  contentHash: string; width: number; height: number; sizeBytes: number;
}

const data = <T>(p: Promise<{ data: { data: T } }>) => p.then((r) => r.data.data);

export const vendorProductsApi = {
  stats: () => data<VendorStats>(api.get('/vendor-products/stats')),
  limits: () => data<PostingLimits>(api.get('/vendor-products/limits')),
  capabilities: () => data<{ backgroundRemovalConfigured: boolean; barcodeExternalConfigured: boolean; ai: { available: boolean; model?: string }; limits: PostingLimits }>(api.get('/vendor-products/capabilities')),
  categories: () => data<CategoryNode[]>(api.get('/vendor-products/categories/tree')),
  categoryAttributes: (categoryId: number) => data<CategoryAttributeDef[]>(api.get(`/vendor-products/categories/${categoryId}/attributes`)),
  list: (params: Record<string, unknown>) => api.get('/vendor-products', { params }).then((r) => ({
    items: (r.data.data ?? []) as VendorProductRow[],
    pagination: (r.data.meta?.pagination ?? { total: 0, totalPages: 1 }) as { total: number; totalPages: number; page: number; limit: number },
  })),
  detail: (id: number) => data<{ product: Record<string, unknown> & { id: number }; quality: { score: number; checks: Array<{ key: string; label: string; points: number; maxPoints: number; passed: boolean; fix?: string }> } }>(api.get(`/vendor-products/${id}`)),
  save: (payload: Record<string, unknown>) => data<{ product: { id: number }; quality: { score: number } }>(api.post('/vendor-products', payload)),
  duplicate: (id: number) => data<{ product: { id: number } }>(api.post(`/vendor-products/${id}/duplicate`)),
  publish: (id: number, action: string, opts: { scheduledAt?: string; note?: string } = {}) =>
    data<{ product: { id: number; status: string }; routedToReview: boolean }>(api.post(`/vendor-products/${id}/publish`, { action, ...opts })),
  publishCheck: (id: number) => data<{ ok: boolean; missing: string[] }>(api.get(`/vendor-products/${id}/publish-check`)),
  bulk: (productIds: number[], action: Record<string, unknown>) =>
    data<{ requested: number; owned: number; affected: number }>(api.post('/vendor-products/bulk', { productIds, action })),

  drafts: () => data<Array<{ id: number; title: string; product_id: number | null; step: number; updated_at: string }>>(api.get('/vendor-products/drafts')),
  getDraft: (id: number) => data<{ id: number; title: string; product_id: number | null; step: number; payload: Record<string, unknown> }>(api.get(`/vendor-products/drafts/${id}`)),
  saveDraft: (payload: Record<string, unknown>) => data<{ id: number }>(api.post('/vendor-products/drafts', payload)),
  deleteDraft: (id: number) => data(api.delete(`/vendor-products/drafts/${id}`)),

  combinations: (axes: Array<{ name: string; values: string[] }>) =>
    data<Array<{ name: string; attributes: Record<string, string> }>>(api.post('/vendor-products/variations/combinations', { axes })),

  mediaLibrary: (params: Record<string, unknown>) => api.get('/vendor-products/media', { params }).then((r) => ({
    items: (r.data.data ?? []) as Array<Record<string, unknown>>,
    pagination: (r.data.meta?.pagination ?? { total: 0, totalPages: 1 }) as { total: number; totalPages: number },
  })),
  uploadImage: (file: File, onProgress?: (pct: number) => void) => {
    const form = new FormData(); form.append('file', file);
    return data<ProcessedImage>(api.post('/vendor-products/media/upload-image', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => { if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100)); },
    }));
  },
  cropImage: (file: File, region: { x: number; y: number; width: number; height: number }) => {
    const form = new FormData(); form.append('file', file);
    Object.entries(region).forEach(([k, v]) => form.append(k, String(v)));
    return data<ProcessedImage>(api.post('/vendor-products/media/crop-image', form, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },
  removeBackground: (file: File) => {
    const form = new FormData(); form.append('file', file);
    return data<ProcessedImage>(api.post('/vendor-products/media/remove-background', form, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },
  uploadFile: (file: File, kind: string, onProgress?: (pct: number) => void) => {
    const form = new FormData(); form.append('file', file); form.append('kind', kind);
    return data<{ url: string; name?: string; sizeBytes?: number; mimeType?: string }>(api.post('/vendor-products/media/upload-file', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => { if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100)); },
    }));
  },
  reorderMedia: (productId: number, orderedMediaIds: number[], primaryMediaId?: number) =>
    data(api.post(`/vendor-products/${productId}/media/reorder`, { orderedMediaIds, primaryMediaId })),
  updateMedia: (mediaId: number, patch: Record<string, unknown>) => data(api.patch(`/vendor-products/media/${mediaId}`, patch)),
  deleteMedia: (mediaId: number) => data(api.delete(`/vendor-products/media/${mediaId}`)),

  adjustInventory: (productId: number, payload: Record<string, unknown>) => data(api.post(`/vendor-products/${productId}/inventory/adjust`, payload)),
  inventoryHistory: (productId: number) => data<Array<Record<string, unknown>>>(api.get(`/vendor-products/${productId}/inventory/history`)),
  warehouses: () => data<Array<Record<string, unknown>>>(api.get('/vendor-products/warehouses')),
  createWarehouse: (payload: Record<string, unknown>) => data(api.post('/vendor-products/warehouses', payload)),
  warehouseStock: () => data<Array<Record<string, unknown>>>(api.get('/vendor-products/warehouses/stock')),
  upsertWarehouseStock: (payload: Record<string, unknown>) => data(api.post('/vendor-products/warehouses/stock', payload)),
  transfers: () => data<Array<Record<string, unknown>>>(api.get('/vendor-products/warehouses/transfers')),
  createTransfer: (payload: Record<string, unknown>) => data(api.post('/vendor-products/warehouses/transfers', payload)),
  completeTransfer: (id: number) => data(api.post(`/vendor-products/warehouses/transfers/${id}/complete`)),

  analytics: (params: Record<string, unknown> = {}) =>
    data<{ totals: { views: number; addToCart: number; purchases: number; revenue: number; unitsSold: number }; products: Array<{ productId: number; name: string; views: number; addToCart: number; purchases: number; revenue: number; unitsSold: number; conversionRate: number; rating: string | number; ratingCount: number }>; dailyViews: Array<{ date: string; count: number }> }>(api.get('/vendor-products/analytics/overview', { params })),
  reviews: (params: Record<string, unknown>) => api.get('/vendor-products/reviews', { params }).then((r) => ({
    items: (r.data.data ?? []) as Array<Record<string, unknown>>,
    questions: (r.data.meta?.questions ?? []) as Array<Record<string, unknown>>,
    pagination: (r.data.meta?.pagination ?? { total: 0, totalPages: 1 }) as { total: number; totalPages: number },
  })),
  replyReview: (reviewId: number, reply: string) => data(api.post(`/vendor-products/reviews/${reviewId}/reply`, { reply })),
  answerQuestion: (productId: number, questionId: number, answer: string) =>
    data(api.post(`/products/${productId}/questions/${questionId}/answers`, { answer })),
  promotions: () => data<Array<Record<string, unknown>>>(api.get('/vendor-products/promotions')),
  createPromotion: (payload: Record<string, unknown>) => data(api.post('/vendor-products/promotions', payload)),

  seoSuggest: (payload: Record<string, unknown>) => data<Record<string, unknown>>(api.post('/vendor-products/seo/suggest', payload)),
  aiAssist: (task: string, context: Record<string, unknown>) =>
    data<{ suggestion: string; model: string }>(api.post('/vendor-products/ai/assist', { task, context })),
  barcode: (code: string) =>
    data<{ code: string; validCheckDigit: boolean | null; local: { productId: number; name: string; matchedVia: string } | null; external: unknown; externalProviderConfigured: boolean }>(api.get(`/vendor-products/barcode/${encodeURIComponent(code)}`)),

  importJobs: () => data<Array<Record<string, unknown>>>(api.get('/vendor-products/import/jobs')),
  importJob: (id: number) => data<Record<string, unknown>>(api.get(`/vendor-products/import/jobs/${id}`)),
  startImportFile: (file: File, mode: string) => {
    const form = new FormData(); form.append('file', file); form.append('mode', mode);
    return data<Record<string, unknown>>(api.post('/vendor-products/import', form, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },
  startImportCsv: (csv: string, mode: string) => {
    const form = new FormData(); form.append('csv', csv); form.append('mode', mode);
    return data<Record<string, unknown>>(api.post('/vendor-products/import', form, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },
  confirmImport: (id: number) => data(api.post(`/vendor-products/import/jobs/${id}/confirm`)),
  exportProducts: (format: 'csv' | 'xlsx', status?: string) => data<{ url: string; count: number }>(api.post('/vendor-products/export', { format, status })),
  startSync: (payload: Record<string, unknown>) => data<Record<string, unknown>>(api.post('/vendor-products/sync', payload)),
  templateUrl: '/api/v1/vendor-products/import/template',
};

export const adminProductsApi = {
  stats: () => data<{ byStatus: Record<string, number>; pendingApproval: number; pendingPromotions: number; total: number }>(api.get('/admin-products/stats')),
  list: (params: Record<string, unknown>) => api.get('/admin-products', { params }).then((r) => ({
    items: (r.data.data ?? []) as Array<Record<string, unknown>>,
    pagination: (r.data.meta?.pagination ?? { total: 0, totalPages: 1 }) as { total: number; totalPages: number },
  })),
  detail: (id: number) => data<{ product: Record<string, unknown>; quality: { score: number } }>(api.get(`/admin-products/${id}`)),
  save: (id: number, payload: Record<string, unknown>) => data<{ product: { id: number }; quality: { score: number } }>(api.put(`/admin-products/${id}`, payload)),
  moderate: (id: number, action: string, note?: string) => data(api.post(`/admin-products/${id}/moderate`, { action, note })),
  replaceDemoVendor: (id: number, vendorId: number, note: string) => data(api.post(`/admin-products/${id}/replace-demo-vendor`, { vendorId, note })),
  vendorHistory: (vendorId: number) => data(api.get(`/admin-products/vendors/${vendorId}/history`)),
  limits: () => data<PostingLimits>(api.get('/admin-products/limits')),
  updateLimits: (patch: Record<string, unknown>) => data(api.put('/admin-products/limits', patch)),
  promotions: (status?: string) => data<Array<Record<string, unknown>>>(api.get('/admin-products/promotions', { params: status ? { status } : {} })),
  decidePromotion: (id: number, approve: boolean, note?: string) => data(api.post(`/admin-products/promotions/${id}/decide`, { approve, note })),
  upsertAttribute: (payload: Record<string, unknown>) => data(api.post('/admin-products/categories/attributes', payload)),
  deleteAttribute: (id: number) => data(api.delete(`/admin-products/categories/attributes/${id}`)),
};

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft', ACTIVE: 'Live', PUBLISHED: 'Published', FEATURED: 'Featured', APPROVED: 'Approved',
  PENDING_REVIEW: 'Pending approval', REJECTED: 'Rejected', SCHEDULED: 'Scheduled', SUSPENDED: 'Suspended',
  INACTIVE: 'Inactive', OUT_OF_STOCK: 'Out of stock', ARCHIVED: 'Archived', SOLD: 'Sold', EXPIRED: 'Expired',
};
