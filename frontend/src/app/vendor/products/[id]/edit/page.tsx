'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import VariationManager from '@/components/products/VariationManager';
import MediaManager from '@/components/products/MediaManager';
import InventoryPanel from '@/components/products/InventoryPanel';

export default function EditProductPage() {
  const params = useParams();
  const id = params.id as string;
  const [product, setProduct] = useState<any>(null);
  const [seo, setSeo] = useState<any>(null);
  const [approvalNote, setApprovalNote] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/unified-products/${id}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setProduct(d.data ?? d))
      .catch(() => {});
    fetch(`${apiUrl}/api/v1/catalog/seo/${id}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setSeo(d.data ?? d))
      .catch(() => {});
  }, [id]);

  const transition = async (to: string) => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    await fetch(`${apiUrl}/api/v1/catalog/approval/${id}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ toStatus: to, note: approvalNote }),
    });
    alert(`Transitioned to ${to}`);
  };

  if (!product) return <div className="p-6">Loading product {id}...</div>;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Edit: {product.name} — {product.product_type}</h1>
      <div className="text-xs text-gray-500">Status: {product.status} • Product Type: {product.product_type} • Stock: {product.stock}</div>

      <div className="border rounded p-4">
        <h3 className="font-semibold mb-3">Approval Workflow — Draft → Pending Review → Approved → Published → Featured → Archived / Rejected</h3>
        <div className="flex flex-wrap gap-2">
          {['PENDING_REVIEW','APPROVED','PUBLISHED','FEATURED','ARCHIVED','REJECTED','DRAFT','ACTIVE'].map(s => (
            <button key={s} onClick={() => transition(s)} className="text-xs border rounded px-3 py-1 hover:bg-black hover:text-white">{s}</button>
          ))}
        </div>
        <input className="mt-3 w-full border rounded p-2 text-sm" placeholder="Note for status history" value={approvalNote} onChange={e => setApprovalNote(e.target.value)} />
      </div>

      {seo && (
        <div className="border rounded p-4">
          <h3 className="font-semibold">SEO — auto-generated title/desc/slug/canonical + OG/Twitter + Product/Review/FAQ schema</h3>
          <div className="text-xs space-y-1 mt-2">
            <div><span className="font-medium">Title:</span> {seo.seo_title}</div>
            <div><span className="font-medium">Desc:</span> {seo.seo_description}</div>
            <div><span className="font-medium">Score:</span> {seo.seo_score}/100</div>
            <div><span className="font-medium">Keywords:</span> {(seo.meta_keywords ?? []).join(', ')}</div>
          </div>
        </div>
      )}

      <VariationManager productId={Number(id)} />
      <MediaManager productId={Number(id)} />
      <InventoryPanel />

      {product.service_extension && <div className="border rounded p-4"><h4 className="font-semibold">Service Extension — intake form + milestones</h4><pre className="text-xs bg-gray-50 p-2 rounded mt-2">{JSON.stringify(product.service_extension, null, 2)}</pre></div>}
      {product.course_extension && <div className="border rounded p-4"><h4 className="font-semibold">Course Extension — lessons + certificate template</h4><pre className="text-xs bg-gray-50 p-2 rounded mt-2">{JSON.stringify(product.course_extension, null, 2)}</pre></div>}
      {product.booking_extension && <div className="border rounded p-4"><h4 className="font-semibold">Booking Extension — availability + timezone + max per slot</h4><pre className="text-xs bg-gray-50 p-2 rounded mt-2">{JSON.stringify(product.booking_extension, null, 2)}</pre></div>}
      {product.membership_extension && <div className="border rounded p-4"><h4 className="font-semibold">Membership Extension — tier + benefits (reuses Step 11 billing + Step 157 tiering)</h4><pre className="text-xs bg-gray-50 p-2 rounded mt-2">{JSON.stringify(product.membership_extension, null, 2)}</pre></div>}
      {product.stream_extension && <div className="border rounded p-4"><h4 className="font-semibold">Stream Extension — streamId + DRM + replay_url (reuses Step 20 LiveStream)</h4><pre className="text-xs bg-gray-50 p-2 rounded mt-2">{JSON.stringify(product.stream_extension, null, 2)}</pre></div>}
      {product.community_extension && <div className="border rounded p-4"><h4 className="font-semibold">Community Extension — description + member_count + access_type PAID/FREE/INVITE</h4><pre className="text-xs bg-gray-50 p-2 rounded mt-2">{JSON.stringify(product.community_extension, null, 2)}</pre></div>}
    </div>
  );
}
