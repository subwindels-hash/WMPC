'use client';

import { useId, useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import type { Device } from '@/components/homepage-builder/types';
import { Check, ColorField, errorMessage, Field, ImageField, Select, SMALL } from '@/components/homepage-builder/fields';
import { fromLocal, toLocal } from '@/components/homepage-builder/SectionInspector';
import type { Point, Slide } from './types';

export function Range({ label, value, min, max, step = 1, unit = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (value: number) => void }) {
  return <label className="block text-xs font-semibold text-slate-700">{label}: <span className="font-normal">{value}{unit}</span>
    <input type="range" className="mt-1 block w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
  </label>;
}

function Group({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return <details open={open} className="rounded-lg border border-slate-200 p-3">
    <summary className="cursor-pointer text-xs font-black">{title}</summary>
    <div className="mt-3 grid gap-3 md:grid-cols-2">{children}</div>
  </details>;
}

/** Videos go through the media library the promotional carousel already uses (MP4 or WebM, up to 10 MB). */
function VideoField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('folder', 'promotional-carousel');
      const res = await api.post('/builder/media', body);
      onChange(res.data.data.url);
      toast.success('Video uploaded');
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <div className="text-xs font-semibold text-slate-700">
    <Field label="Background video (optional, plays without sound)" value={value} onChange={onChange} />
    <div className="mt-1 flex items-center gap-2">
      <label htmlFor={inputId} className={`${SMALL} cursor-pointer`}>{busy ? 'Uploading…' : value ? 'Replace video' : 'Upload video'}</label>
      <input id={inputId} type="file" className="sr-only" accept="video/mp4,video/webm" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
      {value && <button type="button" className={SMALL} onClick={() => onChange('')}>Remove</button>}
    </div>
  </div>;
}

export default function SlideEditor({ slide, device, onChange }: { slide: Slide; device: Device; onChange: (slide: Slide) => void }) {
  const set = (patch: Partial<Slide>) => onChange({ ...slide, ...patch });
  const overlay = (patch: Partial<Slide['overlay']>) => set({ overlay: { ...slide.overlay, ...patch } });
  const campaign = (patch: Partial<Slide['campaign']>) => set({ campaign: { ...slide.campaign, ...patch } });
  const at = (field: 'textPosition' | 'focus', patch: Partial<Point>) => set({ [field]: { ...slide[field], [device]: { ...slide[field][device], ...patch } } });
  const buttonAt = (patch: Partial<Point>) => slide.buttonPosition && set({ buttonPosition: { ...slide.buttonPosition, [device]: { ...slide.buttonPosition[device], ...patch } } });
  const number = (v: string) => Math.min(100, Math.max(0, Math.round(Number(v) || 0)));

  return <div className="space-y-3">
    <Group title="Words and link" open>
      <Field label="Small heading" value={slide.eyebrow} maxLength={80} onChange={(eyebrow) => set({ eyebrow })} />
      <Field label="Heading" value={slide.heading} maxLength={160} onChange={(heading) => set({ heading })} />
      <Field label="Description" multiline value={slide.description} maxLength={500} onChange={(description) => set({ description })} />
      <div className="space-y-3">
        <Field label="Button label (empty makes the whole slide the link)" value={slide.buttonLabel} maxLength={40} onChange={(buttonLabel) => set({ buttonLabel })} />
        <Field label="Destination (/path or https://)" value={slide.url} onChange={(url) => set({ url })} />
      </div>
    </Group>
    <Group title="Images and video" open>
      <ImageField label="Desktop image" value={slide.imageUrl} onChange={(imageUrl) => set({ imageUrl })} />
      <ImageField label="Phone image (optional)" value={slide.mobileImageUrl} onChange={(mobileImageUrl) => set({ mobileImageUrl })} />
      <VideoField value={slide.videoUrl} onChange={(videoUrl) => set({ videoUrl })} />
      <Field label="Image description for screen readers" value={slide.alt} maxLength={200} onChange={(alt) => set({ alt })} />
      <Select label="Image fit" value={slide.fit} options={[['cover', 'Fill the slide (may crop)'], ['contain', 'Show the whole image']]} onChange={(v) => set({ fit: v as Slide['fit'] })} />
      <ColorField label="Background colour" value={slide.background} onChange={(background) => set({ background })} />
      <Range label={`Image focus across (${device})`} unit="%" min={0} max={100} value={slide.focus[device].x} onChange={(x) => at('focus', { x })} />
      <Range label={`Image focus down (${device})`} unit="%" min={0} max={100} value={slide.focus[device].y} onChange={(y) => at('focus', { y })} />
    </Group>
    <Group title="Overlay">
      <Select label="Overlay" value={slide.overlay.type} options={[['none', 'None'], ['solid', 'Solid colour'], ['gradient', 'Gradient']]} onChange={(v) => overlay({ type: v as Slide['overlay']['type'] })} />
      <ColorField label="Overlay colour" value={slide.overlay.color} onChange={(color) => overlay({ color })} />
      <Range label="Strength" unit="%" min={0} max={100} value={slide.overlay.opacity} onChange={(opacity) => overlay({ opacity })} />
      {slide.overlay.type === 'gradient' && <Range label="Gradient direction" unit="°" min={0} max={360} step={15} value={slide.overlay.angle} onChange={(angle) => overlay({ angle })} />}
    </Group>
    <Group title="Text style and position" open>
      <Select label="Font" value={slide.font} options={[['', 'Site font'], ['system', 'System'], ['serif', 'Serif'], ['mono', 'Monospace']]} onChange={(v) => set({ font: v as Slide['font'] })} />
      <Select label="Text alignment" value={slide.align} options={[['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]} onChange={(v) => set({ align: v as Slide['align'] })} />
      <ColorField label="Heading colour" value={slide.headingColor} onChange={(headingColor) => set({ headingColor })} />
      <ColorField label="Text colour" value={slide.textColor} onChange={(textColor) => set({ textColor })} />
      <p className="text-xs text-slate-500 md:col-span-2">Position and width are set for each screen size. Editing: <b>{device}</b>. You can also drag the text and button in the preview.</p>
      <Range label="Text across" unit="%" min={0} max={100} value={slide.textPosition[device].x} onChange={(x) => at('textPosition', { x: number(String(x)) })} />
      <Range label="Text down" unit="%" min={0} max={100} value={slide.textPosition[device].y} onChange={(y) => at('textPosition', { y })} />
      <Range label="Text width" unit="%" min={20} max={100} value={slide.textWidth[device]} onChange={(width) => set({ textWidth: { ...slide.textWidth, [device]: width } })} />
    </Group>
    <Group title="Button">
      <ColorField label="Button colour" value={slide.buttonColor} onChange={(buttonColor) => set({ buttonColor })} />
      <ColorField label="Button text colour" value={slide.buttonTextColor} onChange={(buttonTextColor) => set({ buttonTextColor })} />
      <Check label="Place the button separately from the text" checked={!!slide.buttonPosition}
        onChange={(on) => set({ buttonPosition: on ? { desktop: { x: 0, y: 90 }, tablet: { x: 0, y: 90 }, mobile: { x: 0, y: 90 } } : null })} />
      {slide.buttonPosition && <>
        <Range label="Button across" unit="%" min={0} max={100} value={slide.buttonPosition[device].x} onChange={(x) => buttonAt({ x })} />
        <Range label="Button down" unit="%" min={0} max={100} value={slide.buttonPosition[device].y} onChange={(y) => buttonAt({ y })} />
      </>}
    </Group>
    <Group title="Publishing and schedule" open>
      <Select label="Slide status" value={slide.status} options={[['published', 'Published (goes live with the slider)'], ['draft', 'Draft (never shown)']]} onChange={(v) => set({ status: v as Slide['status'] })} />
      <Check label="Active (untick to pause)" checked={slide.active} onChange={(active) => set({ active })} />
      <Field label="Starts (your local time)" type="datetime-local" value={toLocal(slide.startsAt)} onChange={(v) => set({ startsAt: fromLocal(v) })} />
      <Field label="Ends (your local time)" type="datetime-local" value={toLocal(slide.endsAt)} onChange={(v) => set({ endsAt: fromLocal(v) })} />
      <Field label="Priority (0–100, higher shows first)" type="number" value={slide.priority} onChange={(v) => set({ priority: number(v) })} />
    </Group>
    <Group title="Campaign tracking (optional)">
      <Field label="Source (utm_source)" value={slide.campaign.source} maxLength={60} onChange={(source) => campaign({ source })} />
      <Field label="Medium (utm_medium)" value={slide.campaign.medium} maxLength={60} onChange={(medium) => campaign({ medium })} />
      <Field label="Campaign (utm_campaign)" value={slide.campaign.name} maxLength={80} onChange={(name) => campaign({ name })} />
    </Group>
  </div>;
}
