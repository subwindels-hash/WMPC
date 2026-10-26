'use client';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
const FAQS = [
  ['Is WMPC a hospital or pharmacy?', 'No. WMPC is a marketplace. Medicines are supplied by independently licensed pharmacies and care is delivered by independently licensed professionals; WMPC verifies credentials and operates the platform.'],
  ['Can I buy prescription medicine without a prescription?', 'No. A valid prescription and a licensed pharmacist\'s review are required, enforced by the server at checkout — not just hidden in the interface.'],
  ['Are virtual consultations available everywhere?', 'No. Telehealth is a separately regulated capability. It is offered only where the country policy and platform flags explicitly enable it; otherwise you will see an explanation instead of a booking form.'],
  ['Does WMPC accept my insurance or HMO?', 'Only integrations actually configured with an insurer are listed on the Benefits page. If none is listed, WMPC cannot bill your insurer — pay the provider and use your itemised receipt for reimbursement where your policy allows.'],
  ['Is the Health Assistant a doctor?', 'No. It gives general health education and navigation help, refuses to diagnose or prescribe, and escalates emergencies to local emergency numbers and professional care.'],
  ['How are providers verified?', 'Providers apply, submit licences and credentials, and undergo WMPC admin review. Verification level (documents reviewed vs regulator-checked) is shown honestly on each profile.'],
  ['How is my health information protected?', 'Health documents are encrypted at rest, access is permission-gated and audit-logged, consent is recorded per purpose, and retention rules delete records when their retention expires.'],
  ['What if a service is unavailable in my country?', 'The page will say so and why. WMPC enables regulated services country-by-country only after licensing and operational requirements are satisfied.'],
];
export default function HealthFaqPage() {
  return (
    <PublicFeaturePage path="/health/faq" eyebrow="WMPC Health" title="WMPC Health FAQ" description="Straight answers about medicines, consultations, insurance, privacy and availability.">
      <div className="space-y-3">{FAQS.map(([q, a]) => (<section key={q} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-sm font-bold">{q}</h2><p className="mt-1 text-xs leading-5 text-slate-600">{a}</p></section>))}</div>
    </PublicFeaturePage>
  );
}
