'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';

const SECTIONS = [
  { href: '/pharmacy', icon: '💊', title: 'Pharmacy & medicines', text: 'Order OTC and prescription medicines from verified pharmacies. Prescription items are pharmacist-reviewed before checkout completes.' },
  { href: '/health/consultations', icon: '🩺', title: 'Consultations & appointments', text: 'Book in-person or virtual visits with verified doctors, clinics and pharmacists — virtual only where telehealth is enabled.' },
  { href: '/pharmacy/providers', icon: '✅', title: 'Verified providers', text: 'Pharmacies, clinics, doctors and pharmacists whose licences WMPC has actually reviewed.' },
  { href: '/health/wellness', icon: '🌿', title: 'Wellness programmes', text: 'Coaching, nutrition, screening and activity programmes run by verified providers.' },
  { href: '/health/benefits', icon: '🛡️', title: 'Benefits & insurance', text: 'Honest information about cover, what WMPC can and cannot bill to insurers today, and how reimbursement works.' },
  { href: '/health/education', icon: '📚', title: 'Health education', text: 'Short general-information articles for patients, each with clear guidance on when to seek professional care.' },
  { href: '/health/assistant', icon: '🤖', title: 'WMPC Health Assistant', text: 'Health education and navigation help. It never diagnoses, prescribes, or replaces a professional — and escalates emergencies.' },
  { href: '/pharmacy/prescriptions', icon: '📄', title: 'My prescriptions', text: 'Submit prescriptions, follow pharmacist review, and control consent for your health records.' },
  { href: '/pharmacy/apply', icon: '🏥', title: 'Provide care on WMPC', text: 'Licensed providers apply, submit credentials and are verified before offering services.' },
];

export default function HealthHomePage() {
  const [availability, setAvailability] = useState<string | null>(null);
  useEffect(() => {
    api.get('/pharmacy').then((r) => {
      const rows = r.data?.data?.availability ?? r.data?.availability ?? [];
      const active = Array.isArray(rows) ? rows.filter((x: { status?: string }) => x.status === 'ACTIVE').length : 0;
      setAvailability(active ? `Healthcare services are currently enabled in ${active} countr${active === 1 ? 'y' : 'ies'}. Availability is checked again for your country on each service page.` : 'Healthcare trading is not enabled in any country yet. You can still browse education, learn how verification works, and providers can apply — regulated services switch on country-by-country after licensing.');
    }).catch(() => setAvailability(null));
  }, []);
  return (
    <PublicFeaturePage path="/health" eyebrow="WMPC Health" title="WMPC Health" description="Medicines, verified providers, consultations, wellness, benefits information and health education in one place. WMPC is a marketplace — care is delivered by independently licensed providers.">
      {availability && <p className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-5 text-slate-700">{availability}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map((s) => (
          <Link key={s.href} href={s.href} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-primary-300 hover:shadow">
            <span className="text-2xl" aria-hidden>{s.icon}</span>
            <h2 className="mt-2 text-sm font-bold text-slate-900">{s.title}</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">{s.text}</p>
          </Link>
        ))}
      </div>
      <section className="rounded-2xl border border-red-200 bg-red-50 p-5 text-xs leading-5 text-red-900">
        <strong>Emergency?</strong> WMPC Health is not an emergency service. Call your local emergency number (Nigeria 112 · UK 999 · US 911) or go to the nearest hospital immediately.
      </section>
      <nav className="flex flex-wrap gap-2">
        {[['/health/how-it-works', 'How WMPC Health works'], ['/health/faq', 'Health FAQ'], ['/pharmacy/support', 'Report a safety concern']].map(([href, label]) => (
          <Link key={href} href={href} className="rounded-lg bg-white px-4 py-2 text-[11px] font-bold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100">{label}</Link>
        ))}
      </nav>
    </PublicFeaturePage>
  );
}
