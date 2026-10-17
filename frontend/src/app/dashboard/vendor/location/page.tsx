'use client';

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import SearchableCascadingLocationSelector from '@/components/location/SearchableCascadingLocationSelector';

export default function VendorLocationControl() {
  const [displaySelection, setDisplaySelection] = useState<any>(null);
  const [shippingSelection, setShippingSelection] = useState<any>(null);
  const [displayWorldwide, setDisplayWorldwide] = useState(true);
  const [shippingWorldwide, setShippingWorldwide] = useState(true);
  const [displayRule, setDisplayRule] = useState<'INCLUDE' | 'EXCLUDE'>('INCLUDE');
  const [shippingRule, setShippingRule] = useState<'INCLUDE' | 'EXCLUDE'>('INCLUDE');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load existing vendor location settings
  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/locations/defaults');
        const data = res.data?.data ?? res.data ?? {};
        if (data.display) {
          setDisplaySelection(data.display);
          setDisplayWorldwide(data.display_worldwide ?? true);
          setDisplayRule(data.display_rule_type ?? 'INCLUDE');
        }
        if (data.shipping) {
          setShippingSelection(data.shipping);
          setShippingWorldwide(data.shipping_worldwide ?? true);
          setShippingRule(data.shipping_rule_type ?? 'INCLUDE');
        }
      } catch {
        toast.error('Could not load your location settings');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.put('/locations/defaults', {
        display: displaySelection,
        display_worldwide: displayWorldwide,
        display_rule_type: displayRule,
        shipping: shippingSelection,
        shipping_worldwide: shippingWorldwide,
        shipping_rule_type: shippingRule,
      });
      toast.success('Location settings saved');
    } catch {
      toast.error('Could not save location settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-sm text-slate-500">Loading location settings…</div>;

  return (
    <div className="mx-auto max-w-5xl p-6">
      <h1 className="text-2xl font-black text-slate-900">Location control</h1>
      <p className="mt-1 text-sm text-slate-600">Choose where your storefront is visible and where you ship. Set both to worldwide to sell globally.</p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <SearchableCascadingLocationSelector
          mode="display"
          initialValue={displaySelection}
          worldwide={displayWorldwide}
          ruleType={displayRule}
          onChange={(sel, ww, rule) => {
            setDisplaySelection(sel);
            setDisplayWorldwide(ww);
            setDisplayRule(rule);
          }}
        />

        <SearchableCascadingLocationSelector
          mode="shipping"
          initialValue={shippingSelection}
          worldwide={shippingWorldwide}
          ruleType={shippingRule}
          onChange={(sel, ww, rule) => {
            setShippingSelection(sel);
            setShippingWorldwide(ww);
            setShippingRule(rule);
          }}
        />
      </div>

      <div className="mt-8 flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-primary-700 px-8 py-3 text-xs font-bold text-white transition hover:bg-primary-900 disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Location Settings'}
        </button>
      </div>
    </div>
  );
}
