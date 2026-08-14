/** Money / date helpers — same presentation rules as web. */

export function formatNaira(amount: number | string | null | undefined, currency = 'NGN'): string {
  const n = Number(amount ?? 0);
  if (currency === 'NGN' || !currency) {
    return `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
  }
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).format(n);
  } catch {
    return `${currency} ${n.toLocaleString()}`;
  }
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatViewers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function productImage(product: { images?: unknown; image?: string } | null | undefined): string | null {
  if (!product) return null;
  if (typeof product.image === 'string' && product.image) return product.image;
  const images = product.images as any;
  if (Array.isArray(images) && images[0]) {
    return typeof images[0] === 'string' ? images[0] : images[0]?.url ?? null;
  }
  if (images?.images && Array.isArray(images.images) && images.images[0]) {
    return typeof images.images[0] === 'string' ? images.images[0] : images.images[0]?.url ?? null;
  }
  return null;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}
