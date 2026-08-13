'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import type { Homepage } from '@/types/store.types';
import type {
  ChristmasAnnouncement, ChristmasAnnouncementConfig, ChristmasCampaignConfig,
  ChristmasHomepageConfig, ChristmasMegaSaleConfig,
} from '@/components/christmas-home/types';

/**
 * §49 — Admin Christmas campaign system.
 *
 * Controls activation, start/end dates, countdown, announcement bar
 * (message, link, CTA, background, schedule, audience, rotation), the Mega
 * Sale card, the fallback template used when the season ends, festive
 * decorations and the footer campaign message. Persisted through the same
 * `PUT /storefront/homepages/:id/config` endpoint as every other template.
 */

const local = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 16) : '');
const iso = (value: string) => (value ? new Date(value).toISOString() : '');

const EMPTY_MESSAGE: ChristmasAnnouncement = { icon: '🎁', text: '', ctaText: 'Shop Now', ctaUrl: '/products?deals=1' };

export default function ChristmasCampaignEditor({
  homepage, onSave,
}: {
  homepage: Homepage;
  onSave: (config: Record<string, unknown>) => Promise<void>;
}) {
  const config = (homepage.config ?? {}) as ChristmasHomepageConfig;
  const [campaign, setCampaign] = useState<ChristmasCampaignConfig>(config.campaign ?? { active: true, fallbackTemplate: 'MARKETPLACE' });
  const [announcement, setAnnouncement] = useState<ChristmasAnnouncementConfig>(config.announcement ?? { enabled: true, rotate: true, rotationSeconds: 7, background: '#c1121f', audience: 'ALL', messages: [] });
  const [megaSale, setMegaSale] = useState<ChristmasMegaSaleConfig>(config.hero?.megaSale ?? { enabled: true, title: 'Christmas Mega Sale', kicker: 'UP TO', amount: '50% OFF', note: 'Limited time only!', ctaText: 'Shop Now', ctaUrl: '/products?deals=1' });
  const [saving, setSaving] = useState(false);

  const messages = announcement.messages ?? [];
  const patchMessage = (index: number, patch: Partial<ChristmasAnnouncement>) =>
    setAnnouncement(prev => ({ ...prev, messages: (prev.messages ?? []).map((item, position) => (position === index ? { ...item, ...patch } : item)) }));

  async function save() {
    setSaving(true);
    try {
      await onSave({
        ...(homepage.config ?? {}),
        campaign,
        announcement,
        hero: { ...(config.hero ?? {}), megaSale },
      });
      toast.success('Christmas campaign saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to save the Christmas campaign');
    } finally {
      setSaving(false);
    }
  }

  const input = 'w-full rounded border border-gray-200 px-2 py-1 text-[10px]';

  return (
    <details className="border-t pt-2">
      <summary className="cursor-pointer text-[10px] font-semibold">🎄 Christmas campaign · {campaign.active === false ? 'inactive' : 'scheduled'}</summary>
      <div className="mt-2 space-y-3">

        <div className="space-y-1 rounded-lg border border-gray-100 bg-white p-2">
          <strong className="block text-[10px] text-gray-700">Campaign schedule</strong>
          <label className="flex items-center gap-1 text-[9px] text-gray-600">
            <input type="checkbox" checked={campaign.active !== false} onChange={event => setCampaign(prev => ({ ...prev, active: event.target.checked }))} />
            Christmas activation
          </label>
          <div className="grid grid-cols-2 gap-1">
            <label className="text-[9px] text-gray-500">Start date
              <input type="datetime-local" value={local(campaign.startAt)} onChange={event => setCampaign(prev => ({ ...prev, startAt: iso(event.target.value) }))} className={input} />
            </label>
            <label className="text-[9px] text-gray-500">End date
              <input type="datetime-local" value={local(campaign.endAt)} onChange={event => setCampaign(prev => ({ ...prev, endAt: iso(event.target.value) }))} className={input} />
            </label>
            <label className="text-[9px] text-gray-500">Countdown ends
              <input type="datetime-local" value={local(campaign.countdownTo)} onChange={event => setCampaign(prev => ({ ...prev, countdownTo: iso(event.target.value) }))} className={input} />
            </label>
            <label className="text-[9px] text-gray-500">Countdown label
              <input value={campaign.countdownLabel ?? ''} onChange={event => setCampaign(prev => ({ ...prev, countdownLabel: event.target.value }))} placeholder="Christmas Mega Sale Ends In" className={input} />
            </label>
            <label className="text-[9px] text-gray-500">After the campaign, switch to
              <select value={campaign.fallbackTemplate ?? 'MARKETPLACE'} onChange={event => setCampaign(prev => ({ ...prev, fallbackTemplate: event.target.value }))} className={input}>
                {['MARKETPLACE', 'ENTERPRISE', 'COMMERCE', 'SOURCING', 'B2B', 'CLASSIC'].map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
            <label className="text-[9px] text-gray-500">Decoration intensity
              <select value={campaign.decorations?.intensity ?? 'subtle'} onChange={event => setCampaign(prev => ({ ...prev, decorations: { ...(prev.decorations ?? {}), intensity: event.target.value } }))} className={input}>
                {['subtle', 'medium', 'off'].map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {(['snow', 'lights', 'sparkles'] as const).map(key => (
              <label key={key} className="flex items-center gap-1 text-[9px] capitalize text-gray-600">
                <input type="checkbox" checked={campaign.decorations?.[key] !== false} onChange={event => setCampaign(prev => ({ ...prev, decorations: { ...(prev.decorations ?? {}), [key]: event.target.checked } }))} />
                {key}
              </label>
            ))}
          </div>
          <label className="block text-[9px] text-gray-500">Footer campaign message
            <input value={campaign.footerMessage ?? ''} onChange={event => setCampaign(prev => ({ ...prev, footerMessage: event.target.value }))} placeholder="Merry Christmas from WMPC" className={input} />
          </label>
        </div>

        <div className="space-y-1 rounded-lg border border-gray-100 bg-white p-2">
          <strong className="block text-[10px] text-gray-700">Christmas announcement bar</strong>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-1 text-[9px] text-gray-600">
              <input type="checkbox" checked={announcement.enabled !== false} onChange={event => setAnnouncement(prev => ({ ...prev, enabled: event.target.checked }))} />Enabled
            </label>
            <label className="flex items-center gap-1 text-[9px] text-gray-600">
              <input type="checkbox" checked={announcement.rotate !== false} onChange={event => setAnnouncement(prev => ({ ...prev, rotate: event.target.checked }))} />Auto rotation
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <label className="text-[9px] text-gray-500">Background
              <input type="color" value={announcement.background ?? '#c1121f'} onChange={event => setAnnouncement(prev => ({ ...prev, background: event.target.value }))} aria-label="Announcement background colour" className="h-7 w-full rounded border border-gray-200" />
            </label>
            <label className="text-[9px] text-gray-500">Rotation (seconds)
              <input type="number" min={4} value={announcement.rotationSeconds ?? 7} onChange={event => setAnnouncement(prev => ({ ...prev, rotationSeconds: Number(event.target.value) }))} className={input} />
            </label>
            <label className="text-[9px] text-gray-500">Target audience
              <select value={announcement.audience ?? 'ALL'} onChange={event => setAnnouncement(prev => ({ ...prev, audience: event.target.value }))} className={input}>
                {['ALL', 'GUESTS', 'CUSTOMERS', 'VENDORS'].map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
            <label className="text-[9px] text-gray-500">Bar start
              <input type="datetime-local" value={local(announcement.startAt)} onChange={event => setAnnouncement(prev => ({ ...prev, startAt: iso(event.target.value) }))} className={input} />
            </label>
            <label className="text-[9px] text-gray-500">Bar end
              <input type="datetime-local" value={local(announcement.endAt)} onChange={event => setAnnouncement(prev => ({ ...prev, endAt: iso(event.target.value) }))} className={input} />
            </label>
          </div>
          {messages.map((message, index) => (
            <div key={index} className="mt-1 space-y-1 rounded border border-gray-100 p-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-semibold text-gray-600">Message {index + 1}</span>
                <button type="button" onClick={() => setAnnouncement(prev => ({ ...prev, messages: (prev.messages ?? []).filter((_, position) => position !== index) }))} className="rounded border border-rose-200 px-1 text-[9px] font-semibold text-rose-600" aria-label={`Remove announcement ${index + 1}`}>Remove</button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                <input value={message.icon ?? ''} onChange={event => patchMessage(index, { icon: event.target.value })} placeholder="🎁" aria-label={`Announcement ${index + 1} icon`} className={input} />
                <input value={message.text} onChange={event => patchMessage(index, { text: event.target.value })} placeholder="Message" aria-label={`Announcement ${index + 1} message`} className={`${input} col-span-3`} />
                <input value={message.ctaText ?? ''} onChange={event => patchMessage(index, { ctaText: event.target.value })} placeholder="CTA text" aria-label={`Announcement ${index + 1} CTA text`} className={`${input} col-span-2`} />
                <input value={message.ctaUrl ?? ''} onChange={event => patchMessage(index, { ctaUrl: event.target.value })} placeholder="CTA link" aria-label={`Announcement ${index + 1} CTA link`} className={`${input} col-span-2`} />
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setAnnouncement(prev => ({ ...prev, messages: [...(prev.messages ?? []), { ...EMPTY_MESSAGE }] }))} className="mt-1 rounded border border-gray-200 px-2 py-1 text-[10px] font-semibold text-gray-600">+ Add announcement</button>
        </div>

        <div className="space-y-1 rounded-lg border border-gray-100 bg-white p-2">
          <strong className="block text-[10px] text-gray-700">Christmas Mega Sale card</strong>
          <label className="flex items-center gap-1 text-[9px] text-gray-600">
            <input type="checkbox" checked={megaSale.enabled !== false} onChange={event => setMegaSale(prev => ({ ...prev, enabled: event.target.checked }))} />Show Mega Sale card
          </label>
          <div className="grid grid-cols-2 gap-1">
            <input value={megaSale.title ?? ''} onChange={event => setMegaSale(prev => ({ ...prev, title: event.target.value }))} placeholder="Christmas Mega Sale" aria-label="Mega sale title" className={input} />
            <input value={megaSale.kicker ?? ''} onChange={event => setMegaSale(prev => ({ ...prev, kicker: event.target.value }))} placeholder="UP TO" aria-label="Mega sale kicker" className={input} />
            <input value={megaSale.amount ?? ''} onChange={event => setMegaSale(prev => ({ ...prev, amount: event.target.value }))} placeholder="50% OFF" aria-label="Mega sale amount" className={input} />
            <input value={megaSale.note ?? ''} onChange={event => setMegaSale(prev => ({ ...prev, note: event.target.value }))} placeholder="Limited time only!" aria-label="Mega sale note" className={input} />
            <input value={megaSale.ctaText ?? ''} onChange={event => setMegaSale(prev => ({ ...prev, ctaText: event.target.value }))} placeholder="Shop Now" aria-label="Mega sale CTA text" className={input} />
            <input value={megaSale.ctaUrl ?? ''} onChange={event => setMegaSale(prev => ({ ...prev, ctaUrl: event.target.value }))} placeholder="/products?deals=1" aria-label="Mega sale CTA link" className={input} />
          </div>
        </div>

        <button type="button" onClick={save} disabled={saving} className="rounded bg-primary-600 px-2 py-1 text-[10px] font-semibold text-white disabled:opacity-60">
          {saving ? 'Saving…' : 'Save Christmas campaign'}
        </button>
      </div>
    </details>
  );
}
