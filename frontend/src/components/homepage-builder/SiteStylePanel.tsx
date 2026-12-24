'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { ColorField, Select } from './fields';
import type { SiteTheme } from './types';

interface Package { id: number; name: string; config?: { primaryColor?: string } | null }

/** Fonts, text size, brand colour and button shape for every public page. */
export default function SiteStylePanel({ theme, onChange }: { theme?: SiteTheme; onChange: (theme: SiteTheme) => void }) {
  const value: SiteTheme = { font: '', textSize: '', brandColor: '', corners: '', ...theme };
  const set = (patch: Partial<SiteTheme>) => onChange({ ...value, ...patch });
  const [packages, setPackages] = useState<Package[]>([]);

  // Theme Studio keeps the saved themes; choosing one copies its colour here.
  useEffect(() => {
    api.get('/theme-studio/packages')
      .then((res) => setPackages((res.data?.data ?? []).filter((p: Package) => /^#[0-9a-fA-F]{6}$/.test(p.config?.primaryColor ?? ''))))
      .catch(() => undefined);
  }, []);

  return <div className="space-y-3">
    <h2 className="text-sm font-black">Site style</h2>
    <p className="text-xs text-slate-500">Applies to public pages once the homepage is published. Dashboards and vendor storefronts keep their own look.</p>
    <Select label="Font" value={value.font} options={[['', 'Built-in (Inter)'], ['system', 'Device font'], ['serif', 'Serif'], ['mono', 'Monospace']]} onChange={(font) => set({ font: font as SiteTheme['font'] })} />
    <Select label="Text size" value={value.textSize} options={[['', 'Built-in'], ['small', 'Smaller'], ['large', 'Larger']]} onChange={(textSize) => set({ textSize: textSize as SiteTheme['textSize'] })} />
    <ColorField label="Brand colour" value={value.brandColor} onChange={(brandColor) => set({ brandColor })} />
    {packages.length > 0 && <Select label="Copy colour from a Theme Studio theme" value="" options={[['', 'Choose…'], ...packages.map((p) => [p.config!.primaryColor!, p.name] as [string, string])]} onChange={(brandColor) => brandColor && set({ brandColor })} />}
    <p className="text-xs text-slate-500">The brand colour changes the main buttons and brand-coloured text. Colours built into individual sections stay as they are.</p>
    <Select label="Button corners" value={value.corners} options={[['', 'Built-in'], ['square', 'Square'], ['rounded', 'Rounded'], ['pill', 'Pill']]} onChange={(corners) => set({ corners: corners as SiteTheme['corners'] })} />
    <p className="text-xs text-slate-500">Menus are under “Header and navigation”. The announcement bar has its own manager:{' '}
      <Link href="/dashboard/admin/announcements" className="font-semibold underline">Announcements</Link>.</p>
  </div>;
}
