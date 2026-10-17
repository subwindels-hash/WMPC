import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';

export const metadata: Metadata = {
  title: 'Shipping & Delivery',
  description: 'WMPC shipping options, timelines, tracking and international delivery.',
  alternates: { canonical: '/shipping' },
};

export default function Page() {
  return (
    <ProfessionalPageShell eyebrow="Support" title="Shipping & delivery" intro="Vendors ship with tracked, insured partners across Nigeria and internationally. Exact options and prices for your basket are calculated at checkout."
      path="/shipping"
      sections={[
        { heading: 'Timelines', body: <p>Same-city delivery can arrive in 1–2 business days; nationwide in 2–5; international in 5–14 depending on destination and customs. The estimate on each product page and at checkout is the one that applies to your order.</p> },
        { heading: 'Tracking', body: <p>Every shipped order includes tracking. Follow it from <a className="font-semibold text-primary-700 underline" href="/track-order">Track Order</a> or, when signed in, from your orders list.</p> },
        { heading: 'Costs & customs', body: <p>Shipping is calculated by weight, size and destination zones. For international orders, import duties may apply and are shown or communicated before delivery where possible.</p> },
      ]}>

    </ProfessionalPageShell>
  );
}
