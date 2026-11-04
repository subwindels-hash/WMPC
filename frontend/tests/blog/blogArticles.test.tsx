import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ArticleCard, { formatPublicationDate, initials, isSampleArticle } from '@/components/blog/ArticleCard';
import ArticleBody from '@/components/blog/ArticleBody';
import BlogArchive from '@/components/blog/BlogArchive';
import { parseArticleBody } from '@/lib/blog/articleContent';
import type { BlogPostCard } from '@/lib/blog/types';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/blog',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const post = (overrides: Partial<BlogPostCard> = {}): BlogPostCard => ({
  id: 1,
  title: 'How to shop safely on WMPC',
  slug: 'shopping-safely-on-wmpc-buyer-checklist',
  excerpt: 'A practical checklist before you check out.',
  cover_image_url: '/images/blog/buyer-checklist.png',
  tags: ['buying'],
  status: 'PUBLISHED',
  publication_date: '2026-09-30T09:00:00.000Z',
  reading_minutes: 3,
  is_featured: false,
  author: { id: 1, first_name: 'Super', last_name: 'Admin', avatar_url: null, name: 'Super Admin' },
  category: { id: 1, name: 'Buying Guides', slug: 'buying-guides' },
  ...overrides,
});

const CATEGORIES = [
  { id: 1, name: 'Buying Guides', slug: 'buying-guides', published_count: 3 },
  { id: 2, name: 'Vendor Stories', slug: 'vendor-stories', published_count: 0 },
];

beforeEach(() => {
  mocks.get.mockReset();
  replace.mockReset();
  mocks.get.mockResolvedValue({ data: { data: [post()], meta: { pagination: { page: 1, limit: 9, total: 1, totalPages: 1 } } } });
});

describe('ArticleCard', () => {
  it('links to the article page and shows title, excerpt, author and date', () => {
    render(<ArticleCard post={post()} />);
    const link = screen.getByRole('link', { name: /how to shop safely on wmpc/i });
    expect(link).toHaveAttribute('href', '/blog/shopping-safely-on-wmpc-buyer-checklist');
    expect(screen.getByText('A practical checklist before you check out.')).toBeInTheDocument();
    expect(screen.getByText('Super Admin')).toBeInTheDocument();
    expect(screen.getByText(/30 Sep 2026/)).toBeInTheDocument();
    expect(screen.getByText(/3 min read/)).toBeInTheDocument();
    expect(screen.getByText('Buying Guides')).toBeInTheDocument();
    expect(screen.getByText('Read article')).toBeInTheDocument();
    // The stretched title link must be positioned against this card, never
    // against the page or viewport where it would intercept header clicks.
    expect(screen.getByTestId('article-card')).toHaveClass('relative');
    expect(link).toHaveClass('after:absolute', 'after:inset-0');
  });

  it('renders the cover image with an empty alt (decorative, title follows)', () => {
    const { container } = render(<ArticleCard post={post()} />);
    const img = container.querySelector('img');
    // next/image rewrites src through the optimizer endpoint; assert on the
    // encoded source path rather than a literal src attribute.
    expect(decodeURIComponent(img?.getAttribute('src') ?? '')).toContain(
      '/images/blog/buyer-checklist.png',
    );
    expect(img).toHaveAttribute('alt', '');
  });

  it('marks sample content so readers are not misled', () => {
    render(<ArticleCard post={post({ tags: ['buying', 'sample-content'] })} />);
    expect(screen.getByText('Sample article')).toBeInTheDocument();
  });

  it('does not mark ordinary articles as sample content', () => {
    render(<ArticleCard post={post()} />);
    expect(screen.queryByText('Sample article')).not.toBeInTheDocument();
  });

  it('falls back to a branded placeholder when there is no cover', () => {
    const { container } = render(<ArticleCard post={post({ cover_image_url: null })} />);
    expect(container.querySelector('img')).toBeNull();
  });

  it('falls back to a generic author name when none is stored', () => {
    render(<ArticleCard post={post({ author: null })} />);
    expect(screen.getByText('WMPC editorial')).toBeInTheDocument();
  });
});

describe('ArticleCard helpers', () => {
  it('formats a publication date in UTC so it never shifts by timezone', () => {
    expect(formatPublicationDate('2026-09-30T23:30:00.000Z')).toBe('30 Sep 2026');
    expect(formatPublicationDate('2026-01-01T00:30:00.000Z', true)).toBe('1 Jan 2026, 00:30 UTC');
    expect(formatPublicationDate(null)).toBe('');
    expect(formatPublicationDate('not-a-date')).toBe('');
  });

  it('derives initials for the avatar fallback', () => {
    expect(initials('Super Admin')).toBe('SA');
    expect(initials('WMPC')).toBe('W');
    expect(initials('')).toBe('');
  });

  it('detects the sample-content tag', () => {
    expect(isSampleArticle({ tags: ['sample-content'] })).toBe(true);
    expect(isSampleArticle({ tags: [] })).toBe(false);
    expect(isSampleArticle({})).toBe(false);
  });
});

describe('ArticleBody', () => {
  it('renders headings one level below the page title', () => {
    render(<ArticleBody blocks={parseArticleBody('# Section')} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Section' })).toBeInTheDocument();
  });

  it('renders internal links with next/link and external links safely', () => {
    render(<ArticleBody blocks={parseArticleBody('See [the help page](/help) and [the source](https://example.com/x).')} />);
    const internal = screen.getByRole('link', { name: 'the help page' });
    expect(internal).toHaveAttribute('href', '/help');
    const external = screen.getByRole('link', { name: 'the source' });
    expect(external).toHaveAttribute('href', 'https://example.com/x');
    expect(external).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('never renders a javascript: link or image', () => {
    const { container } = render(<ArticleBody blocks={parseArticleBody('[bad](javascript:alert(1))')} />);
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(screen.getByText('bad')).toBeInTheDocument();
  });

  it('renders lists, quotes and images', () => {
    const blocks = parseArticleBody('- one\n- two\n\n> A quote\n\n![alt](/images/blog/a.png)');
    const { container } = render(<ArticleBody blocks={blocks} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(container.querySelector('blockquote')).toHaveTextContent('A quote');
    expect(container.querySelector('img')).toHaveAttribute('src', '/images/blog/a.png');
  });
});

describe('BlogArchive', () => {
  it('renders server-provided articles on first paint', () => {
    render(<BlogArchive initialPosts={[post()]} initialMeta={{ pagination: { page: 1, limit: 9, total: 1, totalPages: 1 } }} categories={CATEGORIES} />);
    expect(screen.getByRole('heading', { name: 'Latest Articles' })).toBeInTheDocument();
    expect(screen.getByText('How to shop safely on WMPC')).toBeInTheDocument();
  });

  it('filters by category through the API', async () => {
    render(<BlogArchive initialPosts={[post()]} initialMeta={{ pagination: { page: 1, limit: 9, total: 1, totalPages: 1 } }} categories={CATEGORIES} />);
    fireEvent.click(screen.getByRole('button', { name: /Vendor Stories/ }));
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith('/blog/posts', expect.objectContaining({
        params: expect.objectContaining({ category: 'vendor-stories', page: 1 }),
      })),
    );
    expect(screen.getByRole('button', { name: /Vendor Stories/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('searches article text through the API', async () => {
    render(<BlogArchive initialPosts={[post()]} initialMeta={{ pagination: { page: 1, limit: 9, total: 1, totalPages: 1 } }} categories={CATEGORIES} />);
    fireEvent.change(screen.getByLabelText('Search articles'), { target: { value: 'escrow' } });
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith('/blog/posts', expect.objectContaining({
        params: expect.objectContaining({ q: 'escrow' }),
      })),
      { timeout: 2000 },
    );
  });

  it('shows a useful empty state when nothing matches', async () => {
    mocks.get.mockResolvedValue({ data: { data: [], meta: { pagination: { page: 1, limit: 9, total: 0, totalPages: 0 } } } });
    render(<BlogArchive initialPosts={[]} initialMeta={null} categories={CATEGORIES} initialQuery="zzzz" />);
    expect(screen.getByTestId('articles-empty-state')).toHaveTextContent(/No articles match your search/i);
    expect(screen.getByRole('button', { name: /Clear filters/i })).toBeInTheDocument();
  });

  it('distinguishes an empty archive from an empty search', async () => {
    mocks.get.mockResolvedValue({ data: { data: [], meta: { pagination: { page: 1, limit: 9, total: 0, totalPages: 0 } } } });
    render(<BlogArchive initialPosts={[]} initialMeta={null} categories={CATEGORIES} />);
    expect(screen.getByTestId('articles-empty-state')).toHaveTextContent(/No articles published yet/i);
  });

  it('shows a retry instead of claiming there are no posts when the initial API read fails', async () => {
    render(<BlogArchive initialPosts={[]} categories={CATEGORIES} initialError />);
    expect(screen.getByRole('alert')).toHaveTextContent('Articles could not be loaded');
    expect(screen.queryByText('No articles published yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('How to shop safely on WMPC')).toBeInTheDocument();
  });

  it('ignores an older request that finishes after a newer category selection', async () => {
    let resolveOld!: (value: unknown) => void;
    const oldResponse = new Promise((resolve) => { resolveOld = resolve; });
    mocks.get.mockReturnValueOnce(oldResponse).mockResolvedValueOnce({ data: { data: [post({ id: 2, title: 'Latest selection' })], meta: null } });
    render(<BlogArchive initialPosts={[post()]} categories={CATEGORIES} />);
    fireEvent.click(screen.getByRole('button', { name: /Vendor Stories/ }));
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: /Buying Guides/ }));
    expect(await screen.findByText('Latest selection')).toBeInTheDocument();
    await act(async () => { resolveOld({ data: { data: [post({ id: 3, title: 'Old selection' })] } }); });
    expect(screen.getByText('Latest selection')).toBeInTheDocument();
    expect(screen.queryByText('Old selection')).not.toBeInTheDocument();
  });

  it('allows readers to return from a page beyond the end of the archive', () => {
    render(<BlogArchive initialPosts={[]} initialMeta={{ pagination: { page: 2, limit: 9, total: 7, totalPages: 1 } }} categories={CATEGORIES} initialPage={2} />);
    expect(screen.getByText('No articles on this page')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Previous/ })).toBeEnabled();
  });

  it('renders pagination when there is more than one page', async () => {
    mocks.get.mockResolvedValue({ data: { data: [post()], meta: { pagination: { page: 1, limit: 2, total: 5, totalPages: 3 } } } });
    render(<BlogArchive initialPosts={[post()]} initialMeta={{ pagination: { page: 1, limit: 2, total: 5, totalPages: 3 } }} categories={CATEGORIES} />);
    const nav = screen.getByRole('navigation', { name: 'Article pages' });
    expect(within(nav).getByRole('button', { name: 'Page 3' })).toBeInTheDocument();
    fireEvent.click(within(nav).getByRole('button', { name: 'Page 3' }));
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith('/blog/posts', expect.objectContaining({
        params: expect.objectContaining({ page: 3 }),
      })),
    );
  });

  it('promotes a featured article to a wide card without duplicating it in the grid', () => {
    const featured = post({ id: 9, slug: 'featured-one', title: 'Featured story', is_featured: true });
    const rest = [post({ id: 1, slug: 'a', title: 'Card A' }), post({ id: 2, slug: 'b', title: 'Card B' }), post({ id: 3, slug: 'c', title: 'Card C' })];
    render(<BlogArchive initialPosts={[featured, ...rest]} initialMeta={{ pagination: { page: 1, limit: 9, total: 4, totalPages: 1 } }} categories={CATEGORIES} />);
    expect(screen.getAllByText('Featured story')).toHaveLength(1);
    const grid = screen.getByTestId('article-grid');
    expect(within(grid).queryByText('Featured story')).toBeNull();
    expect(within(grid).getByText('Card A')).toBeInTheDocument();
  });
});
