'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import api from '@/lib/api';
import type { SliderSummary } from '@/components/sliders/types';
import { Check, ColorField, Field, ImageField, Picker, Select, SMALL } from './fields';
import { BUILTIN_LABELS, PRODUCT_SOURCE_LABELS, sectionLabel, type Device, type Section, type SectionItem, type SectionSettings, type SectionStyle, type Footer } from './types';

const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
const MAX_COLUMNS: Record<Device, number> = { desktop: 6, tablet: 4, mobile: 2 };

/** `datetime-local` works in local time; the layout stores UTC. */
export const toLocal = (iso: string) => {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
export const fromLocal = (value: string) => (value ? new Date(value).toISOString() : '');

function ItemsEditor({ type, items, onChange }: { type: string; items: SectionItem[]; onChange: (items: SectionItem[]) => void }) {
  const edit = (index: number, patch: Partial<SectionItem>) => onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const move = (index: number, by: number) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item!);
    onChange(next);
  };
  const benefit = type === 'benefits';
  const noun = type === 'slides' ? 'slide' : benefit ? 'benefit' : 'banner';
  return <div className="space-y-3">
    {items.map((item, i) => <fieldset key={i} className="space-y-2 rounded-lg border border-slate-200 p-3">
      <legend className="px-1 text-xs font-bold capitalize">{noun} {i + 1}</legend>
      {benefit && <Field label="Icon (emoji)" value={item.icon} maxLength={8} onChange={(icon) => edit(i, { icon })} />}
      <Field label="Heading" value={item.title} maxLength={120} onChange={(title) => edit(i, { title })} />
      <Field label="Description" value={item.text} maxLength={500} onChange={(text) => edit(i, { text })} />
      {!benefit && <>
        <ImageField label="Image" value={item.imageUrl} onChange={(imageUrl) => edit(i, { imageUrl })} />
        <ImageField label="Phone image (optional)" value={item.mobileImageUrl} onChange={(mobileImageUrl) => edit(i, { mobileImageUrl })} />
        <Field label="Image description" value={item.alt} maxLength={200} onChange={(alt) => edit(i, { alt })} />
        <Field label="Button label" value={item.buttonLabel} maxLength={40} onChange={(buttonLabel) => edit(i, { buttonLabel })} />
        <Field label="Link (/path or https://)" value={item.url} onChange={(url) => edit(i, { url })} />
      </>}
      <div className="flex gap-2">
        <button type="button" className={SMALL} disabled={i === 0} onClick={() => move(i, -1)}>Up</button>
        <button type="button" className={SMALL} disabled={i === items.length - 1} onClick={() => move(i, 1)}>Down</button>
        <button type="button" className={SMALL} onClick={() => onChange(items.filter((_, x) => x !== i))}>Remove</button>
      </div>
    </fieldset>)}
    <button type="button" className={SMALL} disabled={items.length >= 12} onClick={() => onChange([...items, {}])}>Add {noun}</button>
  </div>;
}

function LinksEditor({ links, onChange, max = 30, add = 'Add link' }: { links: Array<{ label: string; url: string }>; onChange: (links: Array<{ label: string; url: string }>) => void; max?: number; add?: string }) {
  return <div className="space-y-2">
    {links.map((link, i) => <div key={i} className="flex items-end gap-2">
      <Field label="Label" value={link.label} maxLength={60} onChange={(label) => onChange(links.map((l, x) => (x === i ? { ...l, label } : l)))} />
      <Field label="Link" value={link.url} onChange={(url) => onChange(links.map((l, x) => (x === i ? { ...l, url } : l)))} />
      <button type="button" className={SMALL} aria-label={`Remove link ${i + 1}`} onClick={() => onChange(links.filter((_, x) => x !== i))}>✕</button>
    </div>)}
    <button type="button" className={SMALL} disabled={links.length >= max} onClick={() => onChange([...links, { label: 'New link', url: '/' }])}>{add}</button>
  </div>;
}

export function FooterEditor({ footer, onChange }: { footer: Footer; onChange: (patch: Partial<Footer>) => void }) {
  return <div className="space-y-3">
    <h2 className="text-sm font-black">Footer</h2>
    <p className="text-xs text-slate-500">Shown in the footer of every public page. The standard navigation and legal links always stay.</p>
    <Field label="Brand line" multiline value={footer.tagline} maxLength={300} onChange={(tagline) => onChange({ tagline })} />
    <Field label="Contact email" value={footer.contactEmail} maxLength={200} onChange={(contactEmail) => onChange({ contactEmail })} />
    <Field label="Contact phone" value={footer.contactPhone} maxLength={40} onChange={(contactPhone) => onChange({ contactPhone })} />
    <Field label="Contact address" value={footer.contactAddress} maxLength={200} onChange={(contactAddress) => onChange({ contactAddress })} />
    <p className="text-xs font-bold">Social links</p>
    <LinksEditor links={footer.socialLinks} max={10} add="Add social link" onChange={(socialLinks) => onChange({ socialLinks })} />
    <p className="text-xs font-bold">Extra and legal links</p>
    <LinksEditor links={footer.links} max={12} add="Add footer link" onChange={(links) => onChange({ links })} />
  </div>;
}

function SliderSelect({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const [sliders, setSliders] = useState<SliderSummary[]>([]);
  useEffect(() => {
    api.get('/admin/homepage-builder', { params: { list: 'sliders' } }).then((res) => setSliders(res.data.data)).catch(() => undefined);
  }, []);
  return <>
    <Select label="Which slider" value={value} onChange={onChange}
      options={[['', 'Choose a slider…'], ...sliders.map((s): [string, string] => [s.key, `${s.name}${s.published ? '' : ' (not published)'}`])]} />
    <p className="text-xs text-slate-500">Create and edit sliders in the <Link href="/dashboard/admin/page-builder?view=sliders" className="underline">Slider &amp; Carousel Manager</Link>.</p>
  </>;
}

export default function SectionInspector({ section, onChange }: { section: Section; onChange: (section: Section) => void }) {
  const set = (patch: Partial<SectionSettings>) => onChange({ ...section, settings: { ...section.settings, ...patch } });
  const style = (patch: Partial<SectionStyle>) => onChange({ ...section, style: { ...section.style, ...patch } });
  const { type, settings } = section;
  const builtin = type in BUILTIN_LABELS;
  const isData = ['productList', 'vendorList', 'categoryList', 'liveStreams', 'eventList'].includes(type);
  const hasGrid = isData || type === 'banners' || type === 'benefits';

  return <div className="space-y-5">
    <h2 className="text-sm font-black">{sectionLabel(section)}</h2>
    <Field label="Name in this editor" value={section.name} maxLength={80} onChange={(name) => onChange({ ...section, name })} />

    {builtin ? <p className="rounded-lg bg-slate-100 p-3 text-xs text-slate-700">
      This is an existing marketplace widget. It shows live marketplace records, and you can move, hide, restyle or schedule it here.
      {['hero', 'promoCarousel', 'promoShoppingCarousel'].includes(type) && <> Its promotional cards are edited in <Link href="/dashboard/admin/campaigns" className="underline">Campaigns</Link>.</>}
      {type === 'announcements' && <> Its messages are edited in <Link href="/dashboard/admin/announcements" className="underline">Announcements</Link>.</>}
    </p> : <div className="space-y-3">
      {type !== 'announcementBar' && <Field label="Small heading" value={settings.eyebrow} maxLength={80} onChange={(eyebrow) => set({ eyebrow })} />}
      <Field label={type === 'announcementBar' ? 'Message' : 'Heading'} value={settings.title} maxLength={160} onChange={(title) => set({ title })} />
      {type !== 'announcementBar' && <Field label="Subheading" value={settings.subtitle} maxLength={300} onChange={(subtitle) => set({ subtitle })} />}
      {['text', 'imageText', 'footerLinks'].includes(type) && <Field label="Description" multiline value={settings.body} maxLength={3000} onChange={(body) => set({ body })} />}
      {type === 'slider' && <SliderSelect value={settings.sliderKey ?? ''} onChange={(sliderKey) => set({ sliderKey })} />}
      {type === 'imageText' && <>
        <ImageField label="Image" value={settings.imageUrl} onChange={(imageUrl) => set({ imageUrl })} />
        <Field label="Image description" value={settings.alt} maxLength={200} onChange={(alt) => set({ alt })} />
        <Select label="Image position" value={settings.imagePosition ?? 'left'} options={[['left', 'Left'], ['right', 'Right']]} onChange={(v) => set({ imagePosition: v as 'left' | 'right' })} />
      </>}
      {(isData || ['text', 'imageText', 'announcementBar'].includes(type)) && <>
        <Field label="Button label" value={settings.buttonLabel} maxLength={40} onChange={(buttonLabel) => set({ buttonLabel })} />
        <Field label="Button link (/path or https://)" value={settings.buttonUrl} onChange={(buttonUrl) => set({ buttonUrl })} />
      </>}
      {type === 'productList' && <>
        <Select label="Which products" value={settings.source ?? 'newest'} options={Object.entries(PRODUCT_SOURCE_LABELS)} onChange={(source) => set({ source })} />
        {settings.source === 'manual' && <Picker kind="products" ids={settings.ids ?? []} onChange={(ids) => set({ ids })} />}
      </>}
      {(type === 'vendorList' || type === 'categoryList') && <>
        <Select label="Which ones" value={settings.source === 'manual' ? 'manual' : 'newest'} options={[['newest', type === 'vendorList' ? 'Verified vendors with most listings' : 'All main categories'], ['manual', 'Chosen by hand']]} onChange={(source) => set({ source })} />
        {settings.source === 'manual' && <Picker kind={type === 'vendorList' ? 'vendors' : 'categories'} ids={settings.ids ?? []} onChange={(ids) => set({ ids })} />}
      </>}
      {isData && <Field label="How many to show (1–24)" type="number" value={settings.limit ?? 8} onChange={(v) => set({ limit: Math.min(24, Math.max(1, Number(v) || 1)) })} />}
      {(isData || type === 'banners') && <Select label="Arrangement" value={settings.layout ?? 'grid'} options={[['grid', 'Grid'], ['carousel', 'Carousel']]} onChange={(v) => set({ layout: v as 'grid' | 'carousel' })} />}
      {type === 'slides' && <Field label="Seconds per slide (0 = no rotation)" type="number" value={settings.autoplaySeconds ?? 6} onChange={(v) => set({ autoplaySeconds: Math.min(30, Math.max(0, Number(v) || 0)) })} />}
      {['slides', 'banners', 'benefits'].includes(type) && <ItemsEditor type={type} items={settings.items ?? []} onChange={(items) => set({ items })} />}
      {(type === 'footerLinks' || type === 'text') && <LinksEditor links={settings.links ?? []} onChange={(links) => set({ links })} />}
    </div>}

    <fieldset className="space-y-3 border-t pt-3">
      <legend className="text-xs font-black">Design</legend>
      <Select label="Style" value={section.style.theme} options={[['default', 'Widget default'], ['white', 'White'], ['silver', 'Silver'], ['gold', 'Gold'], ['dark', 'Dark']]} onChange={(theme) => style({ theme: theme as SectionStyle['theme'] })} />
      <ColorField label="Custom background" value={section.style.background} onChange={(background) => style({ background })} />
      <ImageField label="Background image" value={section.style.backgroundImage} onChange={(backgroundImage) => style({ backgroundImage })} />
      <Select label="Spacing" value={section.style.padding} options={[['none', 'None'], ['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']]} onChange={(padding) => style({ padding: padding as SectionStyle['padding'] })} />
      <Select label="Alignment" value={section.style.align} options={[['left', 'Left'], ['center', 'Centre']]} onChange={(align) => style({ align: align as 'left' | 'center' })} />
      <Check label="Gold border" checked={section.style.border} onChange={(border) => style({ border })} />
      <Check label="Gentle entrance animation" checked={section.style.animate} onChange={(animate) => style({ animate })} />
    </fieldset>

    <fieldset className="space-y-2 border-t pt-3">
      <legend className="text-xs font-black">Devices</legend>
      {DEVICES.map((device) => <div key={device} className="flex items-center justify-between gap-2">
        <Check label={`Show on ${device}`} checked={!section.hideOn[device]} onChange={(on) => onChange({ ...section, hideOn: { ...section.hideOn, [device]: !on } })} />
        {hasGrid && <label className="flex items-center gap-1 text-xs">Columns
          <select aria-label={`${device} columns`} className="rounded border border-slate-300 px-1 py-0.5" value={section.columns[device]} onChange={(e) => onChange({ ...section, columns: { ...section.columns, [device]: Number(e.target.value) } })}>
            {Array.from({ length: MAX_COLUMNS[device] }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
          </select>
        </label>}
      </div>)}
    </fieldset>

    <fieldset className="space-y-2 border-t pt-3">
      <legend className="text-xs font-black">Show only between (your local time)</legend>
      <Field label="From" type="datetime-local" value={toLocal(section.startsAt)} onChange={(v) => onChange({ ...section, startsAt: fromLocal(v) })} />
      <Field label="Until" type="datetime-local" value={toLocal(section.endsAt)} onChange={(v) => onChange({ ...section, endsAt: fromLocal(v) })} />
    </fieldset>
  </div>;
}
