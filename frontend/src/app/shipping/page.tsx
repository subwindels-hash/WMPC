import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/shipping', buildMetadata({
  title: 'Shipping & Delivery — WMPC',
  description: 'WMPC shipping options, timelines, tracking and delivery within supported countries and internationally.',
  path: '/shipping',
  keywords: ['WMPC shipping', 'delivery times', 'track order', 'local delivery', 'international shipping'],
}));

const SHIPPING_FAQS = [
  { question: 'How long does delivery take?', answer: 'Same-city delivery can arrive in 1–2 business days; national delivery in 2–5 days; international orders in 5–14 business days depending on destination and customs processing.' },
  { question: 'Can I track my delivery?', answer: 'Yes. Every shipped order includes tracking information. Follow delivery status from the Track Order page or your orders list when signed in.' },
  { question: 'Who pays for shipping?', answer: 'Shipping costs are calculated by weight, size and destination zone and shown at checkout before you pay. Some vendors offer free shipping above a minimum order value.' },
  { question: 'Do you deliver internationally?', answer: 'International delivery is available from vendors who support it. Import duties may apply depending on destination country and are communicated before delivery where possible.' },
];

export default function Page() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Shipping & Delivery', url: '/shipping' }])} />
      <ProfessionalPageShell eyebrow="Support" title="Shipping & delivery" intro="Vendors ship with tracked delivery partners within supported countries and internationally. Exact options and prices for your basket are calculated at checkout."
        path="/shipping"
        sections={[
          { heading: 'Timelines', body: <p>Same-city delivery can arrive in 1–2 business days; nationwide in 2–5; international in 5–14 depending on destination and customs. The estimate on each product page and at checkout is the one that applies to your order.</p> },
          { heading: 'Tracking', body: <p>Every shipped order includes tracking. Follow it from <a className="font-semibold text-primary-700 underline" href="/track-order">Track Order</a> or, when signed in, from your orders list.</p> },
          { heading: 'Costs & customs', body: <p>Shipping is calculated by weight, size and destination zones. For international orders, import duties may apply and are shown or communicated before delivery where possible.</p> },
        ]}
      >
        <div className="mt-6">
          <FaqSection items={SHIPPING_FAQS} heading="Delivery questions" />
        </div>
      </ProfessionalPageShell>
    </>
  );
}
