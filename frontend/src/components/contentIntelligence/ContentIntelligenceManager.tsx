'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 187 pure helpers (mirror of backend/src/services/contentIntelligence.service.ts)
function contentTypeByExtension(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) return 'IMAGE';
  if (['mp4', 'webm', 'mov', 'mkv', 'm3u8'].includes(ext)) return 'VIDEO';
  if (['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a'].includes(ext)) return 'AUDIO';
  return 'DOCUMENT';
}
function transcodeProgress(jobs: Array<{ status: string; progress: number }>) {
  const done = jobs.filter(j => j.status === 'DONE').length;
  const running = jobs.filter(j => j.status === 'RUNNING').length;
  const failed = jobs.filter(j => j.status === 'FAILED').length;
  const avg = jobs.length ? jobs.reduce((a, j) => a + (j.status === 'DONE' ? 100 : j.progress), 0) / jobs.length : 0;
  return { pct: Math.round(avg), running, done, failed };
}
function moderationFlag(text: string, banned: string[]) {
  const lower = text.toLowerCase();
  const terms = banned.filter(t => lower.includes(t.toLowerCase()));
  return { flagged: terms.length > 0, terms };
}

export default function ContentIntelligenceManager() {
  const [assets, setAssets] = useState<any[]>([]);
  const [tags, setTags] = useState<any[]>([]);
  const [url, setUrl] = useState('https://cdn.windels.app/media/product-hero.mp4');
  const [brand, setBrand] = useState('WINDELS Select');
  const [assetId, setAssetId] = useState('1');
  const [tag, setTag] = useState('product video');
  const [caption, setCaption] = useState('Buy now and get free delivery on premium headphones!');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/content-intelligence/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/content-intelligence/assets`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setAssets(d.data ?? [])).catch(() => {});
  }, []);

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('assets', { fileUrl: url, brand, copyrightOwner: 'WINDELS Group', license: 'WINDELS-CC-BY' });
    if (d) { setAssets([d, ...assets]); setMsg(`${d.asset_type} asset registered`); setTimeout(() => setMsg(''), 4000); }
  };

  const addTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('tags', { assetId: parseInt(assetId), tag, confidence: 88, tagger: 'ai' });
    if (d) { setTags([d, ...tags]); setMsg(`AI tag "${tag}" (88%)`); setTimeout(() => setMsg(''), 4000); }
  };

  const tp = transcodeProgress([{ status: 'DONE', progress: 100 }, { status: 'RUNNING', progress: 55 }, { status: 'QUEUED', progress: 0 }]);
  const mod = moderationFlag(caption, ['buy now', 'free delivery']);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Content Assets (DAM) — {assets.length}</h3>
          <form onSubmit={register} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={url} onChange={e => setUrl(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={brand} onChange={e => setBrand(e.target.value)} placeholder="brand" />
            <button className="bg-black text-white px-3 rounded">Register</button>
          </form>
          <div className="text-xs text-gray-500 mt-1">Detected type: <b>{contentTypeByExtension(url)}</b> (contentTypeByExtension)</div>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {assets.map((a: any) => (
              <div key={a.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{a.asset_type} — {a.file_url.split('/').pop()}</span><span className="text-gray-500">{a.brand ?? '—'} • {a.status}{a.copyright_owner ? ` • © ${a.copyright_owner}` : ''}</span></div>
            ))}
            {assets.length === 0 && <div className="text-gray-500">ContentAsset asset_type IMAGE|VIDEO|AUDIO|DOCUMENT/file_url/hash/brand/copyright_owner/license/status PROCESSING→READY. Reuses Step 151 DAM + Step 142 CMS — no second media stack. copyrightCheck flags unlicensed content.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">AI Tagging + Classification (asset {assetId})</h3>
          <form onSubmit={addTag} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={assetId} onChange={e => setAssetId(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={tag} onChange={e => setTag(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">AI Tag</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {tags.map((t: any) => <div key={t.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{t.tag}</span><span className="text-gray-500">{Number(t.confidence)}% • {t.tagger}</span></div>)}
            {tags.length === 0 && <div className="text-gray-500">ContentTag asset_id/tag/confidence/tagger ai|human — tagConfidence blends base + human agreement. ContentClassification OCR/speech/rules methods; classificationScore picks top.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Transcoding (transcodeProgress)</h4>
          <div className="mt-2 h-2 bg-gray-200 rounded overflow-hidden"><div className="h-full bg-indigo-500" style={{ width: `${tp.pct}%` }} /></div>
          <div className="text-xs mt-1"><b>{tp.pct}%</b> — {tp.done} done, {tp.running} running, {tp.failed} failed</div>
          <div className="text-gray-500 text-xs mt-1">TranscodeJob format mp4|webm|hls|mp3/resolution/status QUEUED→RUNNING→DONE|FAILED/progress — HLS ready for LiveStream Step 20 player reuse.</div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Content Moderation (moderationFlag)</h4>
          <div className="text-xs mt-2">Caption: &quot;{caption}&quot;</div>
          <div className={`text-xs mt-1 font-medium ${mod.flagged ? 'text-red-600' : 'text-green-600'}`}>{mod.flagged ? `⚠ flagged: ${mod.terms.join(', ')}` : '✓ clean'}</div>
          <div className="text-gray-500 text-xs mt-1">Reuses Step 74 moderation + AI classification — moderation is not a new subsystem.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Copyright & Brand Library</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>Brand asset library: {brand} — license WINDELS-CC-BY ✓ (copyrightCheck)</div>
            <div className="text-gray-500">CDN optimization + copyright tracking (owner/license fields); OCR/speech-to-text via AiModel Step 149; content classification feeds search Step 171 + CMS Step 142.</div>
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
