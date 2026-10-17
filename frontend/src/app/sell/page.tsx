import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';

export const metadata: Metadata = {
  title: 'Sell on WMPC — Reach Global Buyers',
  description: 'Open your WMPC store: global reach, professional storefront themes, escrow-backed payouts and seller analytics.',
  alternates: { canonical: '/sell' },
};

export default function Page() {
  return (
    <ProfessionalPageShell eyebrow="Sell on WMPC" title="Your store, open to the world" intro="Join thousands of verified vendors selling products, services and digital goods on WMPC — with professional storefront themes, escrow-backed payouts and buyers across Nigeria and worldwide."
      path="/sell"
      sections={[
        { heading: 'Why sell here', body: <><p>🎨 Professional storefronts in every WMPC theme · 🔒 Escrow-backed, on-time payouts to your wallet and bank · 📈 Analytics, promotions, flash sales and live shopping · 🌍 Local and international buyers in one marketplace.</p></> },
        { heading: 'How it works', body: <><p>1. Create your free account. 2. Verify your identity and open your store. 3. List products (bulk upload supported). 4. Ship with tracked partners. 5. Get paid when delivery is confirmed.</p></> },
      ]}>
      <section className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
        <h2 className="text-base font-extrabold">Ready to start selling?</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">Create your account in minutes — your wallet and seller payouts are created privately inside your account.</p>
        <div className="mt-4 flex justify-center gap-2">
          <a href="/register" className="rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-bold text-white">Create seller account</a>
          <a href="/vendor" className="rounded-lg bg-slate-100 px-5 py-2.5 text-sm font-bold text-slate-800">Vendor hub</a>
        </div>
      </section>
    </ProfessionalPageShell>
  );
}
