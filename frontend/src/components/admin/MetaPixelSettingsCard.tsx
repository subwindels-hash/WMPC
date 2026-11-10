'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import {
  META_PIXEL_EVENTS,
  META_PIXEL_EVENT_COPY,
  META_PIXEL_STANDARD_EVENTS,
  isValidMetaPixelId,
  type MetaPixelEventFlags,
  type MetaPixelEventKey,
} from '@/lib/metaPixel/events';

interface FormState {
  enabled: boolean;
  pixelId: string;
  events: MetaPixelEventFlags;
}

const EMPTY_FORM: FormState = {
  enabled: false,
  pixelId: '',
  events: { sign_up: false, lead: false, purchase: false, booking: false },
};

/** Read the server copy defensively: anything unexpected shows as "off". */
function toFormState(raw: unknown): FormState {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const events = data.events && typeof data.events === 'object' ? (data.events as Record<string, unknown>) : {};
  return {
    enabled: data.enabled === true,
    pixelId: typeof data.pixelId === 'string' ? data.pixelId : '',
    events: {
      sign_up: events.sign_up === true,
      lead: events.lead === true,
      purchase: events.purchase === true,
      booking: events.booking === true,
    },
  };
}

export function validateMetaPixelForm(form: FormState): string {
  const pixelId = form.pixelId.trim();
  if (pixelId !== '' && !isValidMetaPixelId(pixelId)) {
    return 'Enter the numeric Pixel ID from Meta Events Manager (10 to 20 digits, no spaces).';
  }
  if (form.enabled && pixelId === '') return 'Enter a Meta Pixel ID before switching the Meta Pixel on.';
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
 * Admin control for the Meta Pixel: Pixel ID, a global switch and one switch
 * per supported event. The four events below are the complete list — the form
 * renders the shared allowlist and the server rejects anything else.
 */
export default function MetaPixelSettingsCard() {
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
      const res = await api.get('/admin/meta-pixel');
      setForm(toFormState(res.data?.data));
      setActive(res.data?.data?.active === true);
    } catch {
      setLoadError('Meta Pixel settings could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const setEvent = (key: MetaPixelEventKey, value: boolean) => {
    setForm((prev) => ({ ...prev, events: { ...prev.events, [key]: value } }));
  };

  async function save() {
    const problem = validateMetaPixelForm(form);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const res = await api.put('/admin/meta-pixel', {
        enabled: form.enabled,
        pixelId: form.pixelId.trim(),
        events: form.events,
      });
      setForm(toFormState(res.data?.data));
      setActive(res.data?.data?.active === true);
      toast.success('Meta Pixel settings saved');
    } catch (e: unknown) {
      const message = (e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(message || 'Meta Pixel settings could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const noEventOn = !META_PIXEL_EVENTS.some((key) => form.events[key]);

  return (
    <Card title="Meta Pixel" subtitle="Report sign-ups, leads, purchases and bookings to Meta. Off until you switch it on.">
      {loadError ? (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      ) : (
        <div className="space-y-4" aria-busy={loading}>
          <p className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`} role="status">
            {active ? 'Active — loads for visitors who allow marketing measurement' : 'Not active — the Pixel is not loaded for anyone'}
          </p>

          <div>
            <label htmlFor="meta-pixel-id" className="block text-sm font-medium text-gray-700">Meta Pixel ID</label>
            <input
              id="meta-pixel-id"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              maxLength={20}
              disabled={loading}
              value={form.pixelId}
              onChange={(e) => { setForm((prev) => ({ ...prev, pixelId: e.target.value })); setError(''); }}
              aria-describedby="meta-pixel-id-help"
              aria-invalid={Boolean(error)}
              placeholder="e.g. the 15–16 digit ID from Events Manager"
              className="mt-1 block w-full max-w-sm rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
            <p id="meta-pixel-id-help" className="mt-1 text-xs text-gray-500">
              Meta Events Manager → Data sources → your Pixel → Settings. Digits only.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
            <div>
              <p className="font-medium text-gray-900">Enable Meta Pixel</p>
              <p className="text-xs text-gray-500">Master switch. When off, nothing is loaded or sent, whatever is set below.</p>
            </div>
            <Switch
              id="meta-pixel-enabled"
              label="Enable Meta Pixel"
              checked={form.enabled}
              disabled={loading}
              onChange={(next) => { setForm((prev) => ({ ...prev, enabled: next })); setError(''); }}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-gray-700">Events to report</legend>
            {META_PIXEL_EVENTS.map((key) => (
              <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
                <div>
                  <p className="font-medium text-gray-900">
                    {META_PIXEL_EVENT_COPY[key].label}{' '}
                    <span className="text-xs font-normal text-gray-400">· Meta event <code>{META_PIXEL_STANDARD_EVENTS[key]}</code></span>
                  </p>
                  <p className="text-xs text-gray-500">{META_PIXEL_EVENT_COPY[key].description}</p>
                  {META_PIXEL_EVENT_COPY[key].limitation && (
                    <p className="mt-1 text-xs text-amber-700" data-testid={`meta-pixel-event-limitation-${key}`}>
                      {META_PIXEL_EVENT_COPY[key].limitation}
                    </p>
                  )}
                </div>
                <Switch
                  id={`meta-pixel-event-${key}`}
                  label={`Report ${META_PIXEL_EVENT_COPY[key].label}`}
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
            A conversion is reported only if it happens after the event is switched on and after the customer has
            allowed marketing measurement. Nothing from before either moment is ever sent, and there is no setting
            that changes this. Page views and other events are not sent.
          </p>

          <Button size="sm" onClick={() => void save()} disabled={loading || saving} isLoading={saving}>
            Save Meta Pixel settings
          </Button>
        </div>
      )}
    </Card>
  );
}
