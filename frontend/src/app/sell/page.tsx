import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/sell', buildMetadata({
  title: 'Sell on WMPC — Reach Global Buyers',
  description: 'Open your WMPC store: global reach, professional storefront themes, escrow-backed payouts and seller analytics.',
  path: '/sell',
  type: 'website',
  keywords: ['sell online globally', 'start business', 'WMPC vendor', 'become seller', 'open online store'],
}));

const SELL_FAQS = [
  { question: 'How much does it cost to open a store?', answer: 'Opening a WMPC store is free. Marketplace commission, payment processing and any paid features are transparent and displayed during seller onboarding.' },
  { question: 'What documents do I need to register?', answer: 'Requirements vary by region and business type. You will be asked for identity verification and, where applicable, business registration and bank/payout details during onboarding.' },
  { question: 'How do I get paid?', answer: 'Sellers receive payouts according to the settlement schedule configured for their store, after eligible escrow holds are released on delivery confirmation. Payout settings are managed in your seller account.' },
  { question: 'What can I sell?', answer: 'You can list physical products, services, digital goods, gift cards and event tickets on WMPC, subject to marketplace policies. Prohibited and restricted items are documented in Marketplace Policies.' },
];

export default function Page() {
  return (
    <>
      <JsonLd data={[
        { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Sell on WMPC', url: 'https://www.windelslife.com/sell', description: 'Open your WMPC store and reach local and international buyers.' },
        breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Sell on WMPC', url: '/sell' }]),
      ]} />
      <ProfessionalPageShell eyebrow="Sell on WMPC" title="Your store, open to the world" intro="Build your business with products, services and digital goods on WMPC — professional storefront themes, seller tools and opportunities to reach local and international buyers."
        path="/sell"
        sections={[
          { heading: 'Why sell here', body: <><p>🎨 Professional storefronts in every WMPC theme · 🔒 Payout settings and settlement tracking in your seller account · 📈 Analytics, promotions, flash sales and live shopping · 🌍 Local and international buyers in one marketplace.</p></> },
          { heading: 'How it works', body: <><p>1. Create your free account. 2. Verify your identity and open your store. 3. List products (bulk upload supported). 4. Ship with tracked partners. 5. Review settlement requirements, delivery confirmation and applicable payout terms.</p></> },
        ]}
      >
        <div className="mt-6">
          <FaqSection items={SELL_FAQS} heading="Seller questions" />
        </div>
        <section className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
          <h2 className="text-base font-extrabold">Ready to start selling?</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">Register your business, complete the required checks and configure payout preferences securely in your seller account.</p>
        </section>
      </ProfessionalPageShell>
    </>
  );
}
