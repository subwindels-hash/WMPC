'use client';
import { useEffect, useState } from 'react';
import StorefrontLocationSelector from '@/components/storefront/LocationSelector';
import LocationSelector from '@/components/location/LocationSelector';

export default function LocalizationManager() {
  const [langs, setLangs] = useState<any[]>([]);
  const [currs, setCurrs] = useState<any[]>([]);
  const [fx, setFx] = useState<any>(null);
  const [fxAmount, setFxAmount] = useState('1000');

  useEffect(() => {
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/localization/languages`).then(r => r.json()).then(d => setLangs(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/localization/currencies`).then(r => r.json()).then(d => setCurrs(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/localization/fx/convert?amount=1000&from=NGN&to=USD`).then(r => r.json()).then(d => setFx(d.data)).catch(() => {});
  }, []);

  const convertFx = (e: React.FormEvent) => {
    e.preventDefault();
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/localization/fx/convert?amount=${encodeURIComponent(fxAmount)}&from=NGN&to=USD`)
      .then(r => r.json())
      .then(d => setFx(d.data))
      .catch(() => {});
  };

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-3">
        <div className="border rounded p-3"><h4 className="font-semibold text-sm">Languages — {langs.length} RTL</h4><div className="mt-2 space-y-1">{langs.map((l:any)=><div key={l.code} className="text-xs flex justify-between"><span>{l.code} — {l.name}</span><span>{l.is_rtl?'RTL':'LTR'}</span></div>)}{langs.length===0&&<div className="text-xs text-gray-500">en/fr/ar/ha/ig/yo etc. is_rtl flag. Pure isRtlLanguage(ar/he/fa...).</div>}</div></div>
        <div className="border rounded p-3"><h4 className="font-semibold text-sm">Currencies — {currs.length}</h4><div className="mt-2 space-y-1">{currs.map((c:any)=><div key={c.code} className="text-xs">{c.code} — {c.name} ({c.symbol})</div>)}{currs.length===0&&<div className="text-xs text-gray-500">NGN/USD/EUR/GBP/GHS/KES/ZAR etc.</div>}</div></div>
        <div className="border rounded p-3">
          <h4 className="font-semibold text-sm">FX Convert Live</h4>
          <form onSubmit={convertFx} className="mt-2 flex gap-1">
            <input type="number" className="border rounded px-2 py-1 text-xs w-24" value={fxAmount} onChange={e => setFxAmount(e.target.value)} />
            <button type="submit" className="bg-black text-white px-2 py-1 rounded text-xs">NGN → USD</button>
          </form>
          {fx?<div className="text-xs mt-2">{fx.amount} {fx.from} → {fx.converted} {fx.to} (rate {fx.rate})</div>:<div className="text-xs text-gray-500 mt-2">Convert 1000 NGN → USD via getFxRate live + fallback static NGN→USD 0.00062 USD→NGN 1600. Pure convertCurrency + formatCurrency Intl + upsertFxRate.</div>}
        </div>
      </div>
      <div className="border rounded p-4"><h4 className="font-semibold text-sm">Tax Jurisdictions + Holidays + Restrictions + Regional Pricing</h4><div className="text-xs text-gray-500 mt-2">TaxJurisdiction country_code/state_code/city/tax_type VAT/GST/SALES/DIGITAL/EXCISE/WITHHOLDING/CUSTOMS/IMPORT/EXPORT/rate/is_active unique → resolve via resolveTaxJurisdiction city&gt;state&gt;country. Holidays country/date/name unique → isHoliday. Restrictions country/restriction_type shipping/payment/product/login/is_blocked + isCountryBlocked. Regional pricing via ProductRegionPricing most-specific-match-wins city&gt;state&gt;country. ShippingZoneRate, Country/State/City reuse. Time zones, local payment methods via PlatformSetting, localization AI stub, unlimited languages + RTL, multi-currency, FX management, regional pricing/catalogs, tax jurisdictions, time zones, local holidays, country restrictions, intl shipping.</div></div>
      <div className="grid md:grid-cols-2 gap-3">
        <div className="border rounded p-4 space-y-2">
          <h4 className="font-semibold text-sm">Storefront Geo-IP Customer Location Selector</h4>
          <StorefrontLocationSelector />
        </div>
        <LocationSelector mode="display" onChange={() => {}} />
      </div>
    </div>
  );
}
