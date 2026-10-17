'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';

/**
 * Session 13 — SEO Intelligence + Security Configuration Center (Step 128).
 * Security controls (headers/WAF/MFA/rotation/maintenance) via the
 * /seo-intelligence/security-config API (SUPER_ADMIN writes, audited), plus
 * product SEO health query + sitemap URL listing.
 */
export default function SeoIntelligencePage() {
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [seoConfig, setSeoConfig] = useState<Record<string, unknown>>({});
  const [key, setKey] = useState('waf_enabled');
  const [value, setValue] = useState('');
  const [seo, setSeo] = useState<any>(null);
  const [productId, setProductId] = useState('1');
  const [sitemapCount, setSitemapCount] = useState<number | null>(null);

  async function loadConfig() {
    const res = await api.get('/seo-intelligence/security-config').catch(() => null);
    if (res?.data?.data) setConfig(res.data.data);
  }
  async function loadSeoConfig() {
    const res = await api.get('/seo-intelligence/settings').catch(() => null);
    if (res?.data?.data) setSeoConfig(res.data.data);
  }
  async function loadSitemap() {
    const res = await api.get('/seo-intelligence/sitemap', { params: { baseUrl: 'https://www.windelslife.com' } }).catch(() => null);
    if (res?.data?.data) setSitemapCount(res.data.data.count);
  }
  useEffect(() => { loadConfig(); loadSeoConfig(); loadSitemap(); }, []);

  async function updateSeoSetting(settingKey: string, settingValue: unknown) {
    try {
      const valueToSave = settingKey === 'keywords' && typeof settingValue === 'string' ? settingValue.split(',').map(item => item.trim()).filter(Boolean) : settingValue;
      await api.put('/seo-intelligence/settings', { key: settingKey, value: valueToSave });
      toast.success(`${settingKey} updated`); await loadSeoConfig();
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'SEO update failed'); }
  }

  async function update() {
    try {
      const parsed = value === 'true' ? true : value === 'false' ? false : Number(value);
      await api.put('/seo-intelligence/security-config', { key, value: parsed });
      toast.success(`${key} updated`);
      loadConfig();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Update failed');
    }
  }

  async function loadSeo() {
    const res = await api.get(`/seo-intelligence/products/${Number(productId)}`).catch(() => null);
    if (res?.data?.data) setSeo(res.data.data);
  }

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">SEO Intelligence & Security Configuration</h1>
          <p className="text-sm text-gray-500">Manage production search metadata for https://www.windelslife.com, product SEO health, sitemap and security controls.</p>

          <Card title="Website SEO settings">
            <div className="grid gap-4 md:grid-cols-2">
              {Object.entries(seoConfig).map(([settingKey, settingValue]) => <label key={settingKey} className="text-xs font-semibold text-gray-700">{settingKey.replaceAll('_', ' ')}
                {typeof settingValue === 'boolean' ? <select value={String(settingValue)} onChange={event => setSeoConfig(current => ({ ...current, [settingKey]: event.target.value === 'true' }))} className="mt-1 w-full rounded-lg border p-2 text-sm"><option value="true">Enabled</option><option value="false">Disabled</option></select> : <input value={Array.isArray(settingValue) ? settingValue.join(', ') : String(settingValue ?? '')} onChange={event => setSeoConfig(current => ({ ...current, [settingKey]: event.target.value }))} className="mt-1 w-full rounded-lg border p-2 text-sm"/>}
                <button onClick={() => updateSeoSetting(settingKey, seoConfig[settingKey])} className="mt-1 text-[10px] font-bold text-primary-700">Save setting</button>
              </label>)}
            </div>
            <p className="mt-3 text-xs text-gray-500">Sitemap: https://www.windelslife.com/sitemap.xml · Robots: https://www.windelslife.com/robots.txt · URLs indexed: {sitemapCount ?? '—'}</p>
          </Card>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card title="Security Configuration Center">
              <div className="space-y-2">
                {Object.entries(config).map(([k, v]) => (
                  <div key={k} className="flex justify-between text-sm border-b border-gray-50 pb-1">
                    <span className="font-medium text-gray-700">{k}</span>
                    <span className="text-gray-500">{String(v)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Input label="Key" value={key} onChange={(e: any) => setKey(e.target.value)} />
                <Input label="Value (true/false/number)" value={value} onChange={(e: any) => setValue(e.target.value)} />
              </div>
              <div className="mt-2"><Button size="sm" onClick={update}>Update (audited)</Button></div>
            </Card>

            <Card title="Product SEO intelligence">
              <div className="grid grid-cols-2 gap-2">
                <Input label="Product ID" value={productId} onChange={(e: any) => setProductId(e.target.value)} />
                <div className="flex items-end"><Button size="sm" onClick={loadSeo}>Analyze</Button></div>
              </div>
              {seo && (
                <div className="mt-3 space-y-1 text-sm">
                  <p><span className="font-medium">Title:</span> {seo.title}</p>
                  <p><span className="font-medium">Description:</span> {seo.description}</p>
                  <p><span className="font-medium">Health:</span> {seo.health?.score ?? 0}/100</p>
                  <p className="text-xs text-gray-500">Sitemap URLs: {sitemapCount ?? '—'}</p>
                </div>
              )}
            </Card>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
