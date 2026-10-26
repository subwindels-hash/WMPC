'use client';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
const STEPS = [
  ['1 · Find care or medicines', 'Browse verified pharmacies, clinics, doctors and pharmacists. A provider is listed only after WMPC reviews its licences; services are offered country-by-country where legally enabled.'],
  ['2 · Prescriptions stay pharmacist-gated', 'Prescription-only medicines need a valid prescription. Submit it under My prescriptions; the dispensing pharmacy\'s licensed pharmacist reviews it before checkout can complete. WMPC cannot bypass this.'],
  ['3 · Consent before sharing', 'Booking a service or processing a prescription asks for explicit consent to share the necessary information with that provider. You can review and withdraw consent from your account.'],
  ['4 · Book, pay, attend', 'Appointments are requested with the provider and confirmed by them; medicine orders follow normal WMPC checkout, payment and delivery with the prescription gate enforced server-side.'],
  ['5 · Records & safety', 'Health documents are encrypted, access is logged, and retention rules apply. Report suspected counterfeits or unsafe services any time — no account needed.'],
];
export default function HowItWorksPage() {
  return (
    <PublicFeaturePage path="/health/how-it-works" eyebrow="WMPC Health" title="How WMPC Health works" description="The exact workflow — including the gates that cannot be skipped.">
      <div className="space-y-3">
        {STEPS.map(([t, b]) => (<section key={t} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-sm font-bold">{t}</h2><p className="mt-1 text-xs leading-5 text-slate-600">{b}</p></section>))}
        <nav className="flex flex-wrap gap-2">
          <Link href="/pharmacy" className="rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white">Open pharmacy</Link>
          <Link href="/health/consultations" className="rounded-lg bg-white px-4 py-2 text-[11px] font-bold text-slate-700 ring-1 ring-slate-300">Find consultations</Link>
          <Link href="/pharmacy/apply" className="rounded-lg bg-white px-4 py-2 text-[11px] font-bold text-slate-700 ring-1 ring-slate-300">Apply as a provider</Link>
        </nav>
      </div>
    </PublicFeaturePage>
  );
}
