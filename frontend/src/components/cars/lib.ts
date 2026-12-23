import { formatPrice } from '@/lib/constants';

export interface Seller {
  id: number; sellerType: 'INDIVIDUAL' | 'DEALERSHIP'; displayName: string; city: string; state: string | null;
  country: string; verified: boolean; about: string | null; memberSince: string; listings?: number;
}
export interface VehicleImage { url: string; kind: 'EXTERIOR' | 'INTERIOR' | 'SPIN' }
export interface Vehicle {
  id: number; slug: string; title: string; make: string; model: string; trim: string | null; year: number; price: number; currency: string;
  condition: string; category_id?: number | null; body_type: string; transmission: string; fuel_type: string; mileage_km: number; color: string; city: string; state: string | null; country: string;
  availability: 'AVAILABLE' | 'RESERVED' | 'SOLD'; featured: boolean; is_demo: boolean; images: VehicleImage[]; seller: Seller; vinMasked: string | null;
  [key: string]: unknown;
}

export const CONDITIONS = ['BRAND_NEW', 'FOREIGN_USED', 'NIGERIAN_USED', 'USED'];
export const BODY_TYPES = ['SEDAN', 'SUV', 'COUPE', 'HATCHBACK', 'PICKUP', 'WAGON', 'VAN', 'CONVERTIBLE', 'TRUCK', 'BUS', 'MOTORCYCLE'];
export const TRANSMISSIONS = ['AUTOMATIC', 'MANUAL'];
export const FUEL_TYPES = ['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID'];
export const DRIVETRAINS = ['FWD', 'RWD', 'AWD', '4WD'];
export const CURRENCIES = ['NGN', 'USD', 'GBP', 'EUR'];
export const COUNTRIES: Array<[string, string]> = [['NG', 'Nigeria'], ['US', 'United States'], ['GB', 'United Kingdom'], ['GH', 'Ghana'], ['KE', 'Kenya'], ['ZA', 'South Africa'], ['AE', 'United Arab Emirates'], ['CA', 'Canada'], ['DE', 'Germany'], ['FR', 'France']];

/** General guidance only; buyers must confirm current rules with the authority. */
export const COUNTRY_NOTES: Record<string, string> = {
  NG: 'Check customs duty clearance papers, vehicle licence, proof of ownership and roadworthiness before paying. Imported used vehicles are subject to Nigeria Customs age and duty rules.',
  GB: 'Check the V5C logbook, MOT history and vehicle tax. Imports must be declared to HMRC and registered with the DVLA.',
  US: 'Check the title, odometer disclosure and your state registration and emissions requirements.',
  DE: 'Check registration documents (Zulassungsbescheinigung) and the current HU inspection.',
  FR: 'Check the certificat d’immatriculation and contrôle technique.',
};
export const countryNote = (code: string) => COUNTRY_NOTES[code] ?? 'Confirm import duty, registration and inspection rules with the authority in your country before buying.';

export const label = (value: unknown) => String(value ?? '').split('_').map((w) => (['SUV', 'FWD', 'RWD', 'AWD', '4WD'].includes(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
export const money = (amount: unknown, currency = 'NGN') => formatPrice(amount, currency);
export const km = (value: number) => `${value.toLocaleString()} km`;

export function errorText(error: unknown): string {
  const e = error as { response?: { data?: { error?: { message?: string } } }; message?: string };
  return e?.response?.data?.error?.message || e?.message || 'Something went wrong. Please try again.';
}

export const gold = 'inline-flex items-center justify-center rounded-md bg-[#c9a227] px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-[#d8b84a] disabled:cursor-not-allowed disabled:opacity-50';
export const silver = 'inline-flex items-center justify-center rounded-md border border-silver-300 bg-gradient-to-b from-white to-silver-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:to-silver-300 disabled:opacity-50';
export const input = 'w-full rounded-md border border-silver-300 bg-white px-3 py-2 text-sm text-slate-900';
export const panel = 'rounded-xl border border-silver-300 bg-white p-4 shadow-sm';

/** Unconverted amount, for orders, settlement and administration where the figure must match the ledger. */
export const exact = (amount: unknown, currency = 'NGN') => `${currency} ${Number(amount).toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
