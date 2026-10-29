'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import LocationControlPanel from '@/components/store/LocationControlPanel';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { RootState } from '@/store';
import type { StoreSettingCategoryKey, VendorStoreSettings } from '@/types/store.types';
import { vendorLayout } from '@/lib/vendorTypes';
import Link from 'next/link';

// The 12 mandatory store-setting categories (spec §14) with human labels.
const CATEGORIES: Array<{ key: StoreSettingCategoryKey; label: string; icon: string }> = [
  { key: 'CUSTOM_DOMAIN', label: 'Custom Domain', icon: '🌐' },
  { key: 'GENERAL', label: 'General', icon: '⚙️' },
  { key: 'CHARGES', label: 'Charges', icon: '💲' },
  { key: 'PROFILE', label: 'Profile', icon: '🏢' },
  { key: 'EMAIL_PREFERENCES', label: 'Email Preferences', icon: '✉️' },
  { key: 'CURRENCY', label: 'Currency', icon: '💱' },
  { key: 'DELIVERY', label: 'Delivery & Location', icon: '📍' },
  { key: 'STORE_DESIGN', label: 'Store Design', icon: '🎨' },
  { key: 'SUPPORT_CHANNELS', label: 'Support Channels', icon: '🎧' },
  { key: 'LEGAL_PAGES', label: 'Legal Pages', icon: '📄' },
  { key: 'PAYOUT', label: 'Payout', icon: '🏦' },
  { key: 'PASSWORD', label: 'Password & Security', icon: '🔐' },
];

function VendorDashboard() {
  const { user } = useSelector((state: RootState) => state.auth);
  const [settings, setSettings] = useState<VendorStoreSettings | null>(null);
  const [active, setActive] = useState<StoreSettingCategoryKey>('GENERAL');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Record<string, unknown>>({});

  useEffect(() => {
    api
      .get('/store/settings')
      .then((res) => {
        const data = res.data?.data as VendorStoreSettings;
        setSettings(data);
        setDraft(data.categories[active] ?? {});
      })
      .catch(() => toast.error('Failed to load store settings'))
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // When switching category, load that category's current values into the draft.
  useEffect(() => {
    if (settings) setDraft(settings.categories[active] ?? {});
  }, [active, settings]);

  async function saveCategory(key: StoreSettingCategoryKey, value: Record<string, unknown>) {
    setSaving(true);
    try {
      const res = await api.put('/store/settings', { category: key, value });
      const data = res.data?.data as VendorStoreSettings;
      setSettings(data);
      toast.success(`${key} saved`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  async function saveActive() {
    await saveCategory(active, draft);
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded bg-gray-100 animate-pulse" />
        <div className="h-64 rounded-xl bg-gray-100 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Vendor dashboard</h1>
        <p className="text-sm text-gray-500">
          Store settings · {user?.vendorProfile?.vendorType ? `${user.vendorProfile.vendorType} vendor` : 'Vendor'} · 12 categories
        </p>
      </div>

      {/* Tools for this vendor's type: a service provider sees service tools, a food vendor sees the kitchen, and so on. */}
      <Card title={`${vendorLayout(user?.vendorProfile?.vendorType).label} tools`}>
        <p className="mb-3 text-sm text-gray-600">{vendorLayout(user?.vendorProfile?.vendorType).tagline}</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {vendorLayout(user?.vendorProfile?.vendorType).tools.map((tool) => (
            <Link key={tool.label} href={tool.href} className="rounded-lg border border-gray-200 p-3 hover:border-slate-400 hover:bg-[#E5E7EB]">
              <span className="block text-sm font-semibold text-gray-900">{tool.label}</span>
              <span className="mt-1 block text-xs text-gray-500">{tool.hint}</span>
            </Link>
          ))}
        </div>
      </Card>

      <Card title="Live Video Shopping Studio" subtitle="Broadcast live product showcases with camera, screen share, uploaded video, or RTMP encoder.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-gray-600">Go live immediately or schedule upcoming sessions, tag store products for instant checkout, and chat with shoppers in real time.</p>
          <Link href="/vendor/live" className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Open Live Studio →</Link>
        </div>
      </Card>

      <Card title="Visual Store & Page Builder" subtitle="Drag-and-drop storefront designer connected to your live WMPC catalogue.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-gray-600">
            Create responsive store homepages, landing pages, headers, footers and service showcases using live products, categories and customer reviews.
          </p>
          <Link href="/dashboard/store-builder" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            Open Store Builder →
          </Link>
        </div>
      </Card>

      <Card title="Affiliate Program" subtitle="Control product eligibility, default commissions, overrides and affiliate terms.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-gray-600">Enable your vendor program, choose eligible products, configure per-product commission overrides and review affiliate-attributed earnings.</p>
          <Link href="/vendor/affiliate" className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800">Manage affiliate program →</Link>
        </div>
      </Card>

      <div className="grid lg:grid-cols-4 gap-6">
        {/* Category navigation */}
        <aside className="lg:col-span-1">
          <Card title="Store settings">
            <nav className="space-y-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setActive(c.key)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                    active === c.key ? 'bg-[#E5E7EB] text-slate-800 font-medium' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span>{c.icon}</span>
                  {c.label}
                </button>
              ))}
            </nav>
          </Card>
        </aside>

        {/* Active category editor */}
        <div className="lg:col-span-3">
          {active === 'DELIVERY' && settings ? (
            <Card title="Delivery & Location Control" subtitle="Where you ship and where your products show">
              <LocationControlPanel
                value={settings.categories.DELIVERY}
                onSave={(next) => saveCategory('DELIVERY', next)}
              />
            </Card>
          ) : (
            <Card title={CATEGORIES.find((c) => c.key === active)?.label} subtitle={`Configure your ${active.toLowerCase().replace(/_/g, ' ')} settings`}>
              <DynamicSettingsForm
                value={draft}
                onChange={setDraft}
              />
              <div className="mt-6">
                <Button onClick={saveActive} isLoading={saving}>
                  Save {CATEGORIES.find((c) => c.key === active)?.label}
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Renders a generic key/value editor for whichever store-setting category is
 * active (except DELIVERY, which has the dedicated LocationControlPanel).
 * New fields added server-side appear automatically (additive JSON).
 */
function DynamicSettingsForm({
  value,
  onChange,
}: {
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const entries = Object.entries(value);
  if (entries.length === 0) {
    return <p className="text-sm text-gray-500">No configurable fields for this category yet.</p>;
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {entries.map(([key, val]) => {
        if (typeof val === 'boolean') {
          return (
            <div key={key} className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={val}
                  onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
                />
                <span className="font-medium text-gray-700">{prettify(key)}</span>
              </label>
            </div>
          );
        }
        if (Array.isArray(val)) {
          return (
            <div key={key} className="sm:col-span-2">
              <Input
                label={prettify(key)}
                value={val.join(', ')}
                onChange={(e: any) => onChange({ ...value, [key]: e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean) })}
              />
              <p className="text-xs text-gray-400 mt-1">Comma-separated</p>
            </div>
          );
        }
        return (
          <Input
            key={key}
            label={prettify(key)}
            type={typeof val === 'number' ? 'number' : 'text'}
            value={val === null || val === undefined ? '' : String(val)}
            onChange={(e: any) =>
              onChange({
                ...value,
                [key]: typeof val === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value,
              })
            }
          />
        );
      })}
    </div>
  );
}

function prettify(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

export default function VendorPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <VendorDashboard />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
