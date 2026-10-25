'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';

interface PageBlock {
  id: number;
  type: string;
  config: Record<string, unknown>;
  position: number;
}

interface PageData {
  id: number;
  slug: string;
  title: string;
  status: string;
  blocks: PageBlock[];
}

/**
 * Session 11 — Full Platform Integration (Steps 111–112).
 * Public renderer for page-builder pages (Step 93): the builder produced
 * Page/PageBlock rows served by GET /pages/:slug, but no frontend surface
 * rendered them — a page could be built and never seen. This route closes the
 * loop with a minimal block renderer (the full Experience Builder is the
 * Step 142 CMS).
 */
function PageRenderer() {
  const params = useParams();
  const slug = String(params.slug);
  const [page, setPage] = useState<PageData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/pages/${slug}`).then((res) => setPage(res.data?.data ?? null)).catch(() => setNotFound(true)).finally(() => setLoading(false));
  }, [slug]);

  if (loading) return <div className="h-64 rounded-xl bg-gray-100 animate-pulse" />;
  if (notFound || !page) {
    return (
      <div className="max-w-3xl mx-auto py-20 text-center">
        <p className="text-gray-500">Page not found.</p>
        <Link href="/store" className="text-primary-600 hover:underline">← Back to store</Link>
      </div>
    );
  }

  const blocks = [...(page.blocks ?? [])].sort((a, b) => a.position - b.position);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      <h1 className="text-3xl font-bold text-gray-900">{page.title}</h1>
      <div className="space-y-6">
        {blocks.map((b) => (
          <BlockRenderer key={b.id} block={b} />
        ))}
      </div>
    </div>
  );
}

function BlockRenderer({ block }: { block: PageBlock }) {
  const cfg = block.config ?? {};
  switch (block.type) {
    case 'HERO':
      return (
        <section className="rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver p-10 text-center text-[#1F2937]">
          <h2 className="text-3xl font-bold">{String(cfg.heading ?? '')}</h2>
          {cfg.subheading ? <p className="mt-2 text-[#4B5563]">{String(cfg.subheading)}</p> : null}
          {cfg.ctaLabel ? <span className="mt-4 inline-block rounded-lg bg-[#232F3E] px-5 py-2 font-medium text-white">{String(cfg.ctaLabel)}</span> : null}
        </section>
      );
    case 'TEXT':
      return <div className="prose prose-sm max-w-none whitespace-pre-wrap text-gray-700">{String(cfg.body ?? '')}</div>;
    case 'CTA':
      return (
        <section className="flex items-center justify-between rounded-xl border border-[#A8B0BA] bg-[#E5E7EB] p-6">
          <p className="font-medium text-[#1F2937]">{String(cfg.heading ?? '')}</p>
          {cfg.ctaLabel ? <span className="rounded-lg bg-primary-600 text-white px-4 py-2 text-sm">{String(cfg.ctaLabel)}</span> : null}
        </section>
      );
    case 'IMAGE':
      // Builder-authored content with intrinsic max-height: raw img keeps
      // the natural aspect ratio without a fixed-height positioned parent.
      return cfg.src ? (
        // eslint-disable-next-line @next/next/no-img-element -- intrinsic CMS builder image
        <img src={String(cfg.src)} alt={String(cfg.alt ?? '')} className="w-full rounded-xl object-cover max-h-96" />
      ) : null;
    case 'VIDEO':
      // See widgets.tsx: a captions track is rendered when the page author
      // supplied one. An uncaptioned video is a content gap the platform
      // surfaces rather than papers over with an empty track.
      return cfg.src ? (
        // eslint-disable-next-line jsx-a11y/media-has-caption -- a <track kind="captions"> is rendered whenever the author supplied a captions file (see the conditional below); the rule cannot see a conditional child. Video without captions is a content obligation on the author, tracked in docs/ops/accessibility-runbook.md.
        <video src={String(cfg.src)} controls className="w-full rounded-xl bg-black aspect-video">
          {cfg.captions ? (
            <track kind="captions" src={String(cfg.captions)} srcLang={String(cfg.captionsLang ?? 'en')} label="Captions" default />
          ) : null}
        </video>
      ) : null;
    case 'FAQ':
      return (
        <section className="space-y-3">
          {(Array.isArray(cfg.items) ? cfg.items : []).map((item, i) => {
            const faq = item as { q?: string; a?: string };
            return (
              <details key={i} className="rounded-lg border border-gray-200 p-4">
                <summary className="font-medium text-gray-800">{faq.q ?? ''}</summary>
                <p className="mt-2 text-sm text-gray-600">{faq.a ?? ''}</p>
              </details>
            );
          })}
        </section>
      );
    case 'TESTIMONIAL':
      return (
        <figure className="rounded-xl border border-gray-200 p-6">
          <blockquote className="text-gray-700">“{String(cfg.quote ?? '')}”</blockquote>
          {cfg.author ? <figcaption className="mt-2 text-sm text-gray-500">— {String(cfg.author)}</figcaption> : null}
        </figure>
      );
    case 'PRODUCT_GRID':
      return (
        <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
          Product grid block — configured product ids: {Array.isArray(cfg.productIds) ? String((cfg.productIds as unknown[]).length) : '0'}
        </div>
      );
    default:
      return null;
  }
}

export default function PublicPageRoute() {
  return <PageRenderer />;
}
