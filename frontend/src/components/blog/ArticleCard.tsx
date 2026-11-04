import Link from 'next/link';
import type { BlogPostCard } from '@/lib/blog/types';
import SmartImage from '@/components/ui/SmartImage';

/**
 * Article card used by the Blog listing and the "related articles" rail.
 *
 * Server-renderable (no hooks) so it can be used from a Server Component and
 * still be reused by the client-side listing. Every card is one link target:
 * the whole card is clickable, while the "Read article" affordance keeps the
 * action obvious for keyboard and screen-reader users.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Format a publication date deterministically (fixed month names, UTC).
 *
 * `toLocaleDateString` would produce "30 Sept 2026" on some ICU builds and
 * "30 Sep 2026" on others, and a server/client locale mismatch would also
 * cause React hydration errors. A fixed formatter keeps SSR and CSR output
 * byte-identical.
 */
export function formatPublicationDate(value: string | null | undefined, withTime = false): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const label = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  if (!withTime) return label;
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${label}, ${hh}:${mm} UTC`;
}

export function authorLabel(post: Pick<BlogPostCard, 'author'>): string {
  const named = post.author?.name?.trim();
  if (named) return named;
  const joined = `${post.author?.first_name ?? ''} ${post.author?.last_name ?? ''}`.trim();
  return joined || 'WMPC editorial';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function isSampleArticle(post: Pick<BlogPostCard, 'tags'>): boolean {
  return (post.tags ?? []).includes('sample-content');
}

function CoverPlaceholder({ title }: { title: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary-800 via-primary-700 to-primary-600">
      <span className="px-6 text-center text-sm font-black uppercase tracking-[0.2em] text-white/90">{title.slice(0, 48)}</span>
    </div>
  );
}

export default function ArticleCard({ post, featured = false }: { post: BlogPostCard; featured?: boolean }) {
  const date = formatPublicationDate(post.publication_date);
  const sample = isSampleArticle(post);

  return (
    // The stretched title-link pseudo-element is positioned against this card,
    // not the viewport: without this containing block it covers the header.
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md focus-within:ring-2 focus-within:ring-primary-500 focus-within:ring-offset-2 ${featured ? 'sm:flex-row' : ''}`}
      data-testid="article-card"
    >
      <div className={`relative shrink-0 bg-slate-100 ${featured ? 'aspect-[16/10] sm:aspect-auto sm:w-1/2' : 'aspect-[16/9]'}`}>
        {post.cover_image_url ? (
          <SmartImage
            src={post.cover_image_url}
            alt=""
            bare
            sizes="(max-width: 640px) 100vw, 480px"
            loading={featured ? 'eager' : 'lazy'}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <CoverPlaceholder title={post.title} />
        )}
        {post.category && (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-primary-800 shadow-sm">
            {post.category.name}
          </span>
        )}
      </div>

      <div className={`flex flex-1 flex-col p-5 ${featured ? 'sm:justify-center sm:p-7' : ''}`}>
        {sample && (
          <p className="mb-2 inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-800 ring-1 ring-inset ring-amber-200">
            Sample article
          </p>
        )}

        <h3 className={`font-extrabold tracking-tight text-slate-900 ${featured ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'}`}>
          <Link href={`/blog/${post.slug}`} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">
            {post.title}
          </Link>
        </h3>

        {post.excerpt && (
          <p className={`mt-2 text-sm leading-6 text-slate-600 ${featured ? 'line-clamp-3' : 'line-clamp-3'}`}>{post.excerpt}</p>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-center gap-2.5">
            {post.author?.avatar_url ? (
              <SmartImage src={post.author.avatar_url} alt="" wrapperClassName="relative block h-8 w-8 overflow-hidden rounded-full" className="object-cover" loading="lazy" />
            ) : (
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100 text-[11px] font-black text-primary-800">
                {initials(authorLabel(post)) || 'WM'}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-900">{authorLabel(post)}</p>
              <p className="text-[11px] text-slate-500">
                {date}
                {post.reading_minutes ? <> · {post.reading_minutes} min read</> : null}
              </p>
            </div>
          </div>

          <span aria-hidden="true" className="mt-3 inline-flex items-center gap-1 text-xs font-black uppercase tracking-[0.14em] text-primary-700 group-hover:underline">
            Read article <span className="transition-transform group-hover:translate-x-0.5">→</span>
          </span>
        </div>
      </div>
    </article>
  );
}
