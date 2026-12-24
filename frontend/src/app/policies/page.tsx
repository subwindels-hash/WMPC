import type { Metadata } from 'next';
import Link from 'next/link';
import CapabilityWorkspaceGate from '@/components/layout/CapabilityWorkspaceGate';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import PolicyManagementCenter from '@/components/policyManagement/PolicyManagementCenter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/policies', pageMetadata('/policies'));

export default function Page() {
  return (
    <ProfessionalPageShell
      path="/policies"
      eyebrow="Marketplace policies"
      title="The standards that keep WMPC trustworthy"
      intro="Clear rules for buyers, sellers and partners — so everyone can trade with confidence across the global marketplace."
      sections={[
        {
          heading: 'Buyer protection',
          body: (
            <p>
              Eligible orders are protected from payment to delivery. If an item does not arrive, arrives damaged or is
              materially different from its listing, open a dispute from your order page and our resolution team will
              step in. See <a className="font-semibold text-primary-700 underline" href="/returns">Returns &amp; refunds</a>.
            </p>
          ),
        },
        {
          heading: 'Seller standards',
          body: (
            <>
              <p>Sellers must describe products accurately, maintain real stock levels, ship within the stated handling time and honour the published returns policy.</p>
              <p>Verified sellers are identity-checked. Repeated late fulfilment, counterfeit listings or misleading pricing can lead to listing removal, payout holds or account suspension.</p>
            </>
          ),
        },
        {
          heading: 'Prohibited and restricted items',
          body: (
            <p>
              Illegal goods, counterfeit products, stolen property, unsafe products, protected wildlife and financial
              instruments that require licensing are not allowed. Restricted categories — including medicines,
              alcohol, live animals and certain services — must meet local law and WMPC category requirements.
            </p>
          ),
        },
        {
          heading: 'Intellectual property',
          body: (
            <p>
              Sellers may only list content they own or are licensed to use. Rights holders can report infringement via{' '}
              <a className="font-semibold text-primary-700 underline" href="/contact">Contact</a>; validated reports lead to
              removal and, where appropriate, account action.
            </p>
          ),
        },
        {
          heading: 'Reviews and community conduct',
          body: (
            <p>
              Reviews must reflect genuine purchase or service experience. Harassment, hate speech, fraud and spam are
              removed. Community rules apply across the <Link className="font-semibold text-primary-700 underline" href="/forum">forum</Link> and{' '}
              <Link className="font-semibold text-primary-700 underline" href="/live">live shopping</Link>.
            </p>
          ),
        },
        {
          heading: 'Payments, fees and payouts',
          body: (
            <p>
              Prices, commissions and payout schedules are shown in the seller agreement and checkout. Payments are
              processed by licensed gateways. WMPC never asks for card details or one-time codes in chat.
            </p>
          ),
        },
        {
          heading: 'Data and privacy',
          body: (
            <p>
              Personal data is handled under our <a className="font-semibold text-primary-700 underline" href="/privacy">Privacy Policy</a> and{' '}
              <a className="font-semibold text-primary-700 underline" href="/terms">Terms of Service</a>. Signed-in customers can manage consent in the{' '}
              <a className="font-semibold text-primary-700 underline" href="/consent-center">Consent Center</a>.
            </p>
          ),
        },
        {
          heading: 'Report a concern',
          body: (
            <p>
              Report a listing, seller or security concern through <a className="font-semibold text-primary-700 underline" href="/trust-reputation">Trust &amp; Safety</a>{' '}
              or <a className="font-semibold text-primary-700 underline" href="/customer-care">Customer Care</a>. Urgent fraud matters are reviewed around the clock.
            </p>
          ),
        },
      ]}
    >
      <CapabilityWorkspaceGate workspace={<PolicyManagementCenter />} />
    </ProfessionalPageShell>
  );
}
