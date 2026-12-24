'use client';

import { Check, ColorField, Select } from './fields';
import type { PageSettings } from './types';

export default function PageSettingsPanel({ page, settings, canReplace, onChange }: { page: string; settings?: PageSettings; canReplace: boolean; onChange: (patch: Partial<PageSettings>) => void }) {
  return <div className="space-y-3">
    <p className="text-sm font-bold">Page settings</p>
    {canReplace
      ? <Select label="Page content" value={settings?.mode ?? 'around'} options={[['around', 'Keep it and add sections'], ['replace', 'Replace it with my sections']]} onChange={(mode) => onChange({ mode: mode as PageSettings['mode'] })} />
      : <p className="text-xs text-slate-500">{page} has working features, so its content stays. You can add sections above and below it.</p>}
    <ColorField label="Page background" value={settings?.background ?? ''} onChange={(background) => onChange({ background })} />
    <Check label="Hide the site header" checked={!!settings?.hideHeader} onChange={(hideHeader) => onChange({ hideHeader })} />
    <Check label="Hide the site footer" checked={!!settings?.hideFooter} onChange={(hideFooter) => onChange({ hideFooter })} />
    <p className="text-xs text-slate-500">The header, menu and footer themselves are shared by all pages. Edit them in the Homepage Builder.</p>
  </div>;
}
