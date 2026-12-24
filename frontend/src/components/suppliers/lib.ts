import api from '@/lib/api';

export type SupplierType = 'MANUFACTURER' | 'WHOLESALE' | 'DISTRIBUTOR' | 'DROPSHIPPING' | 'IMPORTER_EXPORTER' | 'BRAND_OWNER' | 'RETAIL_VENDOR';

export interface Profile {
  id: number; user_id: number; supplier_type: SupplierType; status: string; status_reason: string | null; business_name: string; country: string;
  registration_number: string; tax_id: string | null; address: string; website: string | null; business_email: string; business_phone: string;
  representative_name: string; representative_title: string | null; manufacturing_categories: string[]; product_categories: string[];
  capabilities: string | null; export_experience: string | null; shipping_capabilities: string | null; payment_methods: string[]; submitted_at: string | null;
}
export interface SupplierDoc { id: string; doc_type: string; file_name: string; status: string; size: number; created_at: string }
export interface Terms { lead_time_days: number; dispatch_days: number; hs_code: string | null; certifications: string[]; ship_to: string[]; return_terms: string }
export interface TypeRule { fields: string[]; documents: string[]; wholesale: boolean }

export const label = (value: string) => value.replace(/^document:/, 'document: ').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const toList = (value: string) => value.split(',').map((v) => v.trim()).filter(Boolean);
export const countryName = (code: string) => {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code; } catch { return code; }
};

/** Verification files are private, so they are fetched with the session and then saved. */
export async function saveDocument(path: string, fileName: string) {
  const res = await api.get(path, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName; a.click();
  URL.revokeObjectURL(url);
}
