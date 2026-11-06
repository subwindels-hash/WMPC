import type { FaqPair } from '@/lib/seo';

/**
 * Sitewide "Answers about WMP" FAQ set — rendered as a dropdown/accordion
 * directly above the global footer on every public page. The answers are
 * kept concise (1–3 sentences) so answer engines and AI can cite them
 * directly. Never invent policy, pricing or availability here.
 */
export const WMPC_ANSWERS: FaqPair[] = [
  {
    question: 'What is WMPC?',
    answer:
      'WMPC — WINDELS Marketplace Community — is a global multi-vendor marketplace that connects verified vendors, creators and service providers with buyers in supported countries worldwide through a single secure platform.',
  },
  {
    question: 'Is shopping on WMPC safe?',
    answer:
      'Payments are processed by licensed gateways, eligible orders use escrow-backed buyer protection, and vendors go through identity verification before they can sell. Delivery, returns and protection coverage vary by product, vendor and destination.',
  },
  {
    question: 'Can I sell on WMPC from any country?',
    answer:
      'Vendors can apply to open a WMPC storefront from supported regions. Each store completes onboarding and identity verification before listing products. Visit /sell to get started.',
  },
  {
    question: 'What can I buy on WMPC?',
    answer:
      'Shoppers can explore physical products across categories including electronics, fashion, home, beauty and agriculture, plus services, gift cards, event tickets, digital products, subscriptions and live shopping experiences.',
  },
  {
    question: 'How do I track my WMPC order?',
    answer:
      'When tracking is available for a shipment, customers can follow delivery status on the Track Order page at /track-order. Timing and tracking availability depend on the vendor and logistics partner.',
  },
  {
    question: 'Do I need an account to browse?',
    answer:
      'No. You can browse public product, category, vendor, blog and help pages without an account. An account is required to place orders, save a wishlist or sell.',
  },
  {
    question: 'How do I return an item?',
    answer:
      'Most items can be returned within the window shown on the product page. Start a return from your orders page or visit the Returns & Refunds page for policy details.',
  },
];
