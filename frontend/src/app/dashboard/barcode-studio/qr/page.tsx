'use client';

import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';
import PreviewPane from '@/components/barcodeStudio/PreviewPane';
import api from '@/lib/api';

type PayloadType = 'URL' | 'TEXT' | 'VCARD' | 'MECARD' | 'EMAIL' | 'PHONE' | 'SMS' | 'WIFI' | 'PRODUCT' | 'ORDER' | 'PAYMENT_REF';

type QrResult = {
  payloadType: PayloadType;
  payload: string;
  format: 'PNG' | 'SVG';
  content: string;
  widthPx: number;
  heightPx: number;
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H';
};

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please try again.';
};

const PAYLOAD_OPTIONS: Array<{ id: PayloadType; label: string }> = [
  { id: 'URL', label: 'Website URL' },
  { id: 'TEXT', label: 'Plain text' },
  { id: 'VCARD', label: 'vCard contact' },
  { id: 'MECARD', label: 'MeCard contact' },
  { id: 'EMAIL', label: 'E-mail' },
  { id: 'PHONE', label: 'Phone number' },
  { id: 'SMS', label: 'SMS message' },
  { id: 'WIFI', label: 'Wi-Fi credentials' },
  { id: 'PRODUCT', label: 'WMPC product link' },
  { id: 'ORDER', label: 'Order tracking link' },
  { id: 'PAYMENT_REF', label: 'Payment / invoice reference' },
];

function field(label: string, key: string, value: string, set: (k: string, v: string) => void, opts: { type?: string; placeholder?: string; required?: boolean } = {}) {
  return (
    <label key={key} className="block text-xs font-medium text-neutral-600">
      {label}{opts.required ? <span className="text-red-600"> *</span> : null}
      <input
        type={opts.type ?? 'text'}
        value={value}
        placeholder={opts.placeholder}
        onChange={(e) => set(key, e.target.value)}
        className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
      />
    </label>
  );
}

function QrGenerator() {
  const [payloadType, setPayloadType] = useState<PayloadType>('URL');
  const [fields, setFields] = useState<Record<string, string>>({ url: 'https://example.com', text: '', ssid: '', password: '', recipient: '', fullName: '', company: '', title: '', phone: '', email: '', website: '', address: '', subject: '', message: '', productPath: '/products/1', orderNumber: '' });
  const [ecLevel, setEcLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [width, setWidth] = useState(320);
  const [margin, setMargin] = useState(2);
  const [dark, setDark] = useState('#000000');
  const [light, setLight] = useState('#ffffff');
  const [format, setFormat] = useState<'PNG' | 'SVG'>('PNG');
  const [result, setResult] = useState<QrResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k: string, v: string) => setFields((f) => ({ ...f, [k]: v }));

  const body = useMemo(() => {
    const base: Record<string, unknown> = { payloadType, options: { errorCorrectionLevel: ecLevel, width, margin, foreground: dark, background: light } };
    const keep = (keys: string[]) => { for (const k of keys) if (fields[k]) base[k] = fields[k]; };
    switch (payloadType) {
      case 'URL': keep(['url']); break;
      case 'TEXT': keep(['text']); break;
      case 'VCARD': keep(['fullName', 'organisation', 'title', 'phone', 'email', 'website', 'address', 'note']); break;
      case 'MECARD': keep(['fullName', 'phone', 'email', 'website', 'address']); break;
      case 'EMAIL': keep(['recipient', 'subject', 'message']); break;
      case 'PHONE': keep(['recipient']); break;
      case 'SMS': keep(['recipient', 'message']); break;
      case 'WIFI': keep(['ssid', 'password']); base.encryption = 'WPA'; break;
      case 'PRODUCT': keep(['productPath']); break;
      case 'ORDER': keep(['orderNumber']); break;
      case 'PAYMENT_REF': keep(['orderNumber']); base.text = fields.orderNumber; break;
    }
    return base;
  }, [payloadType, fields, ecLevel, width, margin, dark, light]);

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/barcode-studio/qr/generate', { ...body, format });
      setResult(res.data.data as QrResult);
    } catch (e) {
      setResult(null);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  // Auto-generate on first mount so the page is never empty.
  useEffect(() => { void generate(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <StudioShell
      title="QR Code Generator"
      subtitle="Structured payloads (vCard, Wi-Fi, mailto, SMS, WMPC product and order links) are built and validated on the server; scannability is proven by round-trip decode tests."
    >
      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
          <div>
            <label htmlFor="qr-type" className="mb-1 block text-sm font-medium text-neutral-700">Content type</label>
            <select id="qr-type" value={payloadType} onChange={(e) => setPayloadType(e.target.value as PayloadType)}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm">
              {PAYLOAD_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>

          <div className="grid gap-3">
            {payloadType === 'URL' && field('URL', 'url', fields.url, set, { required: true, placeholder: 'https://…' })}
            {payloadType === 'TEXT' && field('Text', 'text', fields.text, set, { required: true })}
            {payloadType === 'VCARD' && (
              <>
                {field('Full name', 'fullName', fields.fullName, set, { required: true })}
                {field('Company', 'company', fields.company, set)}
                {field('Job title', 'title', fields.title, set)}
                {field('Phone', 'phone', fields.phone, set)}
                {field('E-mail', 'email', fields.email, set)}
                {field('Website', 'website', fields.website, set)}
                {field('Address', 'address', fields.address, set)}
              </>
            )}
            {payloadType === 'MECARD' && (
              <>
                {field('Full name', 'fullName', fields.fullName, set, { required: true })}
                {field('Phone', 'phone', fields.phone, set)}
                {field('E-mail', 'email', fields.email, set)}
                {field('Website', 'website', fields.website, set)}
              </>
            )}
            {payloadType === 'EMAIL' && (
              <>
                {field('To', 'recipient', fields.recipient, set, { required: true, type: 'email' })}
                {field('Subject', 'subject', fields.subject, set)}
                {field('Body', 'message', fields.message, set)}
              </>
            )}
            {(payloadType === 'PHONE' || payloadType === 'SMS') && (
              <>
                {field('Number', 'recipient', fields.recipient, set, { required: true, type: 'tel' })}
                {payloadType === 'SMS' && field('Message', 'message', fields.message, set)}
              </>
            )}
            {payloadType === 'WIFI' && (
              <>
                {field('Network name (SSID)', 'ssid', fields.ssid, set, { required: true })}
                {field('Password', 'password', fields.password, set, { required: true })}
              </>
            )}
            {payloadType === 'PRODUCT' && field('Product path', 'productPath', fields.productPath, set, { required: true, placeholder: '/products/123' })}
            {payloadType === 'ORDER' && field('Order number', 'orderNumber', fields.orderNumber, set, { required: true, placeholder: 'WMPC-20260803-0001' })}
            {payloadType === 'PAYMENT_REF' && field('Reference', 'orderNumber', fields.orderNumber, set, { required: true })}
          </div>

          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-2 text-sm font-medium text-neutral-700">Design</legend>
            <label className="text-xs text-neutral-600">Error correction
              <select value={ecLevel} onChange={(e) => setEcLevel(e.target.value as typeof ecLevel)}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm">
                <option value="L">L (7%)</option>
                <option value="M">M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30%)</option>
              </select>
            </label>
            <label className="text-xs text-neutral-600">Size (px)
              <input type="number" min={64} max={2048} value={width} onChange={(e) => setWidth(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm" />
            </label>
            <label className="text-xs text-neutral-600">Quiet zone
              <input type="number" min={0} max={16} value={margin} onChange={(e) => setMargin(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm" />
            </label>
            <label className="text-xs text-neutral-600">Format
              <select value={format} onChange={(e) => setFormat(e.target.value as 'PNG' | 'SVG')}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm">
                <option value="PNG">PNG</option>
                <option value="SVG">SVG</option>
              </select>
            </label>
            <label className="text-xs text-neutral-600">Foreground
              <input type="color" value={dark} onChange={(e) => setDark(e.target.value)}
                className="mt-1 h-8 w-full cursor-pointer rounded border border-neutral-300" />
            </label>
            <label className="text-xs text-neutral-600">Background
              <input type="color" value={light} onChange={(e) => setLight(e.target.value)}
                className="mt-1 h-8 w-full cursor-pointer rounded border border-neutral-300" />
            </label>
          </fieldset>

          <button type="button" onClick={() => { void generate(); }} disabled={busy}
            className="w-full rounded-md bg-[#1a4f8b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16406f] disabled:opacity-50">
            {busy ? 'Generating…' : 'Generate QR code'}
          </button>

          {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
        </div>

        <div className="space-y-4">
          {result ? (
            <>
              <PreviewPane
                format={result.format}
                content={result.content}
                fileName={`qr-${result.payloadType.toLowerCase()}`}
                caption={`Payload type: ${result.payloadType} · EC level ${result.errorCorrectionLevel} · ${result.payload.length} characters`}
                widthPx={result.widthPx}
                heightPx={result.heightPx}
              />
              <details className="rounded-lg border border-neutral-200 bg-white p-3 text-sm">
                <summary className="cursor-pointer font-medium text-neutral-700">Encoded payload</summary>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded bg-neutral-50 p-2 text-xs text-neutral-600">{result.payload}</pre>
              </details>
            </>
          ) : (
            <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
              Fill in the fields and press Generate.
            </div>
          )}
        </div>
      </div>
    </StudioShell>
  );
}

export default function QrGeneratorPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY']}>
      <DashboardLayout>
        <QrGenerator />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
