export interface Fitment {
  make?: string | null; model?: string | null; year_from?: number | null; year_to?: number | null; engine_type?: string | null; trim?: string | null;
  engine_cc?: number | null; oem_number?: string | null; part_number?: string | null; bicycle_type?: string | null; frame_size?: string | null;
  wheel_size?: string | null; specs?: string | null;
}
export interface Department { id: number; name: string; slug: string; children: Array<{ id: number; name: string; slug: string }> }
export interface CatalogRow { id: number; kind: string; make: string; model: string; year_from: number | null; year_to: number | null; is_active: boolean }

export const KINDS: Array<[string, string]> = [['AUTOMOTIVE', 'Car'], ['MOTORCYCLE', 'Motorcycle'], ['BICYCLE', 'Bicycle']];
export const LISTING_TYPES: Array<[string, string]> = [
  ['AUTOMOTIVE_PART', 'Automotive part'], ['AUTOMOTIVE_ACCESSORY', 'Automotive accessory'], ['MOTORCYCLE_PART', 'Motorcycle part'],
  ['BICYCLE', 'Bicycle'], ['BICYCLE_PART', 'Bicycle part'],
];
export const PART_CONDITIONS: Array<[string, string]> = [
  ['NEW', 'Brand New'], ['FOREIGN_USED', 'Foreign Used'], ['NIGERIAN_USED', 'Nigerian Used'], ['REFURBISHED', 'Refurbished'], ['USED', 'Used'],
];
export const conditionName = (value: string) => PART_CONDITIONS.find(([v]) => v === value)?.[1] ?? value;
export const kindOfType = (type: string) => (type.startsWith('MOTORCYCLE') ? 'MOTORCYCLE' : type.startsWith('BICYCLE') ? 'BICYCLE' : 'AUTOMOTIVE');

export function describeFitment(f: Fitment): string {
  const years = f.year_from || f.year_to ? `${f.year_from ?? '…'}–${f.year_to ?? '…'}` : '';
  return [
    f.make, f.model, years, f.trim, f.engine_type, f.engine_cc ? `${f.engine_cc} cc` : '', f.bicycle_type,
    f.frame_size ? `frame ${f.frame_size}` : '', f.wheel_size ? `wheel ${f.wheel_size}` : '',
    f.oem_number ? `OEM ${f.oem_number}` : '', f.part_number ? `part no. ${f.part_number}` : '', f.specs,
  ].filter(Boolean).join(' · ');
}
