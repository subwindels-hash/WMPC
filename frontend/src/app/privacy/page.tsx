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
                <p>We share advertising measurement with Meta and Google only if you allow it and the relevant integration is enabled. Depending on your marketplace activity and the administrator&apos;s event configuration, this can include page and product activity, searches, cart and checkout stages, account creation, sourcing inquiries, supplier contact, verified purchases, service or gift-card purchases and confirmed travel bookings. A purchase is derived from a verified backend transaction and includes its order value and actual currency. Orders that are unpaid, pending, cancelled, refunded or under a refund request are not reported. We never send passwords, PINs, card numbers or payment credentials.</p>
                <p>If you allow it, partner scripts load in your browser and Meta and Google receive standard browser information such as IP address, browser details, advertising cookies and page or product activity. Google Consent Mode signals control advertising storage, analytics storage, user data and personalization. Where remarketing is enabled, consented activity can support audiences such as product viewers, searchers, cart abandoners, storefront visitors and previous purchasers. If enhanced conversions are enabled and consented, eligible account email or phone identifiers are normalized and SHA-256 hashed before being sent; raw identifiers are not stored by the advertising module. Only actions you take after you allow it are shared. Nothing you did before is reported, and if you withdraw and later allow it again, nothing from before the new permission is reported.</p>
                <p>We ask separately on each device and for each account, and we do not rely on any other marketing permission you have given us. We keep a record of your choice with its date and the version of this notice — on your device and, if you are signed in, with your account — and a record of each conversion we shared. You can withdraw at any time below or, when signed in, in the Consent Center. After that nothing further is shared, accessible advertising cookies are removed on that device, and an account withdrawal applies on every device. We cannot recall information already shared with Meta or Google.</p>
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
