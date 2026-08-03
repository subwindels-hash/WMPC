'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

interface LibraryItem {
  id: number;
  downloads_used: number;
  expires_at: string | null;
  license_key: string | null;
  digital_product: { id: number; product: { id: number; name: string }; max_downloads: number | null; content_type: string | null };
}

function Library() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [licenseKey, setLicenseKey] = useState('');
  const [verified, setVerified] = useState<string | null>(null);

  async function load() {
    const res = await api.get('/creator/library').catch(() => null);
    if (res?.data?.data) setItems(res.data.data);
  }
  useEffect(() => { load(); }, []);

  async function download(digitalProductId: number, name: string) {
    try {
      const res = await api.post(`/creator/library/${digitalProductId}/download`);
      const url = res.data?.data?.fileUrl;
      if (url) window.open(url, '_blank');
      toast.success(`Downloading ${name}`);
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Download failed');
    }
  }

  async function verifyLicense(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.post('/creator/licenses/verify', { key: licenseKey });
      setVerified(`Valid · product #${(res.data.data as { digital_product_id: number }).digital_product_id}`);
    } catch (err: any) {
      setVerified(err?.response?.data?.error?.message || 'Invalid license');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Digital library</h1>
        <p className="text-sm text-gray-500">Your purchased ebooks, videos, courses & downloads.</p>
      </div>

      {items.length === 0 ? (
        <Card><p className="text-sm text-gray-500">No digital purchases yet. Buy a digital product to see it here.</p></Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900">{item.digital_product.product.name}</p>
                  <p className="text-xs text-gray-500">
                    {item.digital_product.content_type || 'file'} · downloads: {item.downloads_used}{item.digital_product.max_downloads ? `/${item.digital_product.max_downloads}` : ''}
                    {item.expires_at ? ` · expires ${formatDate(item.expires_at)}` : ''}
                    {item.license_key ? ` · license: ${item.license_key}` : ''}
                  </p>
                </div>
                <Button size="sm" onClick={() => download(item.digital_product.id, item.digital_product.product.name)}>Download</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card title="Verify a license key">
        <form onSubmit={verifyLicense} className="flex gap-2">
          <Input placeholder="WMPC-XXXX-XXXX-XXXX-XXXX" value={licenseKey} onChange={(e: any) => setLicenseKey(e.target.value.toUpperCase())} />
          <Button type="submit">Verify</Button>
        </form>
        {verified && <p className="mt-2 text-sm text-gray-600">{verified}</p>}
      </Card>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout><Library /></DashboardLayout>
    </ProtectedRoute>
  );
}
