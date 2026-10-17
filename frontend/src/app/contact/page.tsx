import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';

export const metadata: Metadata = {
  title: 'Contact WMPC',
  description: 'Contact the WMPC team: customer support, vendor support, partnerships and press.',
  alternates: { canonical: '/contact' },
};

export default function Page() {
  return (
    <ProfessionalPageShell eyebrow="Contact" title="Talk to a human" intro="Choose the right desk below — customer and vendor support reply within one business day, worldwide."
      path="/contact"
      sections={[
        { heading: 'Customer support', body: <p>Order, delivery, refund or account question? Visit the <a className="font-semibold text-primary-700 underline" href="/help">Help Centre</a> or <a className="font-semibold text-primary-700 underline" href="/customer-care">Customer Care</a> — most issues are resolved there fastest.</p> },
        { heading: 'Vendors & partners', body: <p>Selling, onboarding and partnership enquiries: start at <a className="font-semibold text-primary-700 underline" href="/sell">Sell on WMPC</a> or <a className="font-semibold text-primary-700 underline" href="/partners">Partners</a>.</p> },
        { heading: 'Trust, safety & legal', body: <p>Report a listing, fraud or a policy concern via <a className="font-semibold text-primary-700 underline" href="/trust-reputation">Trust &amp; Safety</a>. Legal requests follow our <a className="font-semibold text-primary-700 underline" href="/terms">Terms</a> and <a className="font-semibold text-primary-700 underline" href="/privacy">Privacy Policy</a>.</p> },
      ]}>

    </ProfessionalPageShell>
  );
}
