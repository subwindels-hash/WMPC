import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata, faqSchema } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

const FAQS = [
  {
    question: 'How do I pay on WMPC?',
    answer:
      'Available payment methods are shown at checkout and depend on your order and region. Sign in to review private payment details and transaction history for your account.',
  },
  {
    question: 'How long does delivery take?',
    answer:
      'Delivery times depend on the vendor and destination and are shown at checkout. When tracking is available, follow it on the Track Order page. See Shipping & Delivery for details.',
  },
  {
    question: 'Can I return an item?',
    answer:
      'Most items can be returned within the window shown on the product page. Start from your orders page or read the Returns & Refunds policy for full details.',
  },
  {
    question: 'How do I sell on WMPC?',
    answer:
      'Create a free account, open your store from the Sell on WMPC page, list products and get paid through escrow-backed payouts once orders are fulfilled.',
  },
  {
    question: 'Is my money safe on WMPC?',
    answer:
      'Payments are processed by licensed gateways, eligible orders are escrow-protected, and vendors are identity-verified. Learn more on the Trust & Safety page.',
  },
  {
    question: 'Do I need an account to browse?',
    answer:
      'No. You can browse public product, category, vendor, blog and help pages without an account. An account is required to place orders, save a wishlist or sell.',
  },
  {
    question: 'What regions does WMPC serve?',
    answer:
      'WMPC is a global marketplace supporting vendors and buyers across supported countries. Product availability, currencies, payment methods and delivery coverage vary by vendor and region.',
  },
  {
    question: 'How do I track my order?',
    answer:
      'When tracking is available for your shipment, visit the Track Order page and enter your order reference. Timing depends on the vendor and logistics partner.',
  },
];

export const generateMetadata = withPageSeo('/faq', buildMetadata({
  title: 'Frequently Asked Questions — WMPC',
  description: 'Answers about ordering, payments, delivery, returns, selling and accounts on WMPC.',
  path: '/faq',
  keywords: ['WMPC FAQ', 'frequently asked questions', 'WMPC help', 'buying on WMPC'],
}));

export default function Page() {
  return (
    <>
      <JsonLd data={[breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'FAQ', url: '/faq' },
      ])]} />
      <ProfessionalPageShell
        eyebrow="FAQ"
        title="Frequently asked questions"
        intro="Quick answers to the questions buyers and sellers ask most. Anything else — the Help Centre is one click away."
        path="/faq"
        sections={[
          // Top 5 surfaced first (matching our sitewide answer cards).
        ]}
      >
        <div className="mt-4">
          <FaqSection items={FAQS} heading="All frequently asked questions" caption="These answers are provided for quick reference and also power answer-engine results for common WMPC questions." />
        </div>
      </ProfessionalPageShell>
    </>
  );
}
