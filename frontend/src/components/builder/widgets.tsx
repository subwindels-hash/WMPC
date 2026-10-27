import Link from 'next/link';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import Image from 'next/image';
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
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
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

/** The product card used by every product-listing widget. */
export function ProductTile({ product, showPrice = true, showRating = true, showAddToCart = true }: {
  product: ProductCard; showPrice?: boolean; showRating?: boolean; showAddToCart?: boolean;
}) {
  const image = firstImage(product.images);
  return (
    <article className="group overflow-hidden rounded-xl border border-gray-200 bg-white transition-shadow hover:shadow-md">
      {/* The catalogue route is /products/<id>; slug URLs resolve to NaN and
          land on "Product unavailable", so every builder link uses the id. */}
      <Link href={`/products/${product.id}`} className="block">
        <div className="relative aspect-square bg-gray-50">
          {image
            ? <Image src={image} alt={product.name} fill sizes="(max-width:768px) 50vw, 25vw" className="object-cover" />
            : <div className="flex h-full items-center justify-center text-3xl text-gray-300">🛍️</div>}
          {product.stock <= 0 && (
            <span className="absolute left-2 top-2 rounded bg-gray-900/80 px-2 py-0.5 text-xs text-white">Out of stock</span>
          )}
        </div>
        <div className="space-y-1 p-3">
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
        <div className="flex gap-2 px-3 pb-3">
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
    return <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">No products match this selection yet.</p>;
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
          <div key={product.id} className="w-56 shrink-0 snap-start">
            <ProductTile product={product} showPrice={showPrice} showRating={showRating} showAddToCart={showAddToCart} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${Math.max(140, Math.floor(1100 / Math.max(1, columns)))}px, 1fr))` }}>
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
  container: ({ children }) => <div>{children}</div>,
  section: ({ node, children }) => <section id={prop(node, 'anchor', undefined as unknown as string)}>{children}</section>,
  row: ({ node, children }) => <div style={{ display: 'flex', flexDirection: prop(node, 'reverse', false) ? 'row-reverse' : 'row', gap: 16 }}>{children}</div>,
  column: ({ children }) => <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>{children}</div>,
  grid: ({ node, children }) => (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Number(prop(node, 'columns', 3))}, minmax(0,1fr))`, gap: Number(prop(node, 'gap', 16)) }}>{children}</div>
  ),
  spacer: ({ node }) => <div style={{ height: Number(prop(node, 'height', 24)) }} aria-hidden />,
  divider: ({ node }) => <hr style={{ borderTopWidth: Number(prop(node, 'thickness', 1)), borderColor: prop(node, 'color', '#e5e7eb'), borderStyle: prop(node, 'style', 'solid') }} />,

  // ---- Basic ----
  heading: ({ node }) => {
    const level = Math.min(6, Math.max(1, Number(prop(node, 'level', 2))));
    const Tag = `h${level}` as 'h1';
    return <Tag className="font-bold text-gray-900">{prop(node, 'text', '')}</Tag>;
  },
  text: ({ node }) => <p className="text-gray-700">{prop(node, 'text', '')}</p>,
  richtext: ({ node }) => (
    // Sanitized server-side on write AND re-checked by the API on read.
    <div className="prose max-w-none" dangerouslySetInnerHTML={{ __html: String(prop(node, 'html', '')) }} />
  ),
  image: ({ node }) => {
    const src = prop(node, 'src', '');
    if (!src) return null;
    const img = (
      <Image
        src={src}
        alt={prop(node, 'alt', '')}
        width={Number(prop(node, 'width', 1200))}
        height={Number(prop(node, 'height', 800))}
        loading={prop(node, 'loading', 'lazy')}
        className="h-auto w-full rounded-lg object-cover"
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
  button: ({ node }) => (
    <Link
      href={prop(node, 'href', '#')}
      className={`wb-btn inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium ${
        String(prop(node, 'variant', 'primary')) === 'secondary' ? 'border border-gray-300 bg-white text-gray-800' : 'bg-primary-600 text-white'
      }`}
    >
      {prop(node, 'label', 'Button')}
    </Link>
  ),
  icon: ({ node }) => <span style={{ fontSize: Number(prop(node, 'size', 24)), color: prop(node, 'color', 'inherit') }}>{prop(node, 'name', '★')}</span>,
  link: ({ node }) => <Link className="text-primary-600 underline" href={prop(node, 'href', '#')}>{prop(node, 'label', 'Link')}</Link>,
  social_links: ({ node }) => (
    <div className="flex gap-3">
      {(prop(node, 'links', []) as Array<{ label?: string; href?: string; icon?: string }>).map((entry, index) => (
        <Link key={index} href={entry.href ?? '#'} className="text-gray-600 hover:text-gray-900">{entry.icon ?? entry.label ?? '🔗'}</Link>
      ))}
    </div>
  ),
  embed: ({ node }) => {
    const url = prop(node, 'url', '');
    return url ? <iframe src={url} className="aspect-video w-full rounded-lg" loading="lazy" sandbox="allow-scripts allow-same-origin allow-presentation" title="Embedded content" /> : null;
  },

  // ---- Commerce ----
  product: ({ data }) => {
    const product = data as ProductCard | null;
    return product ? <div className="max-w-xs"><ProductTile product={product} /></div> : null;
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
  flash_sale: ({ node, data }) => (
    <div className="rounded-xl bg-red-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-bold text-red-700">{prop(node, 'title', 'Flash sale')}</h3>
        {prop(node, 'endsAt', '') && <span className="text-sm text-red-600">Ends {new Date(String(prop(node, 'endsAt', ''))).toLocaleString()}</span>}
      </div>
      <ProductCollection node={node} data={data} layout="grid" />
    </div>
  ),
  product_categories: ({ node, data }) => {
    const categories = Array.isArray(data) ? data as Array<{ id: number; name: string; slug: string }> : [];
    return (
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Number(prop(node, 'columns', 4))}, minmax(0,1fr))` }}>
        {categories.map((category) => (
          <Link key={category.id} href={`/products?category=${category.slug}`} className="rounded-lg border border-gray-200 p-4 text-center text-sm font-medium hover:border-primary-400">
            {category.name}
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
    return image ? <Image src={image} alt={product?.name ?? ''} width={800} height={800} className="w-full rounded-lg object-cover" /> : null;
  },
  product_gallery: ({ data }) => {
    const product = data as ProductCard | null;
    const images = Array.isArray(product?.images) ? product?.images as string[] : [];
    return (
      <div className="grid grid-cols-4 gap-2">
        {images.slice(0, 8).map((src, index) => (
          <Image key={index} src={typeof src === 'string' ? src : ''} alt={`${product?.name ?? ''} ${index + 1}`} width={200} height={200} className="rounded object-cover" />
        ))}
      </div>
    );
  },
  product_description: ({ data }) => <p className="text-gray-700">{(data as { description?: string } | null)?.description ?? ''}</p>,
  product_specifications: ({ node }) => (
    <dl className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Number(prop(node, 'columns', 2))}, minmax(0,1fr))` }} />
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
    const reviews = Array.isArray(data) ? data as Array<{ id: number; rating: number; title?: string; body?: string; is_verified_purchase?: boolean }> : [];
    if (reviews.length === 0) return <p className="text-sm text-gray-500">No reviews yet.</p>;
    return (
      <ul className="space-y-3">
        {reviews.map((review) => (
          <li key={review.id} className="rounded-lg border border-gray-200 p-3">
            <Stars rating={review.rating} showCount={false} />
            {review.title && <p className="font-medium text-gray-900">{review.title}</p>}
            {review.body && <p className="text-sm text-gray-600">{review.body}</p>}
            {review.is_verified_purchase && <span className="text-xs text-green-700">Verified purchase</span>}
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
  store_logo: ({ node, data }) => {
    const store = data as { logo_url?: string; business_name?: string } | null;
    if (!store?.logo_url) return <span className="font-semibold">{store?.business_name ?? ''}</span>;
    return (
      <Link href={prop(node, 'href', '/')}>
        <Image src={store.logo_url} alt={store.business_name ?? 'Store'} width={160} height={Number(prop(node, 'height', 40))} className="h-10 w-auto object-contain" />
      </Link>
    );
  },
  store_name: ({ node, data }) => {
    const store = data as { business_name?: string } | null;
    const level = Math.min(6, Math.max(1, Number(prop(node, 'level', 2))));
    const Tag = `h${level}` as 'h1';
    return <Tag className="font-bold text-gray-900">{store?.business_name ?? ''}</Tag>;
  },
  store_description: ({ data }) => <p className="text-gray-700">{(data as { business_description?: string } | null)?.business_description ?? ''}</p>,
  store_rating: ({ data }) => <Stars rating={Number((data as { rating?: number } | null)?.rating ?? 0)} />,
  store_contact: ({ data }) => {
    const store = data as { business_name?: string } | null;
    return <p className="text-sm text-gray-600">Contact {store?.business_name ?? 'the store'} through your WINDELS messages.</p>;
  },
  store_policies: ({ node }) => (
    <div className="space-y-2 text-sm text-gray-600">
      {(prop(node, 'sections', []) as Array<{ title?: string; body?: string }>).map((section, index) => (
        <div key={index}><p className="font-medium text-gray-900">{section.title}</p><p>{section.body}</p></div>
      ))}
    </div>
  ),
  seller_card: ({ data }) => {
    const store = data as { business_name?: string; logo_url?: string; is_verified?: boolean } | null;
    if (!store) return null;
    return (
      <div className="flex items-center gap-3 rounded-xl border border-gray-200 p-3">
        {store.logo_url && <Image src={store.logo_url} alt={store.business_name ?? ''} width={48} height={48} className="rounded-full object-cover" />}
        <div>
          <p className="font-medium text-gray-900">{store.business_name}</p>
          {store.is_verified && <span className="text-xs text-green-700">✓ Verified seller</span>}
        </div>
      </div>
    );
  },

  // ---- Content ----
  gallery: ({ node }) => (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Number(prop(node, 'columns', 3))}, minmax(0,1fr))` }}>
      {(prop(node, 'images', []) as Array<{ src?: string; alt?: string }>).map((image, index) => (
        image.src ? <Image key={index} src={image.src} alt={image.alt ?? ''} width={400} height={400} className="rounded-lg object-cover" /> : null
      ))}
    </div>
  ),
  slider: ({ node }) => (
    <div className="flex snap-x gap-4 overflow-x-auto">
      {(prop(node, 'slides', []) as Array<{ image?: string; heading?: string }>).map((slide, index) => (
        <div key={index} className="w-full shrink-0 snap-start rounded-xl bg-gray-100 p-8 text-center">
          {slide.heading && <p className="text-xl font-semibold">{slide.heading}</p>}
        </div>
      ))}
    </div>
  ),
  carousel: ({ children }) => <div className="flex snap-x gap-4 overflow-x-auto">{children}</div>,
  testimonials: ({ node }) => (
    <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Number(prop(node, 'columns', 3))}, minmax(0,1fr))` }}>
      {(prop(node, 'items', []) as Array<{ quote?: string; author?: string }>).map((item, index) => (
        <blockquote key={index} className="rounded-xl border border-gray-200 p-4">
          <p className="text-gray-700">“{item.quote}”</p>
          <footer className="mt-2 text-sm text-gray-500">— {item.author}</footer>
        </blockquote>
      ))}
    </div>
  ),
  faq: ({ node }) => (
    <div className="divide-y divide-gray-200 rounded-xl border border-gray-200">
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
        <details key={index} open={index === 0} className="rounded-lg border border-gray-200 p-3">
          <summary className="cursor-pointer font-medium">{item.title}</summary>
          <p className="mt-2 text-sm text-gray-600">{item.body}</p>
        </details>
      ))}
    </div>
  ),
  pricing_table: ({ node }) => (
    <div className="grid gap-4 md:grid-cols-3">
      {(prop(node, 'plans', []) as Array<{ name?: string; price?: string; features?: string[] }>).map((plan, index) => (
        <div key={index} className="rounded-xl border border-gray-200 p-4">
          <p className="font-semibold">{plan.name}</p>
          <p className="my-2 text-2xl font-bold">{plan.price}</p>
          <ul className="space-y-1 text-sm text-gray-600">{(plan.features ?? []).map((feature, i) => <li key={i}>• {feature}</li>)}</ul>
        </div>
      ))}
    </div>
  ),
  cta: ({ node }) => (
    <div className={`rounded-xl bg-gray-900 p-8 text-${prop(node, 'align', 'center')}`}>
      <h3 className="text-2xl font-bold text-white">{prop(node, 'heading', '')}</h3>
      <p className="mt-2 text-gray-300">{prop(node, 'body', '')}</p>
      {prop(node, 'buttonLabel', '') && (
        <Link href={prop(node, 'buttonHref', '#')} className="wb-btn mt-4 inline-flex rounded-lg bg-white px-5 py-2 font-medium text-gray-900">{prop(node, 'buttonLabel', '')}</Link>
      )}
    </div>
  ),
  hero: ({ node }) => {
    const image = prop(node, 'image', '');
    return (
      <div className="relative overflow-hidden rounded-2xl bg-gray-100 p-10" style={image ? { backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
        {image && prop(node, 'overlay', true) && <div className="absolute inset-0 bg-black/40" />}
        <div className={`relative text-${prop(node, 'align', 'left')}`}>
          <h2 className={`text-3xl font-bold ${image ? 'text-white' : 'text-gray-900'}`}>{prop(node, 'heading', '')}</h2>
          <p className={`mt-2 ${image ? 'text-gray-100' : 'text-gray-600'}`}>{prop(node, 'subheading', '')}</p>
          {prop(node, 'buttonLabel', '') && (
            <Link href={prop(node, 'buttonHref', '#')} className="wb-btn mt-4 inline-flex rounded-lg bg-primary-600 px-5 py-2 font-medium text-white">{prop(node, 'buttonLabel', '')}</Link>
          )}
        </div>
      </div>
    );
  },
  newsletter: ({ node }) => (
    <form action={`/api/v1/forms/${prop(node, 'formId', '')}/submit`} method="post" className="rounded-xl bg-gray-50 p-6">
      <h3 className="text-lg font-semibold">{prop(node, 'heading', 'Stay in the loop')}</h3>
      <p className="text-sm text-gray-600">{prop(node, 'body', '')}</p>
      <div className="mt-3 flex gap-2">
        <input type="email" name="email" required placeholder="you@example.com" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <button className="wb-btn rounded-lg bg-primary-600 px-4 py-2 text-sm text-white" type="submit">{prop(node, 'buttonLabel', 'Subscribe')}</button>
      </div>
    </form>
  ),
  map: ({ node }) => (
    <div className="rounded-xl bg-gray-100 p-6 text-center text-sm text-gray-600" style={{ height: Number(prop(node, 'height', 240)) }}>
      📍 {prop(node, 'address', '')}
    </div>
  ),
  blog_posts: ({ node }) => <div className="text-sm text-gray-500">Latest posts ({Number(prop(node, 'limit', 3))})</div>,
  social_share: ({ node }) => (
    <div className="flex gap-2 text-sm text-gray-600">{(prop(node, 'networks', ['x', 'facebook', 'whatsapp']) as string[]).map((network) => <span key={network}>{network}</span>)}</div>
  ),
  banner: ({ node }) => {
    const image = prop(node, 'image', '');
    const inner = (
      <div className="overflow-hidden rounded-xl bg-gray-100">
        {image && <Image src={image} alt={prop(node, 'heading', 'Banner')} width={1200} height={300} className="h-auto w-full object-cover" />}
        {prop(node, 'heading', '') && <div className="p-4"><p className="font-semibold">{prop(node, 'heading', '')}</p><p className="text-sm text-gray-600">{prop(node, 'body', '')}</p></div>}
      </div>
    );
    const href = prop(node, 'href', '');
    return href ? <Link href={href}>{inner}</Link> : inner;
  },

  // ---- Forms ----
  form: ({ node, data }) => {
    // Fields come from the WINDELS forms service (resolved server-side), so
    // the designed form and the rendered form can never drift apart.
    const form = data as { id: number; name: string; fields?: FormFieldDefinition[] } | null;
    const fields = Array.isArray(form?.fields) ? form!.fields : [];
    return (
      <form action={`/api/v1/forms/${form?.id ?? prop(node, 'formId', '')}/submit`} method="post" className="space-y-3 rounded-xl border border-gray-200 p-4">
        {fields.length === 0 && <p className="text-sm text-gray-500">This form has no fields yet.</p>}
        {fields.map((field) => (
          <label key={field.name} className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">
              {field.label}{field.required ? ' *' : ''}
            </span>
            {field.type === 'textarea' ? (
              <textarea name={field.name} required={field.required} placeholder={field.placeholder}
                className="h-24 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            ) : field.type === 'select' ? (
              <select name={field.name} required={field.required} defaultValue=""
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">Choose…</option>
                {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : field.type === 'radio' ? (
              <span className="flex flex-wrap gap-3">
                {(field.options ?? []).map((option) => (
                  <span key={option} className="inline-flex items-center gap-1">
                    <input type="radio" name={field.name} value={option} required={field.required} /> {option}
                  </span>
                ))}
              </span>
            ) : field.type === 'checkbox' || field.type === 'acceptance' ? (
              <input type="checkbox" name={field.name} required={field.required} />
            ) : field.type === 'hidden' ? (
              <input type="hidden" name={field.name} value={field.placeholder ?? ''} />
            ) : (
              <input
                type={field.type === 'phone' ? 'tel' : field.type}
                name={field.name}
                required={field.required}
                placeholder={field.placeholder}
                minLength={field.validation?.minLength}
                maxLength={field.validation?.maxLength}
                pattern={field.validation?.pattern}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            )}
            {field.helpText && <span className="mt-1 block text-xs text-gray-500">{field.helpText}</span>}
          </label>
        ))}
        <button type="submit" className="wb-btn rounded-lg bg-primary-600 px-4 py-2 text-sm text-white">{prop(node, 'submitLabel', 'Submit')}</button>
      </form>
    );
  },

  // ---- Navigation ----
  navigation: ({ node, children }) => (
    <nav className={String(prop(node, 'orientation', 'horizontal')) === 'vertical' ? 'flex flex-col gap-2' : 'flex flex-wrap items-center gap-4'}>{children}</nav>
  ),
  mega_menu: ({ node, data, children }) => {
    const menu = data as { tree?: { root?: { children?: MenuNode[] } } } | null;
    const columns = menu?.tree?.root?.children ?? [];
    return (
      <div className="grid gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm" style={{ gridTemplateColumns: `repeat(${Number(prop(node, 'columns', 4))}, minmax(0,1fr))` }}>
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
