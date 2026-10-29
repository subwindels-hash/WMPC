/** Public catalogue concepts, not issued-card identities or redemption secrets. */
export function isGiftCardQuery(value: string): boolean {
  return /\bgift\s*(?:cards?|vouchers?|certificates?)\b/i.test(value.replace(/[-_]/g, ' ')) || (/\bvouchers?\b/i.test(value) && !/\b(discount|promo|coupon)\b/i.test(value));
}
export function normalizeCatalogueQuery(value: string): string {
  const canonical = value.replace(/gift[\s_-]*(?:cards?|vouchers?|certificates?)/gi, 'gift card');
  return (isGiftCardQuery(value) ? canonical.replace(/\bvouchers?\b/gi, 'gift card') : canonical).replace(/\bdigital (?=gift card)/gi, '').trim();
}
export function giftCardSelection(message: string): { currency?: string; denomination?: number } {
  const currency = /₦|\bnaira\b/i.test(message) ? 'NGN' : message.match(/\b(NGN|USD|CAD|AUD|GBP|EUR|GHS|KES|ZAR|AED|INR)\b/i)?.[1]?.toUpperCase();
  const match = message.match(/(?:₦|\b(?:NGN|USD|CAD|AUD|GBP|EUR|GHS|KES|ZAR|AED|INR)\s*)?\b(\d[\d,]*(?:\.\d{1,2})?)\s*(k|thousand|million)?\b/i);
  const number = match ? Number(match[1].replace(/,/g, '')) * (/^(k|thousand)$/i.test(match[2] ?? '') ? 1000 : match[2]?.toLowerCase() === 'million' ? 1000000 : 1) : undefined;
  return { ...(currency ? { currency } : {}), ...(number != null && Number.isFinite(number) && number > 0 ? { denomination: number } : {}) };
}
/** Registered type labels, including plural forms, without substring false matches. */
export function catalogueTypeMatches(type: string, terms: string[]): boolean {
  const words = type.toLowerCase().replace(/_/g, ' ').split(' ');
  return terms.some(term => [words.join(' '), words.join(' ') + 's', ...words, ...words.map(word => word + 's')].includes(term.toLowerCase()));
}
