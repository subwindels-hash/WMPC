import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import MarketingMeasurementPreference from '@/components/marketing/MarketingMeasurementPreference';

export const metadata: Metadata = buildMetadata({
  title: 'Privacy Policy — WMPC',
  description: 'How WMPC collects, uses and protects personal data, and your privacy rights.',
  path: '/privacy',
  keywords: ['WMPC privacy', 'data protection', 'Nigeria Data Protection Act', 'personal information'],
});

export default function Page() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Privacy Policy', url: '/privacy' }])} />
      <ProfessionalPageShell eyebrow="Legal" title="Privacy Policy" intro="We collect only what we need to run the marketplace securely, and we never sell your personal data. Signed-in users can export or request deletion of their data from their account."
        path="/privacy"
        sections={[
          { heading: 'What we collect', body: <p>Account details, order and delivery information, payment confirmations (card data stays with licensed gateways), device/security signals for fraud prevention, and support communications.</p> },
          { heading: 'How we use it', body: <p>To fulfil orders, operate wallets and payouts for signed-in users, prevent fraud, personalise your shopping experience and meet legal obligations.</p> },
          { heading: 'Your rights', body: <p>Access, correct, export or delete your data at any time — signed-in users can self-serve from Dashboard → Legal, or contact us via the Help Centre. We honour applicable data-protection law including the Nigeria Data Protection Act and GDPR where it applies.</p> },
          {
            heading: 'Advertising measurement',
            body: (
              <>
                <p>We share a conversion with an advertising partner (currently Meta, through the Meta Pixel) only if you allow it, and only for four actions: creating an account, sending a sourcing request, paying for an order and confirming a booking. For a purchase we share the order value and currency. We do not send your name, email address, phone number, password, PIN or payment details. Meta also receives standard browser information such as cookies, your IP address and the page address.</p>
                <p>When advertising measurement is in use, your choice for this device appears below and can be changed at any time.</p>
                <MarketingMeasurementPreference />
              </>
            ),
          },
        ]}
      />
    </>
  );
}
