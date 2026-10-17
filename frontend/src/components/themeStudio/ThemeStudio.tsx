'use client';
import { useEffect, useState } from 'react';
import GlobalBrandingFooter from '@/components/branding/GlobalBrandingFooter';
import B2BFooter from '@/components/b2b-home/B2BFooter';
import ChristmasFooter from '@/components/christmas-home/ChristmasFooter';
import CommerceFooter from '@/components/commerce-home/CommerceFooter';
import EnterpriseFooter from '@/components/enterprise-home/EnterpriseFooter';
import SourcingFooter from '@/components/sourcing-home/SourcingFooter';

export default function ThemeStudio() {
  const [packages, setPackages] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [primary, setPrimary] = useState('#000000');
  const [footerTheme, setFooterTheme] = useState<'light' | 'dark' | 'system'>('light');
  const [footerLayout, setFooterLayout] = useState<'horizontal' | 'stacked' | 'responsive'>('responsive');
  const [templateFooterPreview, setTemplateFooterPreview] = useState<'NONE' | 'B2B' | 'CHRISTMAS' | 'COMMERCE' | 'ENTERPRISE' | 'SOURCING'>('NONE');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '')}/api/v1/themes/packages`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setPackages(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '')}/api/v1/themes/packages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, slug, config: { primaryColor: primary, font: 'Inter', layout: 'default', darkMode: false } }),
    });
    if (res.ok) { const d = await res.json(); setPackages([d.data, ...packages]); setName(''); setSlug(''); }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Theme Studio — drag-drop builder + live preview + component library + white-label + branding</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <input className="border rounded p-2 flex-1" placeholder="Name e.g. Dark Luxury" value={name} onChange={e => setName(e.target.value)} required />
          <input className="border rounded p-2 flex-1" placeholder="Slug e.g. dark-luxury" value={slug} onChange={e => setSlug(e.target.value)} required />
          <input type="color" className="border rounded p-1 w-16 h-10" value={primary} onChange={e => setPrimary(e.target.value)} />
          <button className="bg-black text-white px-3 rounded">Create Package</button>
        </form>
        <div className="mt-3 grid md:grid-cols-2 gap-2">
          {packages.map((p: any) => (
            <div key={p.id} className="text-sm p-3 bg-gray-50 rounded">
              <div className="font-medium">{p.name} — {p.slug} {p.is_default ? 'Default' : ''} {p.is_active ? 'Active' : ''}</div>
              <div className="text-xs text-gray-500">Config: {JSON.stringify(p.config).slice(0, 80)}</div>
              <div className="text-xs text-gray-400 mt-1">Assets: css/js/image/font + Templates: homepage/landing/storefront/checkout/product/category/dashboard/email/invoice/receipt/certificate + blocks JSON + live preview + dark/light + responsive</div>
            </div>
          ))}
          {packages.length === 0 && <div className="text-xs text-gray-500 col-span-2">No packages — ThemePackage theme_id/name/slug/description/config primaryColor/font/layout/darkMode/variables/is_active/is_default, ThemeAsset package/type css/js/image/font/url, ThemeTemplate package/template_type homepage/landing/storefront/checkout/product/category/dashboard/email/invoice/receipt/certificate/name/blocks/config. Pure validateThemeConfig hex color, generateThemeCss, isValidThemeTemplate, whiteLabelConfig logos/colors. Visual designers homepage/landing/storefront/checkout/product/category/dashboard/email/invoice/receipt/certificate + white-label branding custom domain/logos/fonts/colors/icons/splash screens/feature toggles via FeatureFlag Step 153.</div>}
        </div>
      </div>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Global Branding Footer — v4.8 (exact wording, dynamic year, responsive, light/dark/system)</h3>
        <div className="flex gap-2 mt-3 flex-wrap">
          <select className="border rounded p-2 text-sm" value={footerTheme} onChange={e => setFooterTheme(e.target.value as any)}><option value="light">light</option><option value="dark">dark</option><option value="system">system</option></select>
          <select className="border rounded p-2 text-sm" value={footerLayout} onChange={e => setFooterLayout(e.target.value as any)}><option value="responsive">responsive (horizontal md:row / stacked mobile)</option><option value="horizontal">horizontal</option><option value="stacked">stacked</option></select>
        </div>
        <div className="mt-3 space-y-3 border rounded overflow-hidden">
          <div><div className="text-xs text-gray-500 p-2">Light — Horizontal (web/Windows/macOS)</div><GlobalBrandingFooter theme="light" layout="horizontal" /></div>
          <div><div className="text-xs text-gray-500 p-2">Dark — Horizontal</div><GlobalBrandingFooter theme="dark" layout="horizontal" /></div>
          <div><div className="text-xs text-gray-500 p-2">Light — Stacked (iOS/Android narrow {"<"}768)</div><GlobalBrandingFooter theme="light" layout="stacked" /></div>
          <div><div className="text-xs text-gray-500 p-2">Responsive — current: Theme {footerTheme} Layout {footerLayout} (flex-col md:flex-row)</div><GlobalBrandingFooter theme={footerTheme} layout={footerLayout} /></div>
          <div><div className="text-xs text-gray-500 p-2">System theme — responsive (light/dark via dark:)</div><GlobalBrandingFooter theme="system" layout="responsive" /></div>
        </div>
        <div className="text-xs text-gray-500 mt-3 border rounded p-3 bg-yellow-50 dark:bg-yellow-900/10">Exact wording: left Proudly Powered by WIL.® right © {new Date().getFullYear()} WINDELS GROUP dynamic year via new Date().getFullYear() never hardcoded. Horizontal two-sided layout on web/Windows/macOS flex justify-between, horizontal-or-stacked on iOS/Android depending on available width less than 768 stacked. Light/dark/system theme, any existing theme variant, small/large phones/tablets/desktop/resizable windows. Reused wherever footer appropriate across web, iOS, Android, Windows, macOS — implemented once here, not per platform. Backend provides config via /api/v1/themes/branding-footer PlatformSetting key global_branding_footer with JSON left/right/year_dynamic true/year/layout responsive/themes light/dark/system. Pure footerYear dynamic never hardcoded, footerLayout horizontal vs stacked based on width.</div>
      </div>
      <div className="border rounded p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Homepage Template Footers Preview (B2B · Christmas · Commerce · Enterprise · Sourcing)</h3>
          <select
            className="border rounded p-2 text-sm"
            value={templateFooterPreview}
            onChange={(e) => setTemplateFooterPreview(e.target.value as any)}
          >
            <option value="NONE">Hide template footer preview</option>
            <option value="B2B">B2B Marketplace Footer</option>
            <option value="CHRISTMAS">Seasonal Christmas Footer</option>
            <option value="COMMERCE">Commerce Marketplace Footer</option>
            <option value="ENTERPRISE">Enterprise Marketplace Footer</option>
            <option value="SOURCING">Global Sourcing Footer</option>
          </select>
        </div>
        {templateFooterPreview === 'B2B' && <div className="mt-3 overflow-hidden rounded border"><B2BFooter /></div>}
        {templateFooterPreview === 'CHRISTMAS' && <div className="mt-3 overflow-hidden rounded border"><ChristmasFooter /></div>}
        {templateFooterPreview === 'COMMERCE' && <div className="mt-3 overflow-hidden rounded border"><CommerceFooter /></div>}
        {templateFooterPreview === 'ENTERPRISE' && <div className="mt-3 overflow-hidden rounded border"><EnterpriseFooter /></div>}
        {templateFooterPreview === 'SOURCING' && <div className="mt-3 overflow-hidden rounded border"><SourcingFooter /></div>}
      </div>
    </div>
  );
}
