
'use client';
import { useState } from 'react';
import GlobalBrandingFooter from '@/components/branding/GlobalBrandingFooter';
export default function BrandingPage() {
  const [theme, setTheme] = useState<'light'|'dark'|'system'>('light');
  const [layout, setLayout] = useState<'horizontal'|'stacked'|'responsive'>('responsive');
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Global Branding Footer — Step 155 v4.8 (Proudly Powered by WIL.® / © YEAR WINDELS GROUP)</h1>
      <p className="text-xs text-gray-500">Single reusable component GlobalBrandingFooter built on existing component library and design tokens — not a new design system. Fixed content: left Proudly Powered by WIL.® right © CURRENT YEAR WINDELS GROUP with year computed dynamically via new Date().getFullYear() never hardcoded. Horizontal two-sided layout on web/Windows/macOS; horizontal-or-stacked (powered-by line, then copyright line) on iOS/Android depending on available width. Must render correctly in light/dark/system theme and any existing theme variant, across small/large phones, tablets, and desktop/resizable windows. Reused wherever footer appropriate across web, iOS, Android, Windows, macOS builds — implemented once here, not once per platform.</p>
      <div className="flex gap-2 flex-wrap">
        <select className="border rounded p-2 text-sm" value={theme} onChange={e=>setTheme(e.target.value as any)}><option value="light">light</option><option value="dark">dark</option><option value="system">system</option></select>
        <select className="border rounded p-2 text-sm" value={layout} onChange={e=>setLayout(e.target.value as any)}><option value="responsive">responsive (horizontal md:row / stacked mobile)</option><option value="horizontal">horizontal</option><option value="stacked">stacked</option></select>
      </div>
      <div className="space-y-4 border rounded overflow-hidden">
        <div><div className="text-xs text-gray-500 p-2">Light — Horizontal</div><GlobalBrandingFooter theme="light" layout="horizontal" /></div>
        <div><div className="text-xs text-gray-500 p-2">Dark — Horizontal</div><GlobalBrandingFooter theme="dark" layout="horizontal" /></div>
        <div><div className="text-xs text-gray-500 p-2">Light — Stacked (iOS/Android narrow)</div><GlobalBrandingFooter theme="light" layout="stacked" /></div>
        <div><div className="text-xs text-gray-500 p-2">Responsive — current selection: Theme {theme} Layout {layout}</div><GlobalBrandingFooter theme={theme} layout={layout} /></div>
        <div><div className="text-xs text-gray-500 p-2">System theme — responsive</div><GlobalBrandingFooter theme="system" layout="responsive" /></div>
      </div>
      <div className="text-xs text-gray-500 border rounded p-3 bg-yellow-50 dark:bg-yellow-900/10">Exact wording: left Proudly Powered by WIL.® right © {new Date().getFullYear()} WINDELS GROUP dynamic year never hardcoded. Horizontal two-sided layout on web/Windows/macOS flex justify-between, horizontal-or-stacked on iOS/Android depending on available width less than 768 stacked. Light/dark/system theme, any existing theme variant, small/large phones/tablets/desktop/resizable windows. Reused wherever footer appropriate across web, iOS, Android, Windows, macOS — implemented once here, not per platform. Backend provides config via /api/v1/themes/branding-footer PlatformSetting key global_branding_footer with JSON left/right/year_dynamic true/year/layout responsive/themes light/dark/system.</div>
    </div>
  );
}
