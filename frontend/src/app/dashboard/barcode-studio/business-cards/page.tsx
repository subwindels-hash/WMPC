'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';
import PreviewPane from '@/components/barcodeStudio/PreviewPane';
import api from '@/lib/api';

type Card = {
  fullName: string;
  title?: string;
  company?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  note?: string;
};

type CardResult = {
  format: 'PDF' | 'PNG';
  content: string;
  widthMm: number;
  heightMm: number;
  vcard: string;
};

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please try again.';
};

const TEMPLATES = [
  { id: 'classic', label: 'Classic', accent: '#1a4f8b' },
  { id: 'minimal', label: 'Minimal', accent: '#334155' },
  { id: 'bold', label: 'Bold', accent: '#b45309' },
];

function BusinessCards() {
  const [card, setCard] = useState<Card>({
    fullName: '',
    title: '',
    company: '',
    phone: '',
    email: '',
    website: '',
    address: '',
  });
  const [style, setStyle] = useState('classic');
  const [format, setFormat] = useState<'PDF' | 'PNG'>('PDF');
  const [result, setResult] = useState<CardResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const set = (k: keyof Card) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setCard((c) => ({ ...c, [k]: e.target.value }));

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/barcode-studio/business-cards/render', { card, format });
      setResult(res.data.data as CardResult);
    } catch (e) {
      setResult(null);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const loadVendorDefaults = async () => {
    setNote('Loading your profile…');
    try {
      const res = await api.get('/barcode-studio/profile');
      const profile = res?.data?.data as { fullName?: string; email?: string; phone?: string; company?: string | null; storefrontPath?: string | null };
      setCard((c) => ({
        ...c,
        fullName: c.fullName || profile.fullName || '',
        email: c.email || profile.email || '',
        phone: c.phone || profile.phone || '',
        company: c.company || profile.company || '',
        website: c.website || profile.storefrontPath || '',
      }));
      setNote('Profile details applied — edit anything before generating.');
    } catch {
      setNote('Could not load your profile — fill the card in manually.');
    }
  };

  return (
    <StudioShell
      title="QR Business Card Generator"
      subtitle="A print-ready 85 × 55 mm card whose QR code encodes a vCard 4.0 contact — scanning it saves your details directly to a phone. Vendors can link their verified WMPC storefront."
    >
      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
          <div className="grid gap-3">
            <label className="block text-xs font-medium text-neutral-600">Full name *
              <input value={card.fullName} onChange={set('fullName')} required
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" placeholder="Ada Okonkwo" />
            </label>
            <label className="block text-xs font-medium text-neutral-600">Job title
              <input value={card.title ?? ''} onChange={set('title')}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" placeholder="Head of Operations" />
            </label>
            <label className="block text-xs font-medium text-neutral-600">Company
              <input value={card.company ?? ''} onChange={set('company')}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" placeholder="Acme Ventures Ltd" />
            </label>
            <label className="block text-xs font-medium text-neutral-600">Phone
              <input value={card.phone ?? ''} onChange={set('phone')} type="tel"
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" placeholder="+234 801 234 5678" />
            </label>
            <label className="block text-xs font-medium text-neutral-600">E-mail
              <input value={card.email ?? ''} onChange={set('email')} type="email"
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" placeholder="ada@example.com" />
            </label>
            <label className="block text-xs font-medium text-neutral-600">Website
              <input value={card.website ?? ''} onChange={set('website')}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" placeholder="https://example.com" />
            </label>
            <label className="block text-xs font-medium text-neutral-600">Address
              <input value={card.address ?? ''} onChange={set('address')}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" placeholder="14 Admiralty Way, Lekki, Lagos" />
            </label>
          </div>

          <div className="flex gap-2">
            {TEMPLATES.map((t) => (
              <button key={t.id} type="button" onClick={() => setStyle(t.id)}
                className={`flex-1 rounded-md px-3 py-2 text-sm ${style === t.id ? 'text-white' : 'border border-neutral-300 text-neutral-700'}`}
                style={style === t.id ? { backgroundColor: t.accent } : undefined}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-end gap-3">
            <label className="text-xs font-medium text-neutral-600">Output
              <select value={format} onChange={(e) => setFormat(e.target.value as 'PDF' | 'PNG')}
                className="mt-1 block w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm">
                <option value="PDF">PDF</option>
                <option value="PNG">PNG (300 dpi)</option>
              </select>
            </label>
            <button type="button" onClick={() => { void generate(); }} disabled={busy || !card.fullName.trim()}
              className="flex-1 rounded-md bg-[#1a4f8b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16406f] disabled:opacity-50">
              {busy ? 'Rendering…' : 'Create card'}
            </button>
          </div>

          <button type="button" onClick={() => { void loadVendorDefaults(); }}
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-50">
            Fill from my vendor profile
          </button>
          {note ? <p className="text-xs text-neutral-500">{note}</p> : null}

          {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
        </div>

        <div className="space-y-4">
          {result ? (
            <>
              <PreviewPane
                format={result.format}
                content={result.content}
                fileName={`business-card-${card.fullName.replace(/\s+/g, '-').toLowerCase() || 'card'}`}
                caption={`${result.widthMm} × ${result.heightMm} mm · QR encodes a vCard 4.0 contact`}
              />
              <details className="rounded-lg border border-neutral-200 bg-white p-3 text-sm">
                <summary className="cursor-pointer font-medium text-neutral-700">vCard payload encoded in the QR</summary>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded bg-neutral-50 p-2 text-xs text-neutral-600">{result.vcard}</pre>
              </details>
            </>
          ) : (
            <div className="flex min-h-[260px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
              Fill in your details and press Create card.
            </div>
          )}
        </div>
      </div>
    </StudioShell>
  );
}

export default function BusinessCardsPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY']}>
      <DashboardLayout>
        <BusinessCards />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
