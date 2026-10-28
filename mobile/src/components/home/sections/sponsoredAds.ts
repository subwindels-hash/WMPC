import type { RenderableBanner } from "../../../services/content.service";

/**
 * A sponsored banner as the home hero renders it. Built only from real campaign
 * rows (GET /monetization/banners): nothing here is authored copy.
 */
export interface SponsoredAd {
  id: number;
  heading: string;
  href: string;
  imageUri: string;
}

export const SPONSORED_EYEBROW = "Sponsored";
export const SPONSORED_CTA = "Learn more";

/** Dark scrim so white banner text stays legible over any campaign image. */
export const SPONSORED_GRADIENT = [
  "rgba(2,6,23,0.92)",
  "rgba(15,23,42,0.6)",
  "rgba(15,23,42,0.05)",
] as const;

export function toSponsoredAds(banners: RenderableBanner[]): SponsoredAd[] {
  return banners.map((b) => ({
    id: b.id,
    heading: b.title,
    href: b.target_url,
    imageUri: b.image_url,
  }));
}
