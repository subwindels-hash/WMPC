import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
  description: 'Answers about ordering, payments, delivery, returns, selling and accounts on WMPC.',
  alternates: { canonical: '/faq' },
};

export default function Page() {
  return (
    <ProfessionalPageShell eyebrow="FAQ" title="Frequently asked questions" intro="Quick answers to the questions buyers and sellers ask most. Anything else — the Help Centre is one click away."
      path="/faq"
      sections={[
        { heading: 'How do I pay?', body: <p>Available payment methods are shown at checkout and depend on your order and region. Sign in to review your private payment details and transaction history.</p> },
        { heading: 'How long does delivery take?', body: <p>Delivery times depend on the vendor and destination and are shown at checkout. When tracking is available, follow it on the <a className="font-semibold text-primary-700 underline" href="/track-order">Track Order</a> page. See <a className="font-semibold text-primary-700 underline" href="/shipping">Shipping &amp; Delivery</a>.</p> },
        { heading: 'Can I return an item?', body: <p>Most items can be returned within the window shown on the product page. Start from your orders or read <a className="font-semibold text-primary-700 underline" href="/returns">Returns &amp; Refunds</a>.</p> },
        { heading: 'How do I sell on WMPC?', body: <p>Create a free account, open your store from <a className="font-semibold text-primary-700 underline" href="/sell">Sell on WMPC</a>, list products and get paid through escrow-backed payouts.</p> },
        { heading: 'Is my money safe?', body: <p>Payments are processed by licensed gateways, eligible orders are escrow-protected, and vendors are identity-verified. Learn more at <a className="font-semibold text-primary-700 underline" href="/trust-reputation">Trust &amp; Safety</a>.</p> },
      ]}>

    </ProfessionalPageShell>
  );
}
