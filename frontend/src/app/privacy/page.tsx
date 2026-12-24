import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import MarketingMeasurementPreference from '@/components/marketing/MarketingMeasurementPreference';
import TikTokMeasurementPreference from '@/components/marketing/TikTokMeasurementPreference';
import AnalyticsPreference from '@/components/analytics/AnalyticsPreference';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/privacy', buildMetadata({
  title: 'Privacy Policy — WMPC',
  description: 'How WMPC collects, uses and protects personal data, and your privacy rights.',
  path: '/privacy',
  keywords: ['WMPC privacy', 'data protection', 'Nigeria Data Protection Act', 'personal information'],
}));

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
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <p className="font-semibold text-gray-900">TikTok measurement</p>
                  <p className="mt-1">We also share a conversion with TikTok (through the TikTok Pixel) only if you allow it separately, and only for two actions that our server can verify: placing an order and completing a payment. For either we share the order value and currency — nothing else from the order. Orders that are unpaid, cancelled, refunded or under a refund request are not reported. We do not send your name, email address, phone number, password, PIN or payment details. If the site owner switches on page-view reporting (a separate setting, off by default), we also tell TikTok when you view a public page; checkout, sign-in, account, settings, admin or dashboard pages are never reported, and no other browsing activity is reported.</p>
                  <p className="mt-1">If you allow it, TikTok&apos;s script is loaded in your browser on this site. TikTok then receives standard browser information — your IP address, browser details and the cookies it sets on this site — and, whenever an event is reported, the address of the page you are on. Only actions you take after you allow it are shared. Nothing you did before is reported, and if you withdraw and later allow it again, nothing from before the new permission is reported.</p>
                  <p className="mt-1">This permission is separate from Meta measurement and from any marketing permission you have given us. We keep a record of your choice with its date and the version of this notice — on your device and, if you are signed in, with your account — and a record of each conversion we shared. You can withdraw at any time below or, when signed in, in the Consent Center. After that nothing further is shared, TikTok&apos;s cookies are removed from this site on that device, and a withdrawal made while signed in applies to your account on every device. We cannot recall a conversion that has already been shared with TikTok.</p>
                  <TikTokMeasurementPreference />
                </div>
              </>
            ),
          },
          {
            heading: 'Google Analytics',
            body: (
              <>
                <p>To understand how the site is used and improve it, we use Google Analytics — but only if you allow it. If you do, Google&apos;s script is loaded in your browser on this site and sets cookies. Google then receives standard browser information — your IP address, your browser and device type and the cookies it sets on this site — together with what we report: which kind of page you open, what you search for, which products you view, add to a cart, save or buy, and that you signed in, created an account, started checkout, chose a way to pay (such as card or wallet — never card details), sent an enquiry, wrote a review or asked for a booking. For a purchase or a refund we report the order value, the currency and the products.</p>
                <p>For Google Analytics we do not send Google your name, email address, phone number, account number, password, PIN or payment details, and we keep Google&apos;s advertising features switched off for this data. Account, order and wallet pages are reported only as a kind of page, never with an order number or anything you typed. A search that looks like an email address, a phone number or an order reference is not reported. Some parts of the site are left out of Google Analytics altogether, whatever you choose: pharmacy and health pages and products (including searches that return them and orders that contain them), identity checks, staff areas, and pages opened from a personal link such as a password reset, an invoice or a parcel-tracking link. Google Analytics is not loaded on those pages, and is switched off there if it was loaded earlier.</p>
                <p>We ask separately on each device and for each account, and this choice is separate from every other permission you have given us, including advertising measurement. Google Analytics measures only what you do after you allow it; nothing from before. We keep a record of your choice with its date and the version of this notice — on your device and, if you are signed in, with your account. You can withdraw at any time below or, when signed in, in the Consent Center. After that Google Analytics measures nothing further, its cookies are removed from this site on that device, and a withdrawal made while signed in applies to your account on every device. We cannot recall what has already been sent to Google.</p>
                <p>This section is about Google Analytics only. When Google Analytics is in use, your choice for this device appears below and can be changed at any time.</p>
                <AnalyticsPreference />
              </>
            ),
          },
        ]}
      />
    </>
  );
}
