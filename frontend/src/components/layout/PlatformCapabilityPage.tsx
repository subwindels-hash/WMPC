import Link from 'next/link';
import type { ReactNode } from 'react';
import { getPage, pageDescription, pageTitle } from '@/lib/siteCatalog';
import CapabilityWorkspaceGate from './CapabilityWorkspaceGate';
import PublicFeaturePage from './PublicFeaturePage';

type Focus = 'data' | 'identity' | 'finance' | 'commerce' | 'growth' | 'global' | 'developer' | 'trust' | 'operations';

const FOCUS_CONTENT: Record<Focus, { eyebrow: string; features: Array<[string, string]>; outcomes: string[] }> = {
  data: {
    eyebrow: 'Data & intelligence',
    features: [
      ['Unified data products', 'Bring catalogue, customer, order and vendor data together in governed, reusable data products.'],
      ['Lineage and quality', 'Track where every metric comes from, with quality checks that catch gaps before they reach a decision.'],
      ['Policy-based access', 'Control who can see which fields, with role, attribute and purpose-based access rules.'],
      ['Open by design', 'Consume data through documented APIs, exports and warehouse connectors without lock-in.'],
    ],
    outcomes: ['A single, trusted view of marketplace performance', 'Faster reporting with fewer manual reconciliations', 'Privacy-aware access to sensitive customer data'],
  },
  identity: {
    eyebrow: 'Identity & access',
    features: [
      ['Single sign-on', 'Connect SAML and OIDC identity providers so teams sign in with their corporate credentials.'],
      ['Fine-grained roles', 'Assign roles and permissions by workspace, vendor, region or business unit.'],
      ['Device and session trust', 'Monitor active sessions, trusted devices and risky sign-ins across the organisation.'],
      ['Audit-ready records', 'Every privileged action is attributable, timestamped and exportable for review.'],
    ],
    outcomes: ['Fewer shared credentials and less access risk', 'Fast, controlled onboarding and offboarding', 'Clear evidence for security and compliance reviews'],
  },
  finance: {
    eyebrow: 'Payments & finance',
    features: [
      ['Ledger-grade accuracy', 'Double-entry records keep balances, fees and settlements consistent end to end.'],
      ['Multi-currency operations', 'Quote, charge, refund and settle in local currencies with transparent conversion.'],
      ['Reconciliation', 'Match gateway, order and payout records automatically and surface exceptions for review.'],
      ['Controls and approvals', 'Approval thresholds and role controls protect high-value and manual adjustments.'],
    ],
    outcomes: ['Faster, more predictable vendor payouts', 'Lower leakage from failed or duplicate payments', 'Finance teams working from one reconciled source'],
  },
  commerce: {
    eyebrow: 'Commerce operations',
    features: [
      ['One operational view', 'See orders, inventory, fulfilment and service levels across every channel and vendor.'],
      ['Automated workflows', 'Route exceptions, approvals and escalations automatically with clear ownership.'],
      ['Real-time alerts', 'Detect stock, delivery and payment problems before customers are affected.'],
      ['Audit-ready history', 'Every status change is recorded so disputes and reviews resolve quickly.'],
    ],
    outcomes: ['Higher on-time delivery and fewer support contacts', 'Faster resolution of order and inventory exceptions', 'A consistent experience across web, mobile and partners'],
  },
  growth: {
    eyebrow: 'Seller growth',
    features: [
      ['Campaign tools', 'Create promotions, coupons and sponsored placements with clear budgets and targeting.'],
      ['Performance insight', 'Understand traffic, conversion, repeat purchase and payout performance for your store.'],
      ['Guided onboarding', 'Complete verification, catalogue setup and payout onboarding with step-by-step help.'],
      ['Growth programmes', 'Join seasonal events, featured placements and partner opportunities across the marketplace.'],
    ],
    outcomes: ['More reach without leaving the marketplace', 'Clear, timely payouts and sales reporting', 'Practical guidance from a dedicated vendor success team'],
  },
  global: {
    eyebrow: 'Global readiness',
    features: [
      ['Local currencies and languages', 'Present prices, content and checkout in the customer’s market and language.'],
      ['Regional delivery rules', 'Control where products display, ship and are supported with market-level policies.'],
      ['Tax and compliance', 'Apply local tax, invoicing and consumer-protection rules consistently across markets.'],
      ['Cross-border operations', 'Coordinate fulfilment, returns and support across regions from one platform.'],
    ],
    outcomes: ['Expand into new markets without a second platform', 'Consistent brand and policy across regions', 'Local experiences backed by global operations'],
  },
  developer: {
    eyebrow: 'Build on WMPC',
    features: [
      ['REST v1 reference', 'Read the reviewed public subset, with authentication, schemas and copy-only examples.'],
      ['Credential management', 'Manage your own API key records; documented v1 requests currently use bearer JWTs.'],
      ['Integration scope', 'Check the reference before relying on SDKs, OAuth or outbound webhook delivery.'],
      ['Integration support', 'Discuss deployment access and supported workflows through the existing support channel.'],
    ],
    outcomes: ['Review supported operations before integrating', 'Keep credentials secure and revoke unused key records', 'Use account and tenant permissions correctly'],
  },
  trust: {
    eyebrow: 'Trust & safety',
    features: [
      ['Supplier information', 'Check published supplier profiles and any recorded verification before ordering.'],
      ['Order support', 'Review applicable dispute, return and refund policies and available account controls.'],
      ['Content reporting', 'Use available reporting tools for listings, reviews and community content.'],
      ['Policy information', 'Review published policies and available appeal routes.'],
    ],
    outcomes: ['Review recorded verification and published policies', 'Find applicable dispute and refund controls', 'Use available reporting and appeal routes'],
  },
  operations: {
    eyebrow: 'Platform operations',
    features: [
      ['Unified console', 'Monitor marketplace health, incidents and workflows from a single operational view.'],
      ['Configuration as control', 'Change features, limits and policies safely with approvals and audit trails.'],
      ['Observability', 'Metrics, traces and alerting across critical buyer, vendor and payment journeys.'],
      ['Resilience', 'Backups, recovery objectives and tested incident response keep commerce running.'],
    ],
    outcomes: ['Shorter incident detection and recovery', 'Safe, reversible changes to marketplace behaviour', 'Operational confidence at peak trading times'],
  },
};

/**
 * Professional public page for a platform capability.
 *
 * These routes previously rendered internal operational dashboards on a public
 * URL. They now present a customer-facing capability overview — consistent
 * with the rest of the marketplace — while the operational tooling remains
 * available to authorised staff through the admin console.
 */
export default function PlatformCapabilityPage({
  path,
  focus = 'operations',
  heroSurface = 'silver',
  featureOverride,
  workspace,
}: {
  path: string;
  focus?: Focus;
  heroSurface?: 'silver';
  featureOverride?: Array<[string, string]>;
  workspace?: ReactNode;
}) {
  const page = getPage(path);
  const title = page?.label ?? pageTitle(path);
  const description = page?.description ?? pageDescription(path);
  const content = FOCUS_CONTENT[focus];
  const features = featureOverride ?? content.features;
  return (
    <PublicFeaturePage
      path={path}
      eyebrow={content.eyebrow}
      title={title}
      description={description}
      heroSurface={heroSurface}
      actions={
        <>
          {focus === 'developer' && <Link href="/developer/api" className="rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-bold text-white">API Documentation</Link>}
          <Link href="/contact" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-slate-100">
            Talk to our team
          </Link>
          <Link
            href="/all-pages"
            className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A]"
          >
            Explore all capabilities
          </Link>
        </>
      }
    >
      <section aria-labelledby="capability-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="capability-heading" className="text-base font-extrabold text-slate-900">
          What this gives you
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {features.map(([featureTitle, featureDescription]) => (
            <article key={featureTitle} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <h3 className="text-sm font-extrabold text-slate-900">{featureTitle}</h3>
              <p className="mt-1.5 text-xs leading-5 text-slate-600">{featureDescription}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="outcomes-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="outcomes-heading" className="text-base font-extrabold text-slate-900">
          Outcomes teams see
        </h2>
        <ul className="mt-3 grid gap-2 text-xs leading-5 text-slate-600 sm:grid-cols-3">
          {content.outcomes.map((outcome) => (
            <li key={outcome} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <span className="text-emerald-600" aria-hidden="true">✓</span> {outcome}
            </li>
          ))}
        </ul>
      </section>

      {focus === 'developer' ? <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-6">
        <h2 className="font-bold">Before you integrate</h2>
        <p className="mt-2">The public reference is a limited set of reviewed operations, not the internal platform inventory. It explains bearer-token authentication, account and tenant permissions, pagination, limits and safe retries. There is no live request console or shared sandbox configured in the reference.</p>
        <p className="mt-2">Key records remain available in the signed-in workspace below. Keys are shown once at creation and can be revoked. They do not replace JWTs for the documented endpoints.</p>
        <Link href="/developer/api" className="mt-3 inline-block font-semibold underline">Browse API endpoints →</Link>
      </section> : <>
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">Built into the marketplace</h2>
          <p className="mt-2 text-xs leading-5 text-slate-600">
            {title} is part of the same WMPC platform that runs the storefront, checkout, vendor tools and support — so
            data, permissions and reporting stay consistent instead of living in a separate system.
          </p>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
            <li>• No separate integration project or data migration</li>
            <li>• Shared identity, roles and audit history</li>
            <li>• One commercial agreement with the marketplace</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">Security &amp; governance</h2>
          <ul className="mt-3 space-y-1.5 text-xs leading-5 text-slate-600">
            <li>• Role- and attribute-based access controls</li>
            <li>• Encryption in transit and at rest</li>
            <li>• Audit logs for privileged actions</li>
            <li>• Region-aware data handling and retention</li>
            <li>• Documented availability and incident response</li>
          </ul>
          <Link href="/security" className="mt-3 inline-block text-[11px] font-bold text-primary-700 hover:underline">
            Read our security overview →
          </Link>
        </div>
      </section>
      </>}

      {workspace ? <CapabilityWorkspaceGate workspace={workspace} /> : null}

      {focus !== 'developer' && <>
      <section className="rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold">See {title.toLowerCase()} in your own operation</h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-slate-300">
            Book a walkthrough with our platform team, or start selling and scale into these capabilities as you grow.
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-0">
          <Link href="/contact" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#E5E7EB]">Book a demo</Link>
          <Link href="/sell" className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Start selling</Link>
        </div>
      </section>
      </>}
    </PublicFeaturePage>
  );
}
