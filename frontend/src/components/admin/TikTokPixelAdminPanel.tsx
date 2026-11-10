'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import {
  TIKTOK_PIXEL_EVENTS,
  TIKTOK_PIXEL_EVENT_COPY,
  TIKTOK_PIXEL_STANDARD_EVENTS,
  TIKTOK_PIXEL_BROWSER_EVENTS,
  TIKTOK_PIXEL_SERVER_EVENTS,
  isValidTikTokPixelId,
  type TikTokPixelEventFlags,
  type TikTokPixelEventKey,
} from '@/lib/tiktokPixel/events';

interface FormState {
  enabled: boolean;
  pixelId: string;
  testMode: boolean;
  events: TikTokPixelEventFlags;
}

const EMPTY_FORM: FormState = {
  enabled: false,
  pixelId: '',
  testMode: false,
  events: Object.fromEntries(TIKTOK_PIXEL_EVENTS.map((key) => [key, false])) as TikTokPixelEventFlags,
};

/** Read the server copy defensively: anything unexpected shows as "off". */
function toFormState(raw: unknown): FormState {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const events = data.events && typeof data.events === 'object' ? (data.events as Record<string, unknown>) : {};
  return {
    enabled: data.enabled === true,
    pixelId: typeof data.pixelId === 'string' ? data.pixelId : '',
    testMode: data.testMode === true,
    events: Object.fromEntries(TIKTOK_PIXEL_EVENTS.map((key) => [key, events[key] === true])) as TikTokPixelEventFlags,
  };
}

export function validateTikTokPixelForm(form: FormState): string {
  const pixelId = form.pixelId.trim();
  if (pixelId !== '' && !isValidTikTokPixelId(pixelId)) {
    return 'Enter the alphanumeric Pixel ID from TikTok Events Manager (8 to 32 letters or digits, no spaces).';
  }
  if (form.enabled && pixelId === '') return 'Enter a TikTok Pixel ID before switching the TikTok Pixel on.';
  return '';
}

function Switch({ id, checked, disabled, onChange, label }: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'bg-green-600' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}

/**
 * Admin control for the TikTok Pixel: Pixel ID, a global switch and one switch
 * per supported event. The eleven events below are the complete list — the form
 * renders the shared allowlist and the server rejects anything else.
 */
export default function TikTokPixelAdminPanel() {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/admin/tiktok-pixel');
      setForm(toFormState(res.data?.data));
      setActive(res.data?.data?.active === true);
    } catch {
      setLoadError('TikTok Pixel settings could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const setEvent = (key: TikTokPixelEventKey, value: boolean) => {
    setForm((prev) => ({ ...prev, events: { ...prev.events, [key]: value } }));
  };

  async function save() {
    const problem = validateTikTokPixelForm(form);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const res = await api.put('/admin/tiktok-pixel', {
        enabled: form.enabled,
        pixelId: form.pixelId.trim(),
        testMode: form.testMode,
        events: form.events,
      });
      setForm(toFormState(res.data?.data));
      setActive(res.data?.data?.active === true);
      toast.success('TikTok Pixel settings saved');
    } catch (e: unknown) {
      const message = (e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(message || 'TikTok Pixel settings could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const noEventOn = !TIKTOK_PIXEL_EVENTS.some((key) => form.events[key]);

  return (
    <Card title="TikTok Pixel" subtitle="Report consented storefront events to TikTok. Off until you switch it on.">
      {loadError ? (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      ) : (
        <div className="space-y-4" aria-busy={loading}>
          <p className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`} role="status">
            {active ? 'Active — loads for visitors who allow TikTok measurement' : 'Not active — the Pixel is not loaded for anyone'}
          </p>

          <div>
            <label htmlFor="tiktok-pixel-id" className="block text-sm font-medium text-gray-700">TikTok Pixel ID</label>
            <input
              id="tiktok-pixel-id"
              inputMode="text" autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={32}
              disabled={loading}
              value={form.pixelId}
              onChange={(e) => { setForm((prev) => ({ ...prev, pixelId: e.target.value })); setError(''); }}
              aria-describedby="tiktok-pixel-id-help"
              aria-invalid={Boolean(error)}
              placeholder="e.g. CVQT4GJC77U89V958HM0"
              className="mt-1 block w-full max-w-sm rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
            <p id="tiktok-pixel-id-help" className="mt-1 text-xs text-gray-500">
              TikTok Events Manager → Data sources → your Pixel → Settings. Letters and digits only.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
            <div>
              <p className="font-medium text-gray-900">Enable TikTok Pixel</p>
              <p className="text-xs text-gray-500">Master switch. When off, nothing is loaded or sent, whatever is set below.</p>
            </div>
            <Switch
              id="tiktok-pixel-enabled"
              label="Enable TikTok Pixel"
              checked={form.enabled}
              disabled={loading}
              onChange={(next) => { setForm((prev) => ({ ...prev, enabled: next })); setError(''); }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
            <div>
              <p className="font-medium text-gray-900">Test Events mode</p>
              <p className="text-xs text-gray-500">
                Events Manager → your Pixel → Test Events shows this traffic labelled as test. Turn it off before
                directing real ad traffic. It grants no capability and changes no consent rule.
              </p>
            </div>
            <Switch
              id="tiktok-pixel-test-mode"
              label="Test Events mode"
              checked={form.testMode}
              disabled={loading}
              onChange={(next) => { setForm((prev) => ({ ...prev, testMode: next })); setError(''); }}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-gray-700">Events to report</legend>
            {TIKTOK_PIXEL_EVENTS.map((key) => (
              <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
                <div>
                  <p className="font-medium text-gray-900">
                    {TIKTOK_PIXEL_EVENT_COPY[key].label}{' '}
                    <span className="text-xs font-normal text-gray-400">· TikTok event <code>{TIKTOK_PIXEL_STANDARD_EVENTS[key]}</code></span>
                  </p>
                  <p className="text-xs text-gray-500">{TIKTOK_PIXEL_EVENT_COPY[key].description}</p>
                  {TIKTOK_PIXEL_EVENT_COPY[key].limitation && (
                    <p className="mt-1 text-xs text-amber-700" data-testid={`tiktok-pixel-event-limitation-${key}`}>
                      {TIKTOK_PIXEL_EVENT_COPY[key].limitation}
                    </p>
                  )}
                </div>
                <Switch
                  id={`tiktok-pixel-event-${key}`}
                  label={`Report ${TIKTOK_PIXEL_EVENT_COPY[key].label}`}
                  checked={form.events[key]}
                  disabled={loading}
                  onChange={(next) => setEvent(key, next)}
                />
              </div>
            ))}
          </fieldset>

          {form.enabled && noEventOn && (
            <p className="text-sm text-amber-700">The Pixel is switched on but no event is selected, so it will stay inactive.</p>
          )}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <p className="text-xs text-gray-500">
            An event is reported only if it happens after the event is switched on and after the customer has
            allowed TikTok measurement. Nothing from before either moment is ever sent, and there is no setting
            that changes this. The two verified outcomes (PlaceAnOrder, CompletePayment) leave only after the server
            has stored the order or verified the payment; the other nine events are intent signals from a consenting
            browser and are never proof of conversion.
          </p>

          <Button size="sm" onClick={() => void save()} disabled={loading || saving} isLoading={saving}>
            Save TikTok Pixel settings
          </Button>
        </div>
      )}
    </Card>
  );
}
