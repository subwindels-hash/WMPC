'use client';

import { useState, useEffect } from 'react';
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
        const res = await fetch('/api/v1/locations/defaults', {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
          const data = await res.json();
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
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch('/api/v1/locations/defaults', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          display: displaySelection,
          display_worldwide: displayWorldwide,
          display_rule_type: displayRule,
          shipping: shippingSelection,
          shipping_worldwide: shippingWorldwide,
          shipping_rule_type: shippingRule,
        })
      });
      alert('Location settings saved successfully');
    } catch (e) {
      alert('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8">Loading location settings...</div>;

  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-8">Location Control</h1>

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
          className="px-8 py-3 bg-black text-white rounded-lg disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Location Settings'}
        </button>
      </div>
    </div>
  );
}
```