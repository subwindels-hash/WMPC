'use client';

import { Check, ColorField, Field, ImageField, Select, SMALL } from './fields';
import { isLandingPage, isTemplatePage, supportsSeo } from '@/lib/websitePages';
import type { PageSeo, PageSettings } from './types';

export function SeoFields({ page, seo, onChange }: { page: string; seo?: PageSeo; onChange: (seo: PageSeo) => void }) {
  if (!supportsSeo(page)) {
    return <p className="text-xs text-slate-500">{isTemplatePage(page)
      ? 'Each item on this page keeps its own search title and description.'
      : 'This page does not take a search title or description yet.'}</p>;
  }
  const value = { title: '', description: '', image: '', noindex: false, ...seo };
  const set = (patch: Partial<PageSeo>) => onChange({ ...value, ...patch });
  return <div className="space-y-3">
    <p className="text-sm font-bold">Search and sharing (SEO)</p>
    <Field label="Search title" value={value.title} maxLength={70} onChange={(title) => set({ title })} />
    <Field label="Search description" value={value.description} maxLength={200} multiline onChange={(description) => set({ description })} />
    <ImageField label="Sharing image" value={value.image} onChange={(image) => set({ image })} />
    <Check label="Ask search engines not to list this page" checked={value.noindex} onChange={(noindex) => set({ noindex })} />
    <p className="text-xs text-slate-500">Empty fields keep the built-in text. Published changes can take about a minute to appear.</p>
  </div>;
}

export default function PageSettingsPanel({ page, settings, canReplace, onChange, onCopy }: { page: string; settings?: PageSettings; canReplace: boolean; onChange: (patch: Partial<PageSettings>) => void; onCopy?: () => void }) {
  return <div className="space-y-3">
    <p className="text-sm font-bold">Page settings</p>
    {canReplace
      ? <Select label="Page content" value={settings?.mode ?? 'around'} options={[['around', 'Keep it and add sections'], ['replace', 'Replace it with my sections']]} onChange={(mode) => onChange({ mode: mode as PageSettings['mode'] })} />
      : <p className="text-xs text-slate-500">{page} has working features, so its content stays. You can add sections above and below it.</p>}
    {canReplace && onCopy && settings?.mode !== 'replace' && !isLandingPage(page) && <div className="space-y-1">
      <button type="button" className={SMALL} onClick={onCopy}>Edit the built-in text</button>
      <p className="text-xs text-slate-500">Copies the headings, text and links in the preview into sections you can change, and replaces the page content with them. The layout is simpler than the original, and nothing is public until you publish.</p>
    </div>}
    <ColorField label="Page background" value={settings?.background ?? ''} onChange={(background) => onChange({ background })} />
    <Check label="Hide the site header" checked={!!settings?.hideHeader} onChange={(hideHeader) => onChange({ hideHeader })} />
    <Check label="Hide the site footer" checked={!!settings?.hideFooter} onChange={(hideFooter) => onChange({ hideFooter })} />
    <p className="text-xs text-slate-500">The header, menu and footer themselves are shared by all pages. Edit them in the Homepage Builder.</p>
    <SeoFields page={page} seo={settings?.seo} onChange={(seo) => onChange({ seo })} />
  </div>;
}
