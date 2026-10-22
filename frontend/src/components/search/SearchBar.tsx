'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchAutocomplete } from '@/store/session3Slices';
import api from '@/lib/api';
import Link from 'next/link';

export default function SearchBar() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { suggestions, tags, vendors } = useSelector((state: RootState) => state.search);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (q.trim().length >= 2) {
      const t = setTimeout(() => dispatch(fetchAutocomplete(q) as never), 250);
      return () => clearTimeout(t);
    }
  }, [q, dispatch]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  // ---- AI voice search (Web Speech API) ----
  function toggleVoice() {
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      alert('Voice search is not supported in this browser');
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const recognition = new SR();
    recognition.lang = 'en-NG';
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const text = event.results[0][0].transcript;
      setQ(text);
      setListening(false);
      router.push(`/search?q=${encodeURIComponent(text)}&voice=1`);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  }

  // ---- AI image search (upload → similar products) ----
  async function onImageSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageBusy(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const res = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const matches = res.data.data.matches ?? [];
      if (matches.length > 0) {
        // Hand the server-computed visual matches to the results page
        // (Deep Batch 2: the page now renders them — previously dropped).
        try {
          sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches));
        } catch { /* storage unavailable — page shows the empty state hint */ }
        router.push(`/search?image=1&match=${matches[0].product.id}`);
      } else {
        alert('No similar products found. Try another photo.');
      }
    } catch {
      alert('Image search failed. Try another photo.');
    } finally {
      setImageBusy(false);
      e.target.value = '';
    }
  }

  return (
    <div className="relative w-full flex-1 max-w-xl" ref={boxRef}>
      <form onSubmit={submit} className="flex items-center gap-2 bg-gray-100 rounded-full px-4 py-2">
        <span className="text-gray-400">🔍</span>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Search products, services, providers and businesses…"
          className="flex-1 bg-transparent text-sm focus:outline-none"
        />
        <button type="button" onClick={toggleVoice} className={`text-sm ${listening ? 'text-rose-500 animate-pulse' : 'text-gray-400 hover:text-gray-600'}`} title="Voice search">
          🎤
        </button>
        <label className={`text-sm cursor-pointer ${imageBusy ? 'text-primary-500' : 'text-gray-400 hover:text-gray-600'}`} title="Search by image">
          📷
          <input type="file" accept="image/*" className="hidden" onChange={onImageSelected} disabled={imageBusy} />
        </label>
      </form>

      {open && q.trim().length >= 2 && (
        <div className="absolute top-full mt-2 w-full bg-white rounded-xl border border-gray-200 shadow-xl z-50 max-h-80 overflow-y-auto">
          {suggestions.map((s) => (
            <Link
              key={`${s.type}-${s.id ?? s.label}`}
              href={s.type === 'tag' ? `/search?q=${encodeURIComponent(s.label)}` : s.type === 'service' ? `/services/${s.id}` : `/products/${s.id}`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 p-3 hover:bg-gray-50 border-b border-gray-50 last:border-0"
            >
              {s.type === 'product' || s.type === 'service' ? (
                <>
                  <span className="text-lg">{s.type === 'service' ? '🛠️' : '🛍️'}</span>
                  <span className="text-sm">{s.label}</span>
                  <span className="text-[10px] font-bold uppercase text-slate-500">{s.type === 'service' ? 'Service' : 'Product'}</span>
                  {s.price && <span className="ml-auto text-xs text-gray-500">₦{Number(s.price).toLocaleString()}</span>}
                </>
              ) : (
                <>
                  <span className="text-lg">#</span>
                  <span className="text-sm text-primary-700">{s.label}</span>
                </>
              )}
            </Link>
          ))}
          {tags.map((t) => (
            <Link key={t.label} href={`/search?q=${encodeURIComponent(t.label)}`} onClick={() => setOpen(false)} className="flex items-center gap-3 p-3 hover:bg-gray-50 border-b border-gray-50 last:border-0">
              <span className="text-lg">#</span>
              <span className="text-sm text-primary-700">{t.label}</span>
            </Link>
          ))}
          {vendors.map((vendor) => (
            <Link key={`vendor-${vendor.id}`} href={vendor.store_url || `/stores/${vendor.id}`} onClick={() => setOpen(false)} className="flex items-center gap-3 border-b border-gray-50 p-3 hover:bg-gray-50 last:border-0">
              <span className="text-lg">🏪</span><span className="min-w-0 truncate text-sm">{vendor.label}</span><span className="text-[10px] font-bold uppercase text-slate-500">{vendor.vendor_type === 'SERVICE' ? 'Service provider' : 'Vendor'}{vendor.is_verified ? ' · Verified' : ''}</span>
            </Link>
          ))}
          {suggestions.length === 0 && tags.length === 0 && vendors.length === 0 && (
            <button onClick={submit} className="w-full text-left p-3 text-sm text-gray-600 hover:bg-gray-50">
              Search for “{q}” →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
