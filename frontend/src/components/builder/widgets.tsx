import Link from 'next/link';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import SmartImage from '@/components/ui/SmartImage';
import { StorefrontDynamicForm, StorefrontNewsletterForm, type StorefrontFormField } from './StorefrontInteractiveForms';
import type { BuilderNode, ProductCard } from '@/lib/builder/types';

// ============================================================
// Storefront widget renderers.
//
// These are React SERVER components by default — no builder framework, no
// editor code and no client JavaScript ships with a published page unless a
// widget genuinely needs interactivity (spec §39, §42). Commerce widgets
// receive rows the API already resolved from the real marketplace tables;
// they never fetch or fabricate product data.
// ============================================================

export interface WidgetProps {
  node: BuilderNode;
  /** Live rows resolved server-side for this node id. */
  data?: unknown;
  children?: React.ReactNode;
}

function prop<T>(node: BuilderNode, name: string, fallback: T): T {
  const value = node.props?.[name];
  return (value === undefined || value === null || value === '' ? fallback : value) as T;
}

function money(amount: string | number, currency = 'NGN'): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

function firstImage(images: unknown): string | null {
  if (Array.isArray(images) && images.length > 0) {
    const entry = images[0];
    if (typeof entry === 'string') return entry;
    if (entry && typeof entry === 'object' && typeof (entry as { url?: string }).url === 'string') return (entry as { url: string }).url;
  }
  return null;
}

function asProducts(data: unknown): ProductCard[] {
  return Array.isArray(data) ? (data as ProductCard[]) : [];
}

function Stars({ rating, count, showCount = true }: { rating: number; count?: number; showCount?: boolean }) {
  const rounded = Math.round(Number(rating) || 0);
  return (
    <span className="inline-flex items-center gap-1 text-sm text-amber-500" aria-label={`Rated ${rounded} out of 5`}>
      {'★'.repeat(rounded)}<span className="text-gray-300">{'★'.repeat(Math.max(0, 5 - rounded))}</span>
      {showCount && count !== undefined && <span className="text-xs text-gray-500">({count})</span>}
    </span>
  );
}

const ALIGN_CLASSES: Record<string, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
  justify: 'text-justify',
};

function alignClass(value: unknown, fallback: 'left' | 'center' | 'right' = 'left'): string {
  const key = String(value ?? fallback).toLowerCase();
  return ALIGN_CLASSES[key] ?? ALIGN_CLASSES[fallback];
}

function autoGridVars(columns: number, mobileColumns = 1): React.CSSProperties {
  const safeCols = Math.min(6, Math.max(1, Math.trunc(Number(columns) || 3)));
  const tabletCols = Math.min(safeCols, 2);
  const mobCols = Math.min(safeCols, Math.max(1, Math.trunc(mobileColumns)));
  return {
    '--wb-cols': String(safeCols),
    '--wb-tablet-cols': String(tabletCols),
    '--wb-mobile-cols': String(mobCols),
  } as React.CSSProperties;
}

interface StoreIdentityView {
  id?: number;
  user_id?: number;
  business_name?: string;
  business_description?: string | null;
  tagline?: string | null;
  logo_url?: string | null;
  cover_image_url?: string | null;
  is_verified?: boolean;
  vendor_type?: string | null;
  location?: string | null;
  support_email?: string | null;
  support_phone?: string | null;
  whatsapp_number?: string | null;
  live_chat_enabled?: boolean;
  product_count?: number;
  average_rating?: number | null;
  review_count?: number;
}

/** The product card used by every product-listing widget. */
export function ProductTile({ product, showPrice = true, showRating = true, showAddToCart = true }: {
  product: ProductCard; showPrice?: boolean; showRating?: boolean; showAddToCart?: boolean;
}) {
  const image = firstImage(product.images);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white transition-shadow hover:shadow-md">
      {/* The catalogue route is /products/<id>; slug URLs resolve to NaN and
          land on "Product unavailable", so every builder link uses the id. */}
      <Link href={`/products/${product.id}`} className="block flex-1">
        <div className="relative aspect-square bg-gray-50">
          {image
            ? <SmartImage src={image} alt={product.name} fill sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 25vw" className="object-cover" />
            : <div className="flex h-full items-center justify-center text-3xl text-gray-300">🛍️</div>}
          {product.stock <= 0 && (
            <span className="absolute left-2 top-2 rounded bg-gray-900/80 px-2 py-0.5 text-xs text-white">Out of stock</span>
          )}
        </div>
        <div className="space-y-1 p-3">
          {product.category?.name && (
            <p className="truncate text-[11px] font-medium uppercase tracking-wide text-gray-400">{product.category.name}</p>
          )}
          <h3 className="line-clamp-2 text-sm font-medium text-gray-900">{product.name}</h3>
          {showRating && <Stars rating={Number(product.average_rating)} count={product.rating_count} />}
          {showPrice && <p className="text-base font-semibold text-gray-900">{money(product.price, product.currency)}</p>}
        </div>
      </Link>
      <ProductReactionButtons product={product} className="mx-3 mb-3" />
      {showAddToCart && (
        // Links into the EXISTING WMPC product/checkout flow — the builder
        // never reimplements cart or checkout (§46). The product page turns
        // ?add=1 / ?buy=1 into the same cart action the catalogue buttons use.
        <div className="flex flex-wrap gap-2 px-3 pb-3">
          <Link
            href={`/products/${product.id}?add=1`}
            className="wb-btn flex-1 rounded-lg border border-gray-300 px-2 py-2 text-center text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Add to cart
          </Link>
          <Link
            href={`/products/${product.id}?buy=1`}
            className="wb-btn flex-1 rounded-lg bg-primary-600 px-2 py-2 text-center text-xs font-medium text-white hover:bg-primary-700"
          >
            Buy now
          </Link>
        </div>
      )}
    </article>
  );
}

function ProductCollection({ node, data, layout }: WidgetProps & { layout: 'grid' | 'list' | 'carousel' }) {
  const products = asProducts(data);
  const columns = Number(prop(node, 'columns', 4));
  const showPrice = prop(node, 'showPrice', true);
  const showRating = prop(node, 'showRating', true);
  const showAddToCart = prop(node, 'showAddToCart', true);

  if (products.length === 0) {
    return <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">No published products match this selection yet.</p>;
  }
  if (layout === 'list') {
    return (
      <div className="flex flex-col gap-3">
        {products.map((product) => <ProductTile key={product.id} product={product} showPrice={showPrice} showRating={showRating} showAddToCart={showAddToCart} />)}
      </div>
    );
  }
  if (layout === 'carousel') {
    return (
      <div className="flex snap-x gap-4 overflow-x-auto pb-2">
        {products.map((product) => (
          <div key={product.id} className="w-60 max-w-[80vw] shrink-0 snap-start">
            <ProductTile product={product} showPrice={showPrice} showRating={showRating} showAddToCart={showAddToCart} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="wb-auto-grid" style={autoGridVars(columns, 1)}>
      {products.map((product) => <ProductTile key={product.id} product={product} showPrice={showPrice} showRating={showRating} showAddToCart={showAddToCart} />)}
    </div>
  );
}

interface MenuNode {
  id: string;
  props?: { label?: string; href?: string; icon?: string; badge?: string };
  children?: MenuNode[];
}

function MenuLink({ item, showIcons, heading = false }: { item: MenuNode; showIcons?: boolean; heading?: boolean }) {
  return (
    <Link
      href={item.props?.href ?? '#'}
      className={heading ? 'text-sm font-semibold text-gray-900' : 'text-sm text-gray-700 hover:text-primary-700'}
    >
      {showIcons && item.props?.icon ? `${item.props.icon} ` : ''}{item.props?.label ?? 'Untitled'}
      {item.props?.badge && <span className="ml-1 rounded bg-[#E5E7EB] px-1.5 text-xs text-slate-700 ring-1 ring-slate-300">{item.props.badge}</span>}
    </Link>
  );
}

interface FormFieldDefinition {
  name: string; label: string; type: string; required: boolean;
  placeholder?: string; helpText?: string; options?: string[];
  validation?: { minLength?: number; maxLength?: number; pattern?: string };
}

type Renderer = (props: WidgetProps) => React.ReactNode;

/**
 * type → renderer. Every widget the backend registry advertises must appear
 * here; tests/visualBuilderRenderer.test.ts fails the build if one is missing,
 * so a widget can never be offered in the editor and then render as nothing.
 */
export const WIDGET_RENDERERS: Record<string, Renderer> = {
  // ---- Layout ----
  container: ({ children }) => <div className="min-w-0 max-w-full">{children}</div>,
  section: ({ node, children }) => <section id={prop(node, 'anchor', undefined as unknown as string)} className="min-w-0 max-w-full">{children}</section>,
  row: ({ node, children }) => (
    <div style={{ display: 'flex', flexDirection: prop(node, 'reverse', false) ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 16 }}>
      {children}
    </div>
  ),
  column: ({ children }) => <div style={{ display: 'flex', flexDirection: 'column', flex: '1 1 240px', minWidth: 0 }}>{children}</div>,
  grid: ({ node, children }) => (
    <div className="wb-auto-grid" style={{ ...autoGridVars(Number(prop(node, 'columns', 3)), 1), gap: Number(prop(node, 'gap', 16)) }}>{children}</div>
  ),
  spacer: ({ node }) => <div style={{ height: Number(prop(node, 'height', 24)) }} aria-hidden />,
  divider: ({ node }) => <hr style={{ borderTopWidth: Number(prop(node, 'thickness', 1)), borderColor: prop(node, 'color', '#e5e7eb'), borderStyle: prop(node, 'style', 'solid') }} />,

  // ---- Basic ----
  heading: ({ node }) => {
    const rawLevel = String(prop(node, 'level', 2)).replace(/^h/i, '');
    const level = Math.min(6, Math.max(1, Number(rawLevel) || 2));
    const Tag = `h${level}` as 'h1';
    const sizeClass = level === 1 ? 'text-3xl sm:text-4xl' : level === 2 ? 'text-2xl sm:text-3xl' : level === 3 ? 'text-xl sm:text-2xl' : 'text-lg';
    return <Tag className={`break-words font-bold text-gray-900 ${sizeClass}`}>{prop(node, 'text', '')}</Tag>;
  },
  text: ({ node }) => <p className="break-words leading-relaxed text-gray-700">{prop(node, 'text', '')}</p>,
  richtext: ({ node }) => (
    // Sanitized server-side on write AND re-checked by the API on read.
    <div className="prose max-w-none break-words" dangerouslySetInnerHTML={{ __html: String(prop(node, 'html', '')) }} />
  ),
  image: ({ node }) => {
    const src = prop(node, 'src', '');
    if (!src) {
      return (
        <div className="flex min-h-[140px] items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-xs text-gray-500">
          Select an image or paste an image URL in the settings panel
        </div>
      );
    }
    const fit = prop(node, 'objectFit', 'cover');
    const radius = prop(node, 'borderRadius', '8px');
    const img = (
      <SmartImage
        src={src}
        alt={prop(node, 'alt', '')}
        width={Number(prop(node, 'width', 1200))}
        height={Number(prop(node, 'height', 800))}
        loading={prop(node, 'loading', 'lazy')}
        style={{ objectFit: fit as React.CSSProperties['objectFit'], borderRadius: String(radius) }}
        className="h-auto max-w-full w-full"
      />
    );
    const href = prop(node, 'href', '');
    return href ? <Link href={href}>{img}</Link> : img;
  },
  // Captions are a WCAG 1.2.2 obligation for prerecorded video. Code cannot
  // author them, but it can stop being the reason they are impossible: the
  // widget now renders a captions track whenever the merchant supplies one.
  // Where none is supplied the <video> is left uncaptioned rather than given
  // an empty track that would claim captions exist.
  video: ({ node }) => {
    const captions = prop(node, 'captions', '');
    return (
      // eslint-disable-next-line jsx-a11y/media-has-caption -- a <track kind="captions"> is rendered whenever the author supplied a captions file (see the conditional below); the rule cannot see a conditional child. Video without captions is a content obligation on the author, tracked in docs/ops/accessibility-runbook.md.
      <video
        src={prop(node, 'src', '')}
        poster={prop(node, 'poster', undefined as unknown as string)}
        controls={prop(node, 'controls', true)}
        autoPlay={prop(node, 'autoplay', false)}
        loop={prop(node, 'loop', false)}
        muted={prop(node, 'muted', true)}
        className="w-full rounded-lg"
      >
        {captions ? (
          <track kind="captions" src={captions} srcLang={prop(node, 'captionsLang', 'en')} label={prop(node, 'captionsLabel', 'Captions')} default />
        ) : null}
      </video>
    );
  },
  button: ({ node }) => {
    const variant = String(prop(node, 'variant', 'primary'));
    const size = String(prop(node, 'size', 'md'));
    const fullWidth = Boolean(prop(node, 'fullWidth', false));
    const variantCls = variant === 'secondary'
      ? 'border border-gray-300 bg-white text-gray-800 hover:bg-gray-50'
      : variant === 'outline'
        ? 'border border-primary-600 bg-transparent text-primary-700 hover:bg-primary-50'
        : variant === 'dark'
          ? 'bg-gray-900 text-white hover:bg-gray-800'
          : 'bg-primary-600 text-white hover:bg-primary-700';
    const sizeCls = size === 'sm' ? 'px-3 py-1.5 text-xs' : size === 'lg' ? 'px-6 py-3 text-base' : 'px-4 py-2.5 text-sm';
    return (
      <Link
        href={prop(node, 'href', '#')}
        className={`wb-btn inline-flex items-center justify-center rounded-lg font-medium transition-colors ${variantCls} ${sizeCls} ${fullWidth ? 'w-full' : ''}`}
      >
        {prop(node, 'label', 'Button')}
      </Link>
    );
  },
  icon: ({ node }) => <span style={{ fontSize: Number(prop(node, 'size', 24)), color: prop(node, 'color', 'inherit') }}>{prop(node, 'name', '★')}</span>,
  link: ({ node }) => <Link className="text-primary-600 underline hover:text-primary-700" href={prop(node, 'href', '#')}>{prop(node, 'label', 'Link')}</Link>,
  social_links: ({ node }) => {
    const links = prop(node, 'links', []) as Array<{ label?: string; href?: string; icon?: string; platform?: string }>;
    if (!Array.isArray(links) || links.length === 0) {
      return <p className="text-xs text-gray-500">Add your store social links in the inspector panel.</p>;
    }
    const align = String(prop(node, 'align', 'left'));
    const justifyCls = align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start';
    return (
      <div className={`flex flex-wrap gap-2.5 ${justifyCls}`}>
        {links.map((entry, index) => (
          <Link
            key={index}
            href={entry.href ?? '#'}
            target={entry.href?.startsWith('http') ? '_blank' : undefined}
            rel={entry.href?.startsWith('http') ? 'noopener noreferrer' : undefined}
            className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:border-primary-400 hover:text-primary-700"
          >
            <span>{entry.icon ?? '🌐'}</span>
            <span>{entry.label ?? entry.platform ?? 'Social'}</span>
          </Link>
        ))}
      </div>
    );
  },
  embed: ({ node }) => {
    const url = prop(node, 'url', '');
    return url ? <iframe src={url} className="aspect-video w-full rounded-lg" loading="lazy" sandbox="allow-scripts allow-same-origin allow-presentation" title="Embedded content" /> : null;
  },

  // ---- Commerce ----
  product: ({ data }) => {
    const product = data as ProductCard | null;
    if (!product) {
      return <p className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500">Choose a published product in the inspector to display it here.</p>;
    }
    return <div className="max-w-xs"><ProductTile product={product} /></div>;
  },
  product_grid: (props) => <ProductCollection {...props} layout="grid" />,
  product_list: (props) => <ProductCollection {...props} layout="list" />,
  product_carousel: (props) => <ProductCollection {...props} layout="carousel" />,
  best_sellers: (props) => <ProductCollection {...props} layout="grid" />,
  new_arrivals: (props) => <ProductCollection {...props} layout="grid" />,
  featured_products: (props) => <ProductCollection {...props} layout="grid" />,
  related_products: (props) => <ProductCollection {...props} layout="carousel" />,
  recommended_products: (props) => <ProductCollection {...props} layout="carousel" />,
  recently_viewed: (props) => <ProductCollection {...props} layout="carousel" />,
  store_products: (props) => <ProductCollection {...props} layout="grid" />,
  collection: (props) => <ProductCollection {...props} layout="grid" />,
  featured_collections: ({ node, data }) => {
    const collections = Array.isArray(data)
      ? data as Array<{ id: number; name: string; slug: string; description?: string | null; cover_image?: string | null; product_count?: number }>
      : [];
    if (collections.length === 0) {
      return (
        <p className="rounded-lg border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500">
          No featured collections are linked to published products yet.
        </p>
      );
    }
    const columns = Number(prop(node, 'columns', 3));
    const showDescription = Boolean(prop(node, 'showDescription', true));
    const showCount = Boolean(prop(node, 'showCount', true));
    return (
      <div className="wb-auto-grid" style={autoGridVars(columns, 1)}>
        {collections.map((collection) => (
          <Link
            key={collection.id}
            href={`/products?collection=${encodeURIComponent(collection.slug)}`}
            className="group flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white transition-all hover:border-primary-400 hover:shadow-md"
          >
            {collection.cover_image && (
              <div className="relative aspect-[16/9] w-full bg-gray-100">
                <SmartImage src={collection.cover_image} alt={collection.name} fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover" />
              </div>
            )}
            <div className="flex flex-1 flex-col justify-between p-4">
              <div>
                <h4 className="font-semibold text-gray-900 group-hover:text-primary-700">{collection.name}</h4>
                {showDescription && collection.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-gray-600">{collection.description}</p>
                )}
              </div>
              {showCount && typeof collection.product_count === 'number' && (
                <span className="mt-3 inline-block text-xs font-medium text-primary-700">
                  {collection.product_count} {collection.product_count === 1 ? 'product' : 'products'} →
                </span>
              )}
            </div>
          </Link>
        ))}
      </div>
    );
  },
  service_list: ({ node, data }) => {
    const services = asProducts(data);
    if (services.length === 0) {
      return (
        <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
          No published service listings are available for this store yet.
        </p>
      );
    }
    const columns = Number(prop(node, 'columns', 3));
    const showPrice = Boolean(prop(node, 'showPrice', true));
    const showDuration = Boolean(prop(node, 'showDuration', true));
    const showDeliveryMode = Boolean(prop(node, 'showDeliveryMode', true));
    const buttonLabel = String(prop(node, 'buttonLabel', 'View Service'));
    return (
      <div className="wb-auto-grid" style={autoGridVars(columns, 1)}>
        {services.map((service) => {
          const image = firstImage(service.images);
          const ext = service.service_extension;
          const unit = ext?.pricing_unit ? ` / ${ext.pricing_unit.toLowerCase().replace(/_/g, ' ')}` : '';
          return (
            <article key={service.id} className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white transition-shadow hover:shadow-md">
              {image && (
                <Link href={`/products/${service.id}`} className="relative block aspect-[16/10] bg-gray-50">
                  <SmartImage src={image} alt={service.name} fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover" />
                </Link>
              )}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {showDeliveryMode && ext?.delivery_mode && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                        {ext.delivery_mode.replace(/_/g, ' ')}
                      </span>
                    )}
                    {showDuration && ext?.duration_minutes ? (
                      <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] text-gray-600">
                        {ext.duration_minutes} min
                      </span>
                    ) : null}
                  </div>
                  <Link href={`/products/${service.id}`} className="block">
                    <h3 className="text-base font-semibold text-gray-900 hover:text-primary-700">{service.name}</h3>
                  </Link>
                  {(ext?.headline || service.description) && (
                    <p className="line-clamp-2 text-xs text-gray-600">{ext?.headline || service.description}</p>
                  )}
                  <Stars rating={Number(service.average_rating)} count={service.rating_count} />
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
                  {showPrice ? (
                    <p className="text-sm font-bold text-gray-900">
                      {money(service.price, service.currency)}
                      <span className="text-xs font-normal text-gray-500">{unit}</span>
                    </p>
                  ) : <span />}
                  <Link
                    href={`/products/${service.id}`}
                    className="wb-btn rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700"
                  >
                    {buttonLabel}
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  },
  flash_sale: ({ node, data }) => (
    <div className="rounded-xl bg-red-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-red-700">{prop(node, 'title', 'Flash sale')}</h3>
        {prop(node, 'endsAt', '') && <span className="text-sm text-red-600">Ends {new Date(String(prop(node, 'endsAt', ''))).toLocaleString()}</span>}
      </div>
      <ProductCollection node={node} data={data} layout="grid" />
    </div>
  ),
  product_categories: ({ node, data }) => {
    const categories = Array.isArray(data)
      ? data as Array<{ id: number; name: string; slug: string; product_count?: number }>
      : [];
    if (categories.length === 0) {
      return <p className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500">No active categories available yet.</p>;
    }
    const columns = Number(prop(node, 'columns', 4));
    const showCount = Boolean(prop(node, 'showCount', false));
    return (
      <div className="wb-auto-grid" style={autoGridVars(columns, 2)}>
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/products?category=${encodeURIComponent(category.slug)}`}
            className="flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-white p-4 text-center text-sm font-medium text-gray-900 transition-colors hover:border-primary-400 hover:bg-primary-50/40"
          >
            <span>{category.name}</span>
            {showCount && typeof category.product_count === 'number' && (
              <span className="mt-1 text-xs font-normal text-gray-500">{category.product_count} items</span>
            )}
          </Link>
        ))}
      </div>
    );
  },
  store_categories: ({ node, data }) => WIDGET_RENDERERS.product_categories({ node, data }),
  product_search: ({ node }) => (
    <form action="/search" method="get" className="flex gap-2">
      <input name="q" placeholder={prop(node, 'placeholder', 'Search products…')} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
      <button className="wb-btn rounded-lg bg-primary-600 px-4 py-2 text-sm text-white" type="submit">Search</button>
    </form>
  ),
  product_filters: ({ node }) => (
    <div className="space-y-2 rounded-lg border border-gray-200 p-4 text-sm">
      <p className="font-medium text-gray-900">Filters</p>
      {(prop(node, 'facets', ['category', 'price', 'rating']) as string[]).map((facet) => (
        <div key={facet} className="capitalize text-gray-600">{facet}</div>
      ))}
    </div>
  ),
  product_sort: ({ node }) => (
    <select className="rounded-lg border border-gray-300 px-3 py-2 text-sm" defaultValue="">
      <option value="">Sort</option>
      {(prop(node, 'options', ['newest', 'price_asc', 'price_desc', 'rating']) as string[]).map((option) => (
        <option key={option} value={option}>{option.replace(/_/g, ' ')}</option>
      ))}
    </select>
  ),
  pagination: ({ node }) => <nav className="flex justify-center gap-2 text-sm text-gray-600">{prop(node, 'mode', 'pages') === 'pages' ? '1 2 3 →' : 'Load more'}</nav>,
  product_title: ({ node, data }) => {
    const product = data as ProductCard | null;
    const level = Math.min(6, Math.max(1, Number(prop(node, 'level', 1))));
    const Tag = `h${level}` as 'h1';
    return <Tag className="text-2xl font-bold text-gray-900">{product?.name ?? 'Product title'}</Tag>;
  },
  product_price: ({ data }) => {
    const product = data as ProductCard | null;
    return <p className="text-2xl font-bold text-gray-900">{product ? money(product.price, product.currency) : ''}</p>;
  },
  product_images: ({ data }) => {
    const product = data as ProductCard | null;
    const image = firstImage(product?.images);
    return image ? <SmartImage src={image} alt={product?.name ?? ''} width={800} height={800} className="w-full rounded-lg object-cover" /> : null;
  },
  product_gallery: ({ data }) => {
    const product = data as ProductCard | null;
    const images = Array.isArray(product?.images) ? product?.images as string[] : [];
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {images.slice(0, 8).map((src, index) => (
          <SmartImage key={index} src={typeof src === 'string' ? src : ''} alt={`${product?.name ?? ''} ${index + 1}`} width={200} height={200} className="rounded object-cover" />
        ))}
      </div>
    );
  },
  product_description: ({ data }) => <p className="text-gray-700">{(data as { description?: string } | null)?.description ?? ''}</p>,
  product_specifications: ({ node }) => (
    <dl className="wb-auto-grid" style={autoGridVars(Number(prop(node, 'columns', 2)), 1)} />
  ),
  product_variants: () => <div className="flex gap-2 text-sm text-gray-600">Variants are selected on the product page.</div>,
  product_sku: ({ node, data }) => <p className="text-xs text-gray-500">{prop(node, 'prefix', 'SKU')}: {(data as { id?: number } | null)?.id ?? '—'}</p>,
  product_stock: ({ data }) => {
    const product = data as ProductCard | null;
    if (!product) return null;
    return <p className={`text-sm ${product.stock > 0 ? 'text-green-700' : 'text-red-600'}`}>{product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock'}</p>;
  },
  product_rating: ({ node, data }) => {
    const product = data as ProductCard | null;
    return <Stars rating={Number(product?.average_rating ?? 0)} count={product?.rating_count} showCount={prop(node, 'showCount', true)} />;
  },
  product_reviews: ({ data }) => {
    const reviews = Array.isArray(data)
      ? data as Array<{ id: number; rating: number; title?: string; body?: string; is_verified_purchase?: boolean; product?: { id: number; name: string } | null }>
      : [];
    if (reviews.length === 0) {
      return <p className="rounded-lg border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500">No published customer reviews yet.</p>;
    }
    return (
      <ul className="wb-auto-grid" style={autoGridVars(2, 1)}>
        {reviews.map((review) => (
          <li key={review.id} className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <Stars rating={review.rating} showCount={false} />
              {review.is_verified_purchase && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">✓ Verified purchase</span>}
            </div>
            {review.title && <p className="mt-2 font-medium text-gray-900">{review.title}</p>}
            {review.body && <p className="mt-1 text-sm text-gray-600">{review.body}</p>}
            {review.product?.name && (
              <Link href={`/products/${review.product.id}`} className="mt-2 inline-block text-xs text-primary-700 hover:underline">
                {review.product.name}
              </Link>
            )}
          </li>
        ))}
      </ul>
    );
  },
  store_reviews: (props) => WIDGET_RENDERERS.product_reviews(props),
  quantity_selector: ({ node }) => (
    <input type="number" min={Number(prop(node, 'min', 1))} max={Number(prop(node, 'max', 99))} defaultValue={1} className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-sm" aria-label="Quantity" />
  ),
  add_to_cart: ({ node, data }) => {
    const product = data as ProductCard | null;
    return (
      <Link
        href={product ? `/products/${product.id}?add=1` : '/products'}
        className={`wb-btn inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 ${prop(node, 'fullWidth', false) ? 'w-full' : ''}`}
      >
        {prop(node, 'label', 'Add to cart')}
      </Link>
    );
  },
  buy_now: ({ node, data }) => {
    const product = data as ProductCard | null;
    // Routes into the EXISTING product + checkout flow — the builder never
    // replaces cart or checkout.
    return <Link href={product ? `/products/${product.id}?buy=1` : '/products'} className="wb-btn inline-flex rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white">{prop(node, 'label', 'Buy now')}</Link>;
  },
  wishlist_button: ({ node }) => <Link href="/wishlist" className="inline-flex items-center gap-1 text-sm text-gray-700">❤️ {!prop(node, 'iconOnly', false) && prop(node, 'label', 'Wishlist')}</Link>,
  compare_button: ({ node }) => <button type="button" className="text-sm text-gray-700">⇄ {prop(node, 'label', 'Compare')}</button>,
  cart: () => <Link href="/cart" className="wb-btn inline-flex rounded-lg border border-gray-300 px-4 py-2 text-sm">View cart</Link>,
  mini_cart: () => <Link href="/cart" className="inline-flex items-center gap-1 text-sm text-gray-700">🛒 Cart</Link>,
  coupon: ({ node }) => (
    <div className="rounded-lg border border-dashed border-slate-400 bg-[#E5E7EB] p-3 text-sm">
      <p className="font-semibold text-primary-800">{prop(node, 'label', 'Use code')} {prop(node, 'code', '')}</p>
      {prop(node, 'description', '') && <p className="text-primary-700">{prop(node, 'description', '')}</p>}
    </div>
  ),
  countdown: ({ node }) => (
    <p className="text-sm font-medium text-gray-900" suppressHydrationWarning>
      {prop(node, 'label', 'Ends in')} {new Date(String(prop(node, 'endsAt', Date.now()))).toLocaleString()}
    </p>
  ),
  shipping_info: ({ node }) => <p className="text-sm text-gray-600">🚚 {prop(node, 'text', 'Delivery times are shown at checkout.')}</p>,

  // ---- Store ----
  store_header: ({ node, data }) => {
    const store = data as StoreIdentityView | null;
    if (!store) {
      return (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6 text-sm text-gray-600">
          Store header connects automatically to your WMPC vendor profile (logo, cover image, verified badge, and catalogue metrics).
        </div>
      );
    }
    const showBanner = Boolean(prop(node, 'showBanner', true));
    const showLogo = Boolean(prop(node, 'showLogo', true));
    const showDescription = Boolean(prop(node, 'showDescription', true));
    const showRating = Boolean(prop(node, 'showRating', true));
    const showVerified = Boolean(prop(node, 'showVerified', true));
    const showContact = Boolean(prop(node, 'showContact', true));
    const initials = (store.business_name ?? 'S').slice(0, 2).toUpperCase();
    return (
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {showBanner && (
          <div
            className="relative h-36 w-full bg-gradient-to-r from-slate-800 via-slate-900 to-indigo-950 sm:h-48"
            style={store.cover_image_url ? { backgroundImage: `url(${store.cover_image_url})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
          />
        )}
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {showLogo && (
              store.logo_url ? (
                <SmartImage
                  src={store.logo_url}
                  alt={store.business_name ?? 'Store logo'}
                  width={72}
                  height={72}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-gray-200 bg-white object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary-600 text-lg font-bold text-white shadow-sm">
                  {initials}
                </div>
              )
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-bold text-gray-900 sm:text-2xl">{store.business_name}</h1>
                {showVerified && store.is_verified && (
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                    ✓ Verified Store
                  </span>
                )}
              </div>
              {showDescription && (store.tagline || store.business_description) && (
                <p className="line-clamp-2 max-w-2xl text-sm text-gray-600">{store.tagline || store.business_description}</p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-gray-500">
                {showRating && store.average_rating != null && (
                  <Stars rating={Number(store.average_rating)} count={store.review_count} />
                )}
                {typeof store.product_count === 'number' && (
                  <span>{store.product_count} {store.product_count === 1 ? 'listing' : 'listings'}</span>
                )}
                {store.location && <span>📍 {store.location}</span>}
              </div>
            </div>
          </div>
          {showContact && store.id && (
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/stores/${store.id}`}
                className="wb-btn rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Full Catalogue
              </Link>
              <Link
                href={`/messages?vendor=${store.id}`}
                className="wb-btn rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-primary-700"
              >
                Message Store
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  },
  store_logo: ({ node, data }) => {
    const store = data as StoreIdentityView | null;
    if (!store?.logo_url) return <span className="font-semibold text-gray-900">{store?.business_name ?? ''}</span>;
    return (
      <Link href={prop(node, 'href', '/')}>
        <SmartImage src={store.logo_url} alt={store.business_name ?? 'Store'} width={160} height={Number(prop(node, 'height', 40))} className="h-10 w-auto object-contain" />
      </Link>
    );
  },
  store_name: ({ node, data }) => {
    const store = data as StoreIdentityView | null;
    const level = Math.min(6, Math.max(1, Number(prop(node, 'level', 2))));
    const Tag = `h${level}` as 'h1';
    return <Tag className="font-bold text-gray-900">{store?.business_name ?? ''}</Tag>;
  },
  store_description: ({ node, data }) => {
    const text = (data as StoreIdentityView | null)?.business_description ?? '';
    const maxLen = Number(prop(node, 'truncate', 0));
    const display = maxLen > 0 && text.length > maxLen ? `${text.slice(0, maxLen).trimEnd()}…` : text;
    return <p className="leading-relaxed text-gray-700">{display}</p>;
  },
  store_rating: ({ node, data }) => {
    const store = data as StoreIdentityView | null;
    return <Stars rating={Number(store?.average_rating ?? 0)} count={store?.review_count} showCount={prop(node, 'showCount', true)} />;
  },
  store_contact: ({ node, data }) => {
    const store = data as StoreIdentityView | null;
    const heading = String(prop(node, 'heading', 'Contact Store'));
    const showEmail = Boolean(prop(node, 'showEmail', true));
    const showPhone = Boolean(prop(node, 'showPhone', true));
    const showChat = Boolean(prop(node, 'showChat', true));
    const showLocation = Boolean(prop(node, 'showLocation', true));
    const customSocials = prop(node, 'socials', []) as Array<{ label?: string; href?: string }>;
    return (
      <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-5">
        <h3 className="text-base font-semibold text-gray-900">{heading}</h3>
        {store?.business_name && <p className="text-sm text-gray-600">{store.business_name}</p>}
        <div className="space-y-1.5 text-sm text-gray-700">
          {showLocation && store?.location && <p>📍 {store.location}</p>}
          {showEmail && store?.support_email && (
            <p>✉️ <a href={`mailto:${store.support_email}`} className="text-primary-700 hover:underline">{store.support_email}</a></p>
          )}
          {showPhone && store?.support_phone && (
            <p>📞 <a href={`tel:${store.support_phone}`} className="text-primary-700 hover:underline">{store.support_phone}</a></p>
          )}
        </div>
        {showChat && (
          <Link
            href={store?.id ? `/messages?vendor=${store.id}` : '/messages'}
            className="wb-btn inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-primary-700"
          >
            💬 Message {store?.business_name ?? 'seller'} on WMPC
          </Link>
        )}
        {Array.isArray(customSocials) && customSocials.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {customSocials.map((item, idx) => (
              <Link key={idx} href={item.href ?? '#'} className="text-xs font-medium text-primary-700 hover:underline">
                {item.label ?? 'Social'}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  },
  store_policies: ({ node }) => (
    <div className="space-y-2 text-sm text-gray-600">
      {(prop(node, 'sections', []) as Array<{ title?: string; body?: string }>).map((section, index) => (
        <div key={index}><p className="font-medium text-gray-900">{section.title}</p><p>{section.body}</p></div>
      ))}
    </div>
  ),
  seller_card: ({ node, data }) => {
    const store = data as StoreIdentityView | null;
    if (!store) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex items-center gap-3">
          {store.logo_url && <SmartImage src={store.logo_url} alt={store.business_name ?? ''} width={48} height={48} className="h-12 w-12 rounded-full object-cover" />}
          <div>
            <p className="font-semibold text-gray-900">{store.business_name}</p>
            <div className="flex flex-wrap items-center gap-2">
              {store.is_verified && <span className="text-xs text-green-700">✓ Verified seller</span>}
              {prop(node, 'showRating', true) && store.average_rating != null && (
                <Stars rating={Number(store.average_rating)} count={store.review_count} />
              )}
            </div>
            {prop(node, 'showDescription', false) && store.business_description && (
              <p className="mt-1 line-clamp-2 max-w-md text-xs text-gray-600">{store.business_description}</p>
            )}
          </div>
        </div>
        {prop(node, 'showProductsLink', true) && store.id && (
          <Link href={`/stores/${store.id}`} className="wb-btn rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
            Visit Store
          </Link>
        )}
      </div>
    );
  },

  // ---- Content ----
  gallery: ({ node }) => {
    const images = prop(node, 'images', []) as Array<{ src?: string; alt?: string }>;
    const valid = Array.isArray(images) ? images.filter((item) => item?.src) : [];
    if (valid.length === 0) {
      return <p className="rounded-lg border border-dashed border-gray-300 p-5 text-center text-xs text-gray-500">Add images to this gallery in the settings panel.</p>;
    }
    return (
      <div className="wb-auto-grid" style={{ ...autoGridVars(Number(prop(node, 'columns', 3)), 1), gap: Number(prop(node, 'gap', 12)) }}>
        {valid.map((image, index) => (
          <SmartImage key={index} src={image.src!} alt={image.alt ?? ''} width={600} height={450} className="aspect-[4/3] w-full rounded-lg object-cover" />
        ))}
      </div>
    );
  },
  slider: ({ node }) => (
    <div className="flex snap-x gap-4 overflow-x-auto">
      {(prop(node, 'slides', []) as Array<{ image?: string; heading?: string; subheading?: string }>).map((slide, index) => (
        <div
          key={index}
          className="relative w-full shrink-0 snap-start overflow-hidden rounded-xl bg-gray-100 p-8 text-center"
          style={slide.image ? { backgroundImage: `url(${slide.image})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
        >
          {slide.heading && <p className={`text-xl font-semibold ${slide.image ? 'text-white' : 'text-gray-900'}`}>{slide.heading}</p>}
          {slide.subheading && <p className={`mt-1 text-sm ${slide.image ? 'text-gray-100' : 'text-gray-600'}`}>{slide.subheading}</p>}
        </div>
      ))}
    </div>
  ),
  carousel: ({ children }) => <div className="flex snap-x gap-4 overflow-x-auto">{children}</div>,
  testimonials: ({ node }) => (
    <div className="wb-auto-grid" style={autoGridVars(Number(prop(node, 'columns', 3)), 1)}>
      {(prop(node, 'items', []) as Array<{ quote?: string; author?: string; role?: string }>).map((item, index) => (
        <blockquote key={index} className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-700">“{item.quote}”</p>
          <footer className="mt-2 text-xs text-gray-500">— {item.author}{item.role ? `, ${item.role}` : ''}</footer>
        </blockquote>
      ))}
    </div>
  ),
  faq: ({ node }) => (
    <div className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
      {(prop(node, 'items', []) as Array<{ question?: string; answer?: string }>).map((item, index) => (
        <details key={index} className="p-4">
          <summary className="cursor-pointer font-medium text-gray-900">{item.question}</summary>
          <p className="mt-2 text-sm text-gray-600">{item.answer}</p>
        </details>
      ))}
    </div>
  ),
  accordion: (props) => WIDGET_RENDERERS.faq(props),
  tabs: ({ node }) => (
    <div className="space-y-3">
      {(prop(node, 'items', []) as Array<{ title?: string; body?: string }>).map((item, index) => (
        <details key={index} open={index === 0} className="rounded-lg border border-gray-200 bg-white p-3">
          <summary className="cursor-pointer font-medium">{item.title}</summary>
          <p className="mt-2 text-sm text-gray-600">{item.body}</p>
        </details>
      ))}
    </div>
  ),
  pricing_table: ({ node }) => (
    <div className="wb-auto-grid" style={autoGridVars(3, 1)}>
      {(prop(node, 'plans', []) as Array<{ name?: string; price?: string; features?: string[] }>).map((plan, index) => (
        <div key={index} className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="font-semibold text-gray-900">{plan.name}</p>
          <p className="my-2 text-2xl font-bold text-gray-900">{plan.price}</p>
          <ul className="space-y-1 text-sm text-gray-600">{(plan.features ?? []).map((feature, i) => <li key={i}>• {feature}</li>)}</ul>
        </div>
      ))}
    </div>
  ),
  cta: ({ node }) => (
    <div className={`rounded-2xl bg-gray-900 p-6 sm:p-8 ${alignClass(prop(node, 'align', 'center'), 'center')}`}>
      <h3 className="text-xl font-bold text-white sm:text-2xl">{prop(node, 'heading', '')}</h3>
      {prop(node, 'body', '') && <p className="mt-2 text-sm text-gray-300 sm:text-base">{prop(node, 'body', '')}</p>}
      {prop(node, 'buttonLabel', '') && (
        <Link href={prop(node, 'buttonHref', '#')} className="wb-btn mt-4 inline-flex rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-gray-900 hover:bg-gray-100">
          {prop(node, 'buttonLabel', '')}
        </Link>
      )}
    </div>
  ),
  hero: ({ node }) => {
    const image = prop(node, 'image', '');
    const minHeight = prop(node, 'minHeight', '');
    const align = prop<string>(node, 'align', 'left');
    const btnAlign = align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start';
    return (
      <div
        className="relative flex items-center overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-6 sm:p-10"
        style={{
          ...(image ? { backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}),
          ...(minHeight ? { minHeight: typeof minHeight === 'number' ? `${minHeight}px` : String(minHeight) } : {}),
        }}
      >
        {image && prop(node, 'overlay', true) && <div className="absolute inset-0 bg-black/50" />}
        <div className={`relative w-full max-w-3xl ${align === 'center' ? 'mx-auto' : align === 'right' ? 'ml-auto' : ''} ${alignClass(align, 'left')}`}>
          <h2 className="break-words text-2xl font-bold text-white sm:text-4xl">{prop(node, 'heading', 'Welcome to our store')}</h2>
          {prop(node, 'subheading', '') && (
            <p className="mt-3 text-sm text-slate-200 sm:text-base">{prop(node, 'subheading', '')}</p>
          )}
          {(prop(node, 'buttonLabel', '') || prop(node, 'secondaryButtonLabel', '')) && (
            <div className={`mt-5 flex flex-wrap gap-3 ${btnAlign}`}>
              {prop(node, 'buttonLabel', '') && (
                <Link href={prop(node, 'buttonHref', '#')} className="wb-btn inline-flex rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-700">
                  {prop(node, 'buttonLabel', '')}
                </Link>
              )}
              {prop(node, 'secondaryButtonLabel', '') && (
                <Link href={prop(node, 'secondaryButtonHref', '#')} className="wb-btn inline-flex rounded-lg border border-white/40 bg-white/10 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/20">
                  {prop(node, 'secondaryButtonLabel', '')}
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    );
  },
  newsletter: ({ node }) => (
    <StorefrontNewsletterForm
      heading={String(prop(node, 'heading', 'Stay in the loop'))}
      body={String(prop(node, 'body', ''))}
      placeholder={String(prop(node, 'placeholder', 'you@example.com'))}
      buttonLabel={String(prop(node, 'buttonLabel', 'Subscribe'))}
    />
  ),
  map: ({ node }) => (
    <div className="flex items-center justify-center rounded-xl border border-gray-200 bg-gray-100 p-6 text-center text-sm text-gray-600" style={{ height: Number(prop(node, 'height', 240)) }}>
      📍 {prop(node, 'address', 'Store location')}
    </div>
  ),
  blog_posts: ({ node, data }) => {
    const posts = Array.isArray(data)
      ? data as Array<{ id: number; title: string; slug: string; excerpt?: string | null; cover_image_url?: string | null }>
      : [];
    if (posts.length === 0) {
      return <div className="rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-500">No published blog posts yet.</div>;
    }
    return (
      <div className="wb-auto-grid" style={autoGridVars(Number(prop(node, 'columns', 3)), 1)}>
        {posts.map((post) => (
          <Link key={post.id} href={`/blog/${post.slug}`} className="overflow-hidden rounded-xl border border-gray-200 bg-white p-4 hover:border-primary-400">
            <h4 className="font-semibold text-gray-900">{post.title}</h4>
            {post.excerpt && <p className="mt-1 line-clamp-2 text-xs text-gray-600">{post.excerpt}</p>}
          </Link>
        ))}
      </div>
    );
  },
  social_share: ({ node }) => (
    <div className="flex flex-wrap gap-2 text-sm text-gray-600">
      {(prop(node, 'networks', ['x', 'facebook', 'whatsapp']) as string[]).map((network) => (
        <span key={network} className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium capitalize text-gray-700">{network}</span>
      ))}
    </div>
  ),
  banner: ({ node }) => {
    const image = prop(node, 'image', '');
    const heading = prop(node, 'heading', '');
    const body = prop(node, 'body', '');
    const buttonLabel = prop(node, 'buttonLabel', '');
    const href = prop(node, 'href', '');
    const align = prop(node, 'align', 'left');
    const inner = (
      <div className="overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-amber-50">
        {image && <SmartImage src={image} alt={heading || 'Banner'} width={1200} height={360} className="h-auto w-full object-cover" />}
        {(heading || body || buttonLabel) && (
          <div className={`p-6 sm:p-8 ${alignClass(align, 'left')}`}>
            {heading && <p className="text-xl font-bold text-gray-900 sm:text-2xl">{heading}</p>}
            {body && <p className="mt-1.5 text-sm text-gray-600">{body}</p>}
            {buttonLabel && (
              <span className="wb-btn mt-4 inline-flex rounded-lg bg-primary-600 px-4 py-2 text-xs font-medium text-white">
                {buttonLabel}
              </span>
            )}
          </div>
        )}
      </div>
    );
    return href ? <Link href={href} className="block">{inner}</Link> : inner;
  },

  // ---- Forms ----
  form: ({ node, data }) => {
    // Fields come from the WINDELS forms service (resolved server-side), so
    // the designed form and the rendered form can never drift apart.
    const form = data as { id: number; name: string; fields?: StorefrontFormField[] } | null;
    const fields = Array.isArray(form?.fields) ? form!.fields : [];
    return (
      <StorefrontDynamicForm
        formId={form?.id ?? prop(node, 'formId', '')}
        fields={fields}
        submitLabel={String(prop(node, 'submitLabel', 'Submit'))}
        successMessage={String(prop(node, 'successMessage', ''))}
        redirectUrl={String(prop(node, 'redirectUrl', ''))}
      />
    );
  },

  // ---- Navigation ----
  navigation: ({ node, data, children }) => {
    const menu = data as { tree?: { root?: { children?: MenuNode[] } } } | null;
    const items = menu?.tree?.root?.children ?? [];
    const showIcons = Boolean(prop(node, 'showIcons', false));
    return (
      <nav className={String(prop(node, 'orientation', 'horizontal')) === 'vertical' ? 'flex flex-col gap-2' : 'flex flex-wrap items-center gap-4'}>
        {items.length > 0 ? items.map((item) => <MenuLink key={item.id} item={item} showIcons={showIcons} />) : children}
      </nav>
    );
  },
  mega_menu: ({ node, data, children }) => {
    const menu = data as { tree?: { root?: { children?: MenuNode[] } } } | null;
    const columns = menu?.tree?.root?.children ?? [];
    return (
      <div className="wb-auto-grid rounded-xl border border-gray-200 bg-white p-4 shadow-sm" style={autoGridVars(Number(prop(node, 'columns', 4)), 1)}>
        {columns.length > 0
          ? columns.map((column) => (
            <div key={column.id}>
              <MenuLink item={column} showIcons heading />
              {(column.children ?? []).length > 0 && (
                <ul className="mt-2 space-y-1">
                  {(column.children ?? []).map((child) => (
                    <li key={child.id}><MenuLink item={child} showIcons={false} /></li>
                  ))}
                </ul>
              )}
            </div>
          ))
          : children}
      </div>
    );
  },
  menu_item: ({ node, children }) => (
    <div>
      <Link href={prop(node, 'href', '#')} className="text-sm font-medium text-gray-800 hover:text-primary-700">
        {prop(node, 'icon', '')} {prop(node, 'label', '')}
        {prop(node, 'badge', '') && <span className="ml-1 rounded bg-[#E5E7EB] px-1.5 text-xs text-slate-700 ring-1 ring-slate-300">{prop(node, 'badge', '')}</span>}
      </Link>
      {children && <div className="mt-2 space-y-1">{children}</div>}
    </div>
  ),
  breadcrumbs: ({ node }) => <nav className="text-sm text-gray-500">Home {prop(node, 'separator', '›')} …</nav>,
  search_bar: (props) => WIDGET_RENDERERS.product_search(props),
  account_menu: ({ node }) => <Link href="/dashboard" className="text-sm text-gray-700">👤 {prop(node, 'showName', false) ? 'My account' : ''}</Link>,
  currency_selector: ({ node }) => (
    <select className="rounded border border-gray-300 px-2 py-1 text-sm" defaultValue="">
      {(prop(node, 'currencies', ['NGN', 'USD']) as string[]).map((currency) => <option key={currency}>{currency}</option>)}
    </select>
  ),
  language_selector: ({ node }) => (
    <select className="rounded border border-gray-300 px-2 py-1 text-sm" defaultValue="">
      {(prop(node, 'languages', ['en']) as string[]).map((language) => <option key={language}>{language}</option>)}
    </select>
  ),
  announcement_bar: ({ node }) => (
    <div className="bg-primary-600 px-4 py-2 text-center text-sm text-white">
      <Link href={prop(node, 'href', '#')}>{prop(node, 'text', '')}</Link>
    </div>
  ),

  // ---- Composition ----
  component_ref: ({ children }) => <>{children}</>,
  loop: ({ node, data, children }) => {
    // The loop's own children are the TEMPLATE; each resolved row is bound
    // into a copy of them. Rendering happens in BuilderRenderer, which knows
    // the child nodes — here we only lay the repeats out.
    const payload = data as { rows?: unknown[] } | null;
    const rows = Array.isArray(payload?.rows) ? payload!.rows : [];
    if (rows.length === 0) {
      return <p className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500">Nothing to show here yet.</p>;
    }
    return (
      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(220px, 1fr))` }}>
        {children}
      </div>
    );
  },
};

export const RENDERABLE_WIDGET_TYPES = Object.keys(WIDGET_RENDERERS);
