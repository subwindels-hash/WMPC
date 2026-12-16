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
export type LegalPolicy = {
  version: 1;
  commercialUse: 'PROHIBITED' | 'OWN_BUSINESS' | 'CLIENT_WORK';
  redistribution: 'PROHIBITED' | 'EMBEDDED_ONLY';
  resale: 'PROHIBITED';
  transfer: 'PROHIBITED' | 'ONE_GIFT_AFTER_30_DAYS';
  enterprise: 'NOT_INCLUDED' | 'NAMED_MEMBERS';
  termination: string;
  noticeDays: number;
  cureDays: number;
  changeSummary: string;
};
export type Terms = {
  legalPolicy?: LegalPolicy;
  upgradeFromRevisionId?: number;
  addOns?: AddOn[];
  name: string;
  type: string;
  activation: { limit: number | null; environments: string[] };
  price: { currency: string; amount: string };
  use: Term;
  support: Term;
  updates: Term;
  offlineGraceHours?: number;
  terms: string;
  refundPolicy: string;
  responsePolicy?: string;
  documentationUrl?: string;
  delivery?: { days: number | null; maxDownloads: number | null };
};
