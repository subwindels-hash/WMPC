'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';

const SAMPLE = `name,price,stock,description,category,tags,image_url
Ankara Gown,15000,5,Beautiful dress,Fashion,red|cotton,https://example.com/a.jpg
Phone Case,2500,20,Slim fit,Accessories,plastic,
`;

function BulkUpload() {
  const [csv, setCsv] = useState('');
  const [result, setResult] = useState<{ created: number; failed: Array<{ error: string }>; parseErrors: Array<{ row: number; error: string }> } | null>(null);
  const [uploading, setUploading] = useState(false);

  async function upload() {
    if (!csv.trim()) {
      toast.error('Paste a CSV first');
      return;
    }
    setUploading(true);
    try {
      const res = await api.post('/products/bulk-csv', { csv });
      setResult(res.data.data);
      toast.success(`${res.data.data.created} product(s) created`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Bulk CSV product upload</h1>
        <p className="text-sm text-gray-500">Columns: name, price, stock, description, category, tags (pipe-separated), image_url.</p>
      </div>

      <Card title="CSV content">
        <textarea
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={12}
          placeholder={SAMPLE}
          className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs font-mono"
        />
        <div className="mt-3 flex gap-2">
          <Button onClick={upload} isLoading={uploading}>Upload & create</Button>
          <Button variant="secondary" onClick={() => setCsv(SAMPLE)}>Load sample</Button>
        </div>
      </Card>

      {result && (
        <Card title="Upload result">
          <p className="text-sm">
            <span className="font-semibold text-emerald-600">{result.created} created</span>
            {result.failed.length > 0 && <span className="text-rose-600"> · {result.failed.length} failed</span>}
          </p>
          {result.parseErrors.length > 0 && (
            <ul className="mt-2 text-xs text-amber-600 list-disc list-inside">
              {result.parseErrors.map((e, i) => (
                <li key={i}>Row {e.row}: {e.error}</li>
              ))}
            </ul>
          )}
          {result.failed.length > 0 && (
            <ul className="mt-2 text-xs text-rose-500 list-disc list-inside">
              {result.failed.map((f, i) => (
                <li key={i}>{f.error}</li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

export default function BulkUploadPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <BulkUpload />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
