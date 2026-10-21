import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'Help Centre — WMPC',
  description:
    'WMPC Help Centre: orders, payments, delivery, returns, accounts, selling and customer care in one place.',
  path: '/help',
  type: 'website',
  keywords: ['WMPC help', 'WMPC support', 'track order', 'returns', 'delivery help'],
});

export default function Page() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'Help Centre', url: '/help' },
      ])} />
      <ProfessionalPageShell
        eyebrow="Help Centre"
        title="How can we help?"
        intro="Browse the main support topics below, or track an order and contact support directly."
        path="/help"
        sections={[
          { heading: 'Orders & delivery', body: <p><a className="font-semibold text-primary-700 underline" href="/track-order">Track your order</a> · <a className="font-semibold text-primary-700 underline" href="/shipping">Shipping &amp; delivery</a> · <a className="font-semibold text-primary-700 underline" href="/orders">My orders (sign in)</a></p> },
          { heading: 'Payments & refunds', body: <p><a className="font-semibold text-primary-700 underline" href="/returns">Returns &amp; refunds</a> · <a className="font-semibold text-primary-700 underline" href="/faq">Payment FAQs</a> · Account-specific payment assistance is available after sign-in.</p> },
          { heading: 'Account & selling', body: <p><a className="font-semibold text-primary-700 underline" href="/login">Sign in</a> · <a className="font-semibold text-primary-700 underline" href="/register">Create account</a> · <a className="font-semibold text-primary-700 underline" href="/sell">Sell on WMPC</a> · <a className="font-semibold text-primary-700 underline" href="/customer-care">Customer Care</a></p> },
        ]}
      />
    </>
  );
}
