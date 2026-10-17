import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';

export const metadata: Metadata = {
  title: 'About WMPC — Global Professional Marketplace',
  description: 'Learn about WMPC: a global e-commerce marketplace connecting verified vendors, creators and buyers with buyer protection and tracked delivery.',
  alternates: { canonical: '/about' },
};

export default function Page() {
  return (
    <ProfessionalPageShell eyebrow="About WMPC" title="A global marketplace built on trust" intro="Windels Marketplace Community (WMPC) connects verified vendors, creators and service providers with buyers across Nigeria and worldwide — one professional marketplace for products, services, digital goods, events and live shopping."
      path="/about"
      sections={[
        { heading: 'What you can do on WMPC', body: <><p>Shop millions of products from verified stores, book services and flights, buy gift cards, learn from creators, join live shopping and events — and pay securely by card, bank transfer or (when signed in) your WMPC wallet.</p><p>Sellers get a complete commerce operating system: storefronts in multiple homepage themes, analytics, escrow-backed payouts and global reach.</p></> },
        { heading: 'Trust by design', body: <><p>Every order is covered by buyer protection, transparent vendor ratings and tracked delivery. Payments run through licensed gateways with escrow on eligible orders, and our fraud and moderation teams review the marketplace around the clock.</p></> },
        { heading: 'Global, with local roots', body: <><p>Founded in Nigeria and built for the world, WMPC supports multi-currency pricing, local services and international shipping partners so anyone, anywhere can shop, sell and succeed.</p></> },
      ]}>

    </ProfessionalPageShell>
  );
}
