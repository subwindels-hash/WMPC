import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';

export const metadata: Metadata = {
  title: 'Sell on WMPC — Reach Global Buyers',
  description: 'Open your WMPC store: global reach, professional storefront themes, escrow-backed payouts and seller analytics.',
  alternates: { canonical: '/sell' },
};

export default function Page() {
  return (
    <ProfessionalPageShell eyebrow="Sell on WMPC" title="Your store, open to the world" intro="Build your business with products, services and digital goods on WMPC — professional storefront themes, seller tools and opportunities to reach local and international buyers."
      path="/sell"
      sections={[
        { heading: 'Why sell here', body: <><p>🎨 Professional storefronts in every WMPC theme · 🔒 Payout settings and settlement tracking in your seller account · 📈 Analytics, promotions, flash sales and live shopping · 🌍 Local and international buyers in one marketplace.</p></> },
        { heading: 'How it works', body: <><p>1. Create your free account. 2. Verify your identity and open your store. 3. List products (bulk upload supported). 4. Ship with tracked partners. 5. Review settlement requirements, delivery confirmation and applicable payout terms.</p></> },
      ]}>
      <section className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
        <h2 className="text-base font-extrabold">Ready to start selling?</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">Register your business, complete the required checks and configure payout preferences securely in your seller account.</p>
        <div className="mt-4 flex justify-center gap-2">
          <a href="/vendor/register" className="rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-bold text-white">Create seller account</a>
          <a href="/vendor" className="rounded-lg bg-slate-100 px-5 py-2.5 text-sm font-bold text-slate-800">Vendor hub</a>
        </div>
      </section>
    </ProfessionalPageShell>
  );
}
