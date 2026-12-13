import type { Term } from './shared';
export const kinds = ['RENEW_USE', 'RENEW_SUPPORT', 'RENEW_UPDATE', 'ADD_SEATS'] as const;
export type AddOn = { kind: (typeof kinds)[number]; amount: string; unit?: 'DAY' | 'MONTH'; count: number };
export const names = {
  RENEW_USE: 'Usage',
  RENEW_SUPPORT: 'Support',
  RENEW_UPDATE: 'Software updates',
  ADD_SEATS: 'Activation slots',
};
export const quantity = (o: AddOn) =>
  `${o.count} ${o.kind === 'ADD_SEATS' ? 'slot' : o.unit?.toLowerCase()}${o.count === 1 ? '' : 's'}`;
export type Terms = {
  upgradeFromRevisionId?: number;
  addOns?: AddOn[];
  name: string;
  type: string;
  activation: { limit: number | null; environments: string[] };
  price: { currency: string; amount: string };
  use: Term;
  support: Term;
  updates: Term;
  terms: string;
  refundPolicy: string;
  responsePolicy?: string;
  documentationUrl?: string;
  delivery?: { days: number | null; maxDownloads: number | null };
};
