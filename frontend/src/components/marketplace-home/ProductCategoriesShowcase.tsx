'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { Product } from '@/types/product.types';
import type { HomeCategory } from './types';

export const FALLBACK_CATEGORY_IMAGE = '/images/marketplace-fallback.png';

const ALLOWED_SHOWCASE_PATHS = new Set([
  '/products',
  '/search',
  '/deals',
  '/categories',
  '/store',
  '/b2b',
  '/animal-livestock',
  '/food-vendors',
  '/services',
  '/gift-cards',
]);

export interface CategoryShowcaseTileItem {
  id: string;
  title: string;
  image: string;
  href: string;
  description?: string;
  imageAlt?: string;
  categoryId?: number;
  query?: string;
  order?: number;
  active?: boolean;
}

export interface CategoryShowcaseGroup {
  id: string;
  heading: string;
  href?: string;
  description?: string;
  campaignTag?: string;
  categorySlug?: string;
  categoryId?: number;
  order?: number;
  active?: boolean;
  tiles: CategoryShowcaseTileItem[];
}

export interface CategoryShowcaseConfig {
  groups?: CategoryShowcaseGroup[];
}

export interface ProductCategoriesShowcaseProps {
  groups?: CategoryShowcaseGroup[];
  categories?: HomeCategory[];
  products?: Product[];
  config?: CategoryShowcaseConfig | CategoryShowcaseGroup[] | null;
  loading?: boolean;
}

/**
 * Default four-card B2B & marketplace category showcase groups backed by
 * verified local WMPC product imagery and real catalog routes.
 */
export const DEFAULT_SHOWCASE_GROUPS: CategoryShowcaseGroup[] = [
  {
    id: 'fashion-apparel',
    heading: 'Fashion & Apparel',
    href: '/search?q=fashion',
    categorySlug: 'fashion',
    description: 'Wholesale and retail clothing, footwear, bags and accessories',
    order: 10,
    active: true,
    tiles: [
      {
        id: 'fashion-womens',
        title: "Women's Wear",
        image: '/images/demo-products/ankara-print-dress.jpg',
        href: '/search?q=ankara+dress',
        query: 'ankara dress',
        description: "Women's dresses and occasion wear",
        order: 1,
        active: true,
      },
      {
        id: 'fashion-mens',
        title: "Men's Tailoring",
        image: '/images/demo-products/mens-christmas-suit.jpg',
        href: '/search?q=mens+suit',
        query: 'mens suit',
        description: "Men's suits and formal apparel",
        order: 2,
        active: true,
      },
      {
        id: 'fashion-bags',
        title: 'Leather Bags',
        image: '/images/demo-products/premium-leather-bag.jpg',
        href: '/search?q=leather+bag',
        query: 'leather bag',
        description: 'Handbags and leather goods',
        order: 3,
        active: true,
      },
      {
        id: 'fashion-accessories',
        title: 'All Fashion',
        image: '/images/demo-products/aso-oke-clutch.png',
        href: '/search?q=fashion',
        query: 'fashion',
        description: 'Handwoven clutches and fashion accessories',
        order: 4,
        active: true,
      },
    ],
  },
  {
    id: 'home-harmony',
    heading: 'Home Harmony',
    href: '/search?q=home',
    categorySlug: 'home-kitchen',
    description: 'Home textiles, lighting, cleaning and living essentials',
    order: 20,
    active: true,
    tiles: [
      {
        id: 'home-kitchen-essentials',
        title: 'Kitchen & Dining',
        image: '/images/demo-products/velvet-table-runner.jpg',
        href: '/search?q=table+runner',
        query: 'table runner',
        description: 'Table runners, dining and kitchen essentials',
        order: 1,
        active: true,
      },
      {
        id: 'home-comfort',
        title: 'Home Comfort',
        image: '/images/demo-products/premium-home-cleaning.jpg',
        href: '/search?q=home+cleaning',
        query: 'home cleaning',
        description: 'Home care and comfort essentials',
        order: 2,
        active: true,
      },
      {
        id: 'home-decorate',
        title: 'Decorate in Style',
        image: '/images/demo-products/handmade-wreath.jpg',
        href: '/search?q=home+decor',
        query: 'home decor',
        description: 'Decorative accents and handcrafted pieces',
        order: 3,
        active: true,
      },
      {
        id: 'home-lighting',
        title: 'Light It Right',
        image: '/images/demo-products/warm-white-fairy-lights.jpg',
        href: '/search?q=lighting',
        query: 'lighting',
        description: 'Warm ambient and decorative lighting',
        order: 4,
        active: true,
      },
    ],
  },
  {
    id: 'tech-electronics',
    heading: 'Tech & Electronics',
    href: '/search?q=electronics',
    categorySlug: 'electronics',
    description: 'Smartphones, laptops, audio equipment and smart wearables',
    order: 30,
    active: true,
    tiles: [
      {
        id: 'tech-smartphones',
        title: 'Smartphones',
        image: '/images/demo-products/samsung-galaxy-s24-ultra.jpg',
        href: '/search?q=smartphones',
        query: 'smartphones',
        description: 'Flagship and wholesale smartphones',
        order: 1,
        active: true,
      },
      {
        id: 'tech-laptops',
        title: 'Laptops & PCs',
        image: '/images/demo-products/macbook-air-m2.jpg',
        href: '/search?q=laptops',
        query: 'laptops',
        description: 'Business laptops and computing hardware',
        order: 2,
        active: true,
      },
      {
        id: 'tech-audio',
        title: 'Pro Audio',
        image: '/images/demo-products/sony-wh-1000xm5.jpg',
        href: '/search?q=headphones',
        query: 'headphones',
        description: 'Noise-cancelling headphones and speakers',
        order: 3,
        active: true,
      },
      {
        id: 'tech-wearables',
        title: 'Smart Watches',
        image: '/images/demo-products/mens-smart-watch.png',
        href: '/search?q=smart+watch',
        query: 'smart watch',
        description: 'Connected watches and fitness trackers',
        order: 4,
        active: true,
      },
    ],
  },
  {
    id: 'food-agro-supply',
    heading: 'Food & Agro Supply',
    href: '/search?q=food',
    categorySlug: 'food-drinks',
    description: 'Fresh farm produce, spices, catering packs and livestock supplies',
    order: 40,
    active: true,
    tiles: [
      {
        id: 'agro-fresh-produce',
        title: 'Fresh Produce',
        image: '/images/demo-products/fresh-vegetable-basket.png',
        href: '/search?q=vegetables',
        query: 'vegetables',
        description: 'Farm-fresh vegetable baskets and produce',
        order: 1,
        active: true,
      },
      {
        id: 'agro-spices',
        title: 'Spices & Pantry',
        image: '/images/demo-products/suya-spice-box.jpg',
        href: '/search?q=suya+spice',
        query: 'suya spice',
        description: 'Authentic spices and pantry staples from independent vendors',
        order: 2,
        active: true,
      },
      {
        id: 'agro-livestock',
        title: 'Livestock & Poultry',
        image: '/images/demo-products/broiler-day-old-chicks.jpg',
        href: '/animal-livestock',
        description: 'Verified poultry and livestock marketplace',
        order: 3,
        active: true,
      },
      {
        id: 'agro-deals',
        title: 'Wholesale Deals',
        image: '/images/demo-products/jollof-party-pack.jpg',
        href: '/deals',
        description: 'Bulk catering packs and marketplace deals',
        order: 4,
        active: true,
      },
    ],
  },
];

/**
 * Constructs a valid, existing WMPC destination URL while preserving
 * category identifiers (`categoryId`) and search/filter parameters (`q`,
 * `sort`, `minPrice`, `maxPrice`, `deals`). Never returns a non-existent route.
 */
export function buildShowcaseDestinationUrl(options: {
  href?: string;
  categoryId?: number;
  query?: string;
}): string {
  const { href, categoryId, query } = options;
  const validCategoryId =
    typeof categoryId === 'number' && Number.isSafeInteger(categoryId) && categoryId > 0
      ? categoryId
      : undefined;

  let pathname = '/products';
  const params = new URLSearchParams();

  if (href && typeof href === 'string' && href.trim().startsWith('/')) {
    const [rawPath, rawSearch = ''] = href.trim().split('?');
    if (ALLOWED_SHOWCASE_PATHS.has(rawPath)) {
      pathname = rawPath;
      const parsed = new URLSearchParams(rawSearch);
      parsed.forEach((value, key) => {
        if (value !== '') params.set(key, value);
      });
    }
  }

  if (validCategoryId) {
    if (pathname === '/search') {
      pathname = '/products';
    }
    if (pathname === '/products') {
      params.set('categoryId', String(validCategoryId));
    }
  }

  if (query && query.trim() && !params.has('q') && (pathname === '/products' || pathname === '/search')) {
    params.set('q', query.trim());
  }

  const queryString = params.toString();
  return queryString ? `${pathname}?${queryString}` : pathname;
}

function firstProductImage(product: Product): string | undefined {
  const images = (product.images as { images?: string[] } | null)?.images;
  const candidate = Array.isArray(images) ? images[0] : undefined;
  return typeof candidate === 'string' && candidate.trim().length > 0 ? candidate.trim() : undefined;
}

function isProductActive(product: Product): boolean {
  const status = String(product.status || 'ACTIVE').toUpperCase();
  if (status !== 'ACTIVE' && status !== 'PUBLISHED') return false;
  if (product.stock !== undefined && product.stock !== null && Number(product.stock) <= 0) return false;
  return true;
}

function matchLiveCategory(
  group: CategoryShowcaseGroup,
  liveCategories: HomeCategory[],
): HomeCategory | undefined {
  if (!liveCategories.length) return undefined;
  if (group.categoryId && group.categoryId > 0) {
    const byId = liveCategories.find(cat => cat.id === group.categoryId);
    if (byId) return byId;
  }
  const slugTarget = (group.categorySlug || group.id).toLowerCase();
  const headingTokens = group.heading
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(token => token.length >= 3);

  return liveCategories.find(cat => {
    const cSlug = String(cat.slug || '').toLowerCase();
    const cName = String(cat.name || '').toLowerCase();
    if (cSlug === slugTarget || cName === slugTarget) return true;
    return headingTokens.some(token => cSlug.includes(token) || cName.includes(token));
  });
}

/**
 * Resolves the four showcase groups from explicit props, admin homepage
 * configuration, and live WMPC categories/products.
 */
export function buildShowcaseGroups(options: {
  groups?: CategoryShowcaseGroup[];
  config?: CategoryShowcaseConfig | CategoryShowcaseGroup[] | null;
  categories?: HomeCategory[];
  products?: Product[];
}): CategoryShowcaseGroup[] {
  const { groups, config, categories = [], products = [] } = options;
  const configuredGroups = Array.isArray(groups)
    ? groups
    : Array.isArray(config)
      ? config
      : Array.isArray(config?.groups)
        ? config.groups
        : undefined;

  const hasCustomGroups = Array.isArray(configuredGroups) && configuredGroups.length > 0;
  const sourceGroups = hasCustomGroups ? configuredGroups : DEFAULT_SHOWCASE_GROUPS;

  const liveCategories = categories.filter(cat => typeof cat?.id === 'number' && cat.id > 0);
  const activeProducts = products.filter(isProductActive);

  return [...sourceGroups]
    .filter(group => group && group.active !== false && Boolean(group.heading))
    .sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
    .slice(0, 4)
    .map((group, groupIndex) => {
      const matchedCategory = matchLiveCategory(group, liveCategories);
      const resolvedCategoryId =
        group.categoryId && group.categoryId > 0
          ? group.categoryId
          : matchedCategory?.id;

      const fallbackGroup = DEFAULT_SHOWCASE_GROUPS[groupIndex % DEFAULT_SHOWCASE_GROUPS.length];
      const activeTiles = Array.isArray(group.tiles)
        ? [...group.tiles]
            .filter(tile => tile && tile.active !== false && Boolean(tile.title))
            .sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
        : [];

      const paddedTiles: CategoryShowcaseTileItem[] = [...activeTiles];
      if (paddedTiles.length < 4) {
        for (const fallbackTile of fallbackGroup.tiles) {
          if (paddedTiles.length >= 4) break;
          if (!paddedTiles.some(existing => existing.id === fallbackTile.id)) {
            paddedTiles.push(fallbackTile);
          }
        }
      }

      const categoryProducts = resolvedCategoryId
        ? activeProducts.filter(product => product.category_id === resolvedCategoryId && Boolean(firstProductImage(product)))
        : [];

      const resolvedTiles = paddedTiles.slice(0, 4).map((tile, tileIndex) => {
        const tileCategoryId =
          tile.categoryId && tile.categoryId > 0
            ? tile.categoryId
            : resolvedCategoryId;
        const dynamicProduct = !hasCustomGroups ? categoryProducts[tileIndex] : undefined;
        const resolvedImage =
          (hasCustomGroups ? tile.image : dynamicProduct ? firstProductImage(dynamicProduct) : tile.image) ||
          tile.image ||
          FALLBACK_CATEGORY_IMAGE;

        return {
          ...tile,
          image: resolvedImage,
          categoryId: tileCategoryId,
          href: buildShowcaseDestinationUrl({
            href: tile.href,
            categoryId: tileCategoryId,
            query: tile.query,
          }),
        };
      });

      const resolvedGroupHref = buildShowcaseDestinationUrl({
        href: group.href || resolvedTiles[0]?.href || '/products',
        categoryId: resolvedCategoryId,
      });

      return {
        ...group,
        categoryId: resolvedCategoryId,
        href: resolvedGroupHref,
        tiles: resolvedTiles,
      };
    });
}

export function CategoryShowcaseTile({
  tile,
  groupHeading,
}: {
  tile: CategoryShowcaseTileItem;
  groupHeading: string;
}) {
  const initialSrc = tile.image && tile.image.trim() ? tile.image.trim() : FALLBACK_CATEGORY_IMAGE;
  const [imgSrc, setImgSrc] = useState(initialSrc);
  const [loaded, setLoaded] = useState(false);
  const [hadError, setHadError] = useState(false);

  useEffect(() => {
    const nextSrc = tile.image && tile.image.trim() ? tile.image.trim() : FALLBACK_CATEGORY_IMAGE;
    setImgSrc(nextSrc);
    setLoaded(false);
    setHadError(false);
  }, [tile.image]);

  const destinationUrl = buildShowcaseDestinationUrl({
    href: tile.href,
    categoryId: tile.categoryId,
    query: tile.query,
  });

  const altText =
    tile.imageAlt ||
    tile.description ||
    `${tile.title} in ${groupHeading}`;

  function handleImageError() {
    if (!hadError && imgSrc !== FALLBACK_CATEGORY_IMAGE) {
      setHadError(true);
      setImgSrc(FALLBACK_CATEGORY_IMAGE);
    }
    setLoaded(true);
  }

  return (
    <Link
      href={destinationUrl}
      title={tile.title}
      data-testid={`category-showcase-tile-${tile.id}`}
      className="group/tile block min-w-0 rounded-[17px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
    >
      <div className="relative aspect-[1.15/1] w-full overflow-hidden rounded-[17px] bg-[#F3F4F6]">
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-slate-100 motion-reduce:animate-none"
          />
        )}
        <Image
          src={imgSrc}
          alt={altText}
          fill
          sizes="(max-width: 640px) 45vw, (max-width: 1280px) 22vw, 180px"
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={handleImageError}
          className="rounded-[17px] object-cover transition-transform duration-300 group-hover/tile:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover/tile:scale-100"
        />
      </div>
      <span className="mt-2 block truncate text-[14px] font-medium leading-[1.25] text-[#171717] transition-colors group-hover/tile:text-primary-700 sm:text-[15px] md:text-[16px] xl:text-[17px] 2xl:text-[20px]">
        {homepageCategoryLabel(tile.title)}
      </span>
    </Link>
  );
}

export function CategoryShowcaseCard({ group }: { group: CategoryShowcaseGroup }) {
  const cardHref = buildShowcaseDestinationUrl({
    href: group.href || group.tiles[0]?.href || '/products',
    categoryId: group.categoryId,
  });

  return (
    <article
      data-testid={`category-showcase-card-${group.id}`}
      className="group/card flex h-full min-w-0 flex-col justify-between rounded-[24px] border border-[#D9DEDF] bg-[#FFFFFF] p-[18px] transition-colors duration-200 hover:border-[#b8c0c2] hover:shadow-sm motion-reduce:transition-none"
    >
      <div className="mb-3.5 flex items-start justify-between gap-2">
        <h3 className="min-w-0 flex-1 text-[19px] font-extrabold leading-[1.16] tracking-tight text-[#171717] sm:text-[21px] md:text-[22px] xl:text-[25px] 2xl:text-[30px]">
          <Link
            href={cardHref}
            title={group.heading}
            className="block truncate rounded-md text-[#171717] transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
          >
            {homepageCategoryLabel(group.heading)}
          </Link>
        </h3>
        <Link
          href={cardHref}
          aria-label={`Explore ${group.heading}`}
          className="group/arrow inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-[#171717] transition-colors hover:bg-neutral-100 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-5 w-5 transition-transform duration-200 group-hover/arrow:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover/arrow:translate-x-0 sm:h-6 sm:w-6"
          >
            <path d="M5 12h14" />
            <path d="m13 6 6 6-6 6" />
          </svg>
        </Link>
      </div>

      <div
        data-testid={`category-showcase-tiles-${group.id}`}
        className="grid grid-cols-2 gap-[11px]"
      >
        {group.tiles.slice(0, 4).map(tile => (
          <CategoryShowcaseTile
            key={tile.id}
            tile={tile}
            groupHeading={group.heading}
          />
        ))}
      </div>
    </article>
  );
}

function CategoryShowcaseSkeleton() {
  return (
    <section
      aria-label="Loading product categories showcase"
      role="status"
      data-testid="product-categories-showcase-skeleton"
      className="w-full min-w-0"
    >
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, cardIdx) => (
          <div
            key={cardIdx}
            className="flex h-full flex-col justify-between rounded-[24px] border border-[#D9DEDF] bg-[#FFFFFF] p-[18px]"
          >
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="h-7 w-2/3 animate-pulse rounded-md bg-slate-100" />
              <div className="h-6 w-6 animate-pulse rounded-full bg-slate-100" />
            </div>
            <div className="grid grid-cols-2 gap-[11px]">
              {Array.from({ length: 4 }).map((__, tileIdx) => (
                <div key={tileIdx} className="space-y-2">
                  <div className="aspect-[1.15/1] w-full animate-pulse rounded-[17px] bg-slate-100" />
                  <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ProductCategoriesShowcase({
  groups,
  categories,
  products,
  config,
  loading = false,
}: ProductCategoriesShowcaseProps) {
  const resolvedGroups = useMemo(
    () => buildShowcaseGroups({ groups, config, categories, products }),
    [groups, config, categories, products],
  );

  if (loading && (! groups || groups.length === 0)) {
    return <CategoryShowcaseSkeleton />;
  }

  if (!resolvedGroups.length) {
    return null;
  }

  return (
    <section
      aria-labelledby="product-categories-showcase-heading"
      data-testid="product-categories-showcase"
      className="w-full min-w-0"
    >
      <h2 id="product-categories-showcase-heading" className="sr-only">
        Product Categories Showcase
      </h2>
      <div
        data-testid="category-showcase-grid"
        className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 xl:grid-cols-4"
      >
        {resolvedGroups.map(group => (
          <CategoryShowcaseCard key={group.id} group={group} />
        ))}
      </div>
    </section>
  );
}

export default ProductCategoriesShowcase;
