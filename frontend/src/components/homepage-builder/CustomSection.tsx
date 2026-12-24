'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatPrice } from '@/lib/constants';
import SliderView from '@/components/sliders/SliderView';
import type { Section, SectionItem } from './types';

const BUTTON = 'wmpc-button inline-flex rounded-lg bg-[#b8860b] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#8c6908]';
const CARD = 'group block overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md';
/** Column counts come from the editor, one per device size. */
export const GRID = 'grid gap-3 [grid-template-columns:repeat(var(--cm),minmax(0,1fr))] md:[grid-template-columns:repeat(var(--ct),minmax(0,1fr))] xl:[grid-template-columns:repeat(var(--cd),minmax(0,1fr))]';
const RAIL = 'flex snap-x gap-3 overflow-x-auto pb-2 [&>*]:shrink-0 [&>*]:snap-start [&>*]:basis-[70%] md:[&>*]:basis-[32%] xl:[&>*]:basis-[23%]';

const columnsVars = (s: Section) => ({ '--cm': s.columns.mobile, '--ct': s.columns.tablet, '--cd': s.columns.desktop }) as React.CSSProperties;

function Picture({ src, mobile, alt, className }: { src: string; mobile?: string; alt: string; className: string }) {
  // Editor images can be any https address, so they bypass the image optimiser.
  return <picture>
    {mobile && <source media="(max-width: 767px)" srcSet={mobile} />}
    <img src={src} alt={alt} loading="lazy" className={className} />
  </picture>;
}

function Heading({ section, main }: { section: Section; main?: boolean }) {
  const Title = main ? 'h1' : 'h2';
  const { eyebrow, title, subtitle } = section.settings;
  if (!eyebrow && !title && !subtitle) return null;
  return <div className="mb-4">
    {eyebrow && <p className="text-xs font-black uppercase tracking-widest text-[#8c6908]">{eyebrow}</p>}
    {title && <Title className="text-xl font-black tracking-tight md:text-2xl">{title}</Title>}
    {subtitle && <p className="mt-1 text-sm opacity-75">{subtitle}</p>}
  </div>;
}

const CallToAction = ({ section }: { section: Section }) => section.settings.buttonLabel && section.settings.buttonUrl
  ? <div className="mt-4"><Link href={section.settings.buttonUrl} className={BUTTON}>{section.settings.buttonLabel}</Link></div>
  : null;

function Slides({ section }: { section: Section }) {
  const slides = (section.settings.items ?? []).filter((s) => s.imageUrl || s.title);
  const seconds = section.settings.autoplaySeconds ?? 6;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || !seconds || slides.length < 2) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % slides.length), seconds * 1000);
    return () => clearTimeout(timer);
  }, [index, paused, seconds, slides.length]);
  if (!slides.length) return null;
  const slide = slides[index % slides.length]!;
  return <div className="relative min-h-[260px] overflow-hidden rounded-xl bg-slate-900 text-white md:min-h-[360px]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} aria-roledescription="carousel">
    {slide.imageUrl && <Picture key={slide.imageUrl} src={slide.imageUrl} mobile={slide.mobileImageUrl} alt={slide.alt ?? ''} className="absolute inset-0 h-full w-full object-cover" />}
    <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/40 to-transparent" />
    <div className={`relative flex min-h-[260px] max-w-xl flex-col justify-center gap-3 p-6 md:min-h-[360px] md:p-10 ${section.style.align === 'center' ? 'mx-auto items-center text-center' : ''}`}>
      {slide.title && <h2 className="text-2xl font-black leading-tight md:text-4xl">{slide.title}</h2>}
      {slide.text && <p className="text-sm md:text-base">{slide.text}</p>}
      {slide.url && slide.buttonLabel && <div><Link href={slide.url} className={BUTTON}>{slide.buttonLabel}</Link></div>}
    </div>
    {slides.length > 1 && <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
      {slides.map((s, i) => <button key={i} type="button" aria-label={`Show slide ${i + 1}`} aria-current={i === index % slides.length} onClick={() => setIndex(i)} className={`h-2.5 w-2.5 rounded-full ${i === index % slides.length ? 'bg-white' : 'bg-white/45'}`} />)}
    </div>}
  </div>;
}

function Countdown({ endsAt }: { endsAt: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (now === null) return null;
  const left = Math.max(0, Math.floor((Date.parse(endsAt) - now) / 1000));
  if (!left) return <p className="text-xs font-bold text-rose-700">Sale ended</p>;
  const pad = (n: number) => String(n).padStart(2, '0');
  const days = Math.floor(left / 86400);
  return <p className="text-xs font-bold text-rose-700">Ends in {days ? `${days}d ` : ''}{pad(Math.floor(left / 3600) % 24)}:{pad(Math.floor(left / 60) % 60)}:{pad(left % 60)}</p>;
}

function ProductCard({ product }: { product: any }) {
  const [active, setActive] = useState(0);
  const image = product.images[active] ?? product.images[0];
  return <div className={CARD}>
    <Link href={product.url} className="block">
      {image ? <Picture src={image} alt={product.name} className="aspect-square w-full object-cover" /> : <div className="flex aspect-square items-center justify-center bg-slate-100 text-xs text-slate-500">No image</div>}
    </Link>
    {product.images.length > 1 && <div className="flex justify-center gap-1 pt-2">
      {product.images.map((_: string, i: number) => <button key={i} type="button" aria-label={`${product.name}: image ${i + 1}`} onClick={() => setActive(i)} onMouseEnter={() => setActive(i)} className={`h-1.5 w-5 rounded-full ${i === active ? 'bg-[#b8860b]' : 'bg-slate-300'}`} />)}
    </div>}
    <Link href={product.url} className="block space-y-1 p-3">
      <p className="line-clamp-2 text-sm font-semibold">{product.name}</p>
      {product.vendor && <p className="truncate text-xs text-slate-600">{product.vendor}</p>}
      <p className="text-sm font-black">{formatPrice(product.price, product.currency)}{product.wasPrice && <span className="ml-2 text-xs font-medium text-slate-500 line-through">{formatPrice(product.wasPrice, product.currency)}</span>}</p>
      {product.rating !== null && <p className="text-xs text-slate-600">★ {product.rating.toFixed(1)} ({product.ratingCount})</p>}
      {!product.inStock && <p className="text-xs font-bold text-slate-600">Out of stock</p>}
      {product.endsAt && <Countdown endsAt={product.endsAt} />}
    </Link>
  </div>;
}

function Banner({ item }: { item: SectionItem }) {
  const content = <>
    {item.imageUrl && <Picture src={item.imageUrl} mobile={item.mobileImageUrl} alt={item.alt || item.title || ''} className="aspect-[16/9] w-full object-cover" />}
    {(item.title || item.text || item.buttonLabel) && <div className="space-y-1 p-4">
      {item.title && <p className="font-black">{item.title}</p>}
      {item.text && <p className="text-sm text-slate-600">{item.text}</p>}
      {item.buttonLabel && <p className="text-sm font-bold text-[#8c6908]">{item.buttonLabel} →</p>}
    </div>}
  </>;
  return item.url ? <Link href={item.url} className={CARD}>{content}</Link> : <div className={CARD}>{content}</div>;
}

function Tile({ href, image, title, detail, badge }: { href: string; image?: string | null; title: string; detail?: string; badge?: string }) {
  return <Link href={href} className={`${CARD} p-3 text-center`}>
    {image && <Picture src={image} alt="" className="mx-auto mb-2 aspect-video w-full rounded-lg object-cover" />}
    {badge && <span className="mb-1 inline-block rounded-full bg-rose-700 px-2 py-0.5 text-[10px] font-bold text-white">{badge}</span>}
    <p className="line-clamp-2 text-sm font-bold">{title}</p>
    {detail && <p className="mt-0.5 text-xs text-slate-600">{detail}</p>}
  </Link>;
}

const dateTime = (value: string) => new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';

function tiles(section: Section, rows: any[]) {
  if (section.type === 'productList') return rows.map((p) => <ProductCard key={p.id} product={p} />);
  if (section.type === 'vendorList') return rows.map((v) => <Tile key={v.id} href={v.url} image={v.logoUrl} title={v.name} detail={`${v.productCount} listing${v.productCount === 1 ? '' : 's'}`} />);
  if (section.type === 'categoryList') return rows.map((c) => <Tile key={c.id} href={c.url} title={`${c.icon && c.icon.length <= 4 ? `${c.icon} ` : ''}${c.name}`} />);
  if (section.type === 'liveStreams') return rows.map((s) => <Tile key={s.id} href={s.url} image={s.imageUrl} title={s.title} badge={s.status === 'LIVE' ? 'LIVE' : undefined} detail={s.status === 'LIVE' ? s.vendor ?? undefined : `${s.vendor ? `${s.vendor} · ` : ''}${dateTime(s.scheduledAt)}`} />);
  return rows.map((e) => <Tile key={e.id} href={e.url} title={e.title} detail={`${dateTime(e.startsAt)}${e.place ? ` · ${e.place}` : ''}`} />);
}

export const DATA_SECTIONS = ['productList', 'vendorList', 'categoryList', 'liveStreams', 'eventList'];

export default function CustomSection({ section, rows = [], preview = false, main = false }: { section: Section; rows?: any[]; preview?: boolean; main?: boolean }) {
  const { settings } = section;
  const items = settings.items ?? [];

  if (DATA_SECTIONS.includes(section.type)) {
    // Nothing real to show: visitors see no section rather than filler.
    if (!rows.length && !preview) return null;
    return <>
      <Heading section={section} main={main} />
      {rows.length
        ? <div className={settings.layout === 'carousel' ? RAIL : GRID} style={columnsVars(section)}>{tiles(section, rows)}</div>
        : <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm opacity-75">No matching marketplace records yet. Visitors will not see this section until there are some.</p>}
      <CallToAction section={section} />
    </>;
  }

  switch (section.type) {
    case 'slider':
      // The saved slider arrives as this section's data; nothing shows until it is published.
      if (rows[0]) return <><Heading section={section} main={main} /><SliderView slider={rows[0]} /></>;
      return preview ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm opacity-75">Choose a published slider with live slides. Visitors will not see this section until then.</p> : null;
    case 'slides':
      return <><Heading section={section} main={main} /><Slides section={section} /></>;
    case 'announcementBar':
      return <p className="text-center text-sm font-semibold">
        {settings.title}{settings.buttonLabel && settings.buttonUrl && <Link href={settings.buttonUrl} className="ml-2 underline">{settings.buttonLabel}</Link>}
      </p>;
    case 'banners':
      return <>
        <Heading section={section} main={main} />
        <div className={settings.layout === 'carousel' ? RAIL : GRID} style={columnsVars(section)}>{items.map((item, i) => <Banner key={i} item={item} />)}</div>
      </>;
    case 'imageText':
      return <div className="grid items-center gap-5 md:grid-cols-2">
        {settings.imageUrl && <div className={settings.imagePosition === 'right' ? 'md:order-2' : ''}><Picture src={settings.imageUrl} alt={settings.alt ?? ''} className="w-full rounded-xl object-cover" /></div>}
        <div><Heading section={section} main={main} />{settings.body && <p className="whitespace-pre-line text-sm leading-6">{settings.body}</p>}<CallToAction section={section} /></div>
      </div>;
    case 'benefits':
      return <>
        <Heading section={section} main={main} />
        <div className={GRID} style={columnsVars(section)}>
          {items.map((item, i) => <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 text-slate-900">
            {item.icon && <p className="text-2xl" aria-hidden="true">{item.icon}</p>}
            <p className="mt-1 text-sm font-black">{item.title}</p>
            <p className="mt-1 text-xs text-slate-600">{item.text}</p>
          </div>)}
        </div>
      </>;
    case 'footerLinks':
      return <>
        <Heading section={section} main={main} />
        <nav aria-label={settings.title || 'More links'} className={`flex flex-wrap gap-x-5 gap-y-2 text-sm ${section.style.align === 'center' ? 'justify-center' : ''}`}>
          {(settings.links ?? []).map((link, i) => <Link key={i} href={link.url || '#'} className="underline-offset-4 hover:underline">{link.label}</Link>)}
        </nav>
        {settings.body && <p className="mt-3 whitespace-pre-line text-xs opacity-80">{settings.body}</p>}
      </>;
    default:
      return <>
        <Heading section={section} main={main} />
        {settings.body && <p className="whitespace-pre-line text-sm leading-6">{settings.body}</p>}
        {!!settings.links?.length && <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
          {settings.links.map((link, i) => <Link key={i} href={link.url || '#'} className="underline underline-offset-4">{link.label}</Link>)}
        </p>}
        <CallToAction section={section} />
      </>;
  }
}
