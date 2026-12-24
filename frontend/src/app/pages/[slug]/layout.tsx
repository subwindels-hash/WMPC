import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

/** Titles for landing pages made in the website builder. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const path = `/pages/${slug}`;
  const name = slug.replace(/-/g, ' ');
  const fallback = buildMetadata({
    title: `${name.charAt(0).toUpperCase()}${name.slice(1)} — WMPC`,
    description: 'A page on WINDELS Marketplace Community.',
    path,
  });
  return /^[a-z0-9-]+$/.test(slug) ? withPageSeo(path, fallback)() : fallback;
}

export default function LandingPageLayout({ children }: { children: React.ReactNode }) {
  return children;
}
