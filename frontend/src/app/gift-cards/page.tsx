import type { Metadata } from 'next';
import Link from 'next/link';
import GiftCardPlatformManager from '@/components/giftCardPlatform/GiftCardPlatformManager';
import GiftCardStore from '@/components/giftCardStore/GiftCardStore';
import GiftCardRedemptionGate from '@/components/giftCardPlatform/GiftCardRedemptionGate';
import CapabilityWorkspaceGate from '@/components/layout/CapabilityWorkspaceGate';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/gift-cards', pageMetadata('/gift-cards'));

const OCCASIONS = [
  ['🎂', 'Birthdays', 'A thoughtful gift they can choose themselves.'],
  ['💍', 'Weddings', 'Celebrate the couple with something they will love.'],
  ['🏢', 'Corporate rewards', 'Recognise teams, customers and partners at scale.'],
  ['🎄', 'Festive gifting', 'Seasonal campaigns with branded digital delivery.'],
  ['🎓', 'Graduations', 'Reward milestones with flexible spending power.'],
  ['💝', 'Thank-yous', 'A simple, generous way to show appreciation.'],
];

const STEPS = [
  ['1', 'Choose a card', 'Pick a WMPC gift card or a card from one of our connected global brands.'],
  ['2', 'Personalise it', 'Add a message, choose delivery and schedule it for the right moment.'],
  ['3', 'Send securely', 'Your recipient receives a protected digital card with clear redemption steps.'],
  ['4', 'Spend with confidence', 'Follow the redemption options and eligibility terms shown on your card.'],
];

export default function GiftCardsPage() {
  return (
    <PublicFeaturePage
      path="/gift-cards"
      actions={
        <>
          <Link href="/gift-cards/external" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-[#E5E7EB]">
            Browse gift card brands
          </Link>
          <Link href="/help" className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A]">
            Gift card FAQs
          </Link>
        </>
      }
    >
      {/* WMPC Gift Card store: global regions/currencies, seven premium finishes,
          wallet purchase and instant secure delivery. */}
      <GiftCardStore />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(([number, title, copy]) => (
          <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-700 text-xs font-black text-white">{number}</span>
            <h2 className="mt-3 text-sm font-extrabold">{title}</h2>
            <p className="mt-1.5 text-xs leading-5 text-slate-600">{copy}</p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Gift for every moment</p>
            <h2 className="mt-1 text-xl font-extrabold">One card. Endless choices.</h2>
          </div>
          <Link href="/categories" className="text-[11px] font-bold text-primary-700 hover:underline">Explore the catalogue →</Link>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {OCCASIONS.map(([icon, title, copy]) => (
            <div key={title} className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <span className="text-2xl" aria-hidden="true">{icon}</span>
              <div>
                <h3 className="text-xs font-extrabold text-slate-900">{title}</h3>
                <p className="mt-1 text-[11px] leading-4 text-slate-600">{copy}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <GiftCardRedemptionGate />
      <CapabilityWorkspaceGate workspace={<GiftCardPlatformManager />} />

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver p-6 text-[#1F2937]">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#374151]">Global brands</p>
          <h2 className="mt-2 text-xl font-extrabold">Gift cards from around the world</h2>
          <p className="mt-2 max-w-md text-xs leading-5 text-[#4B5563]">
            Browse denominations from connected international brands, delivered digitally and protected by WMPC
            buyer protection.
          </p>
          <Link href="/gift-cards/external" className="mt-5 inline-flex rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white">
            Open the gift card marketplace
          </Link>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Corporate gifting</p>
          <h2 className="mt-2 text-xl font-extrabold">Reward teams and customers at scale</h2>
          <p className="mt-2 text-xs leading-5 text-slate-600">
            Bulk issuance, branded delivery, approval workflows and consolidated reporting for employee rewards,
            loyalty and customer campaigns.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/contact" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Talk to sales</Link>
            <Link href="/partners" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">Partner with WMPC</Link>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold">Gift card questions, answered</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          {[
            ['Where can I spend a WMPC gift card?', 'On eligible products, services and subscriptions across the WMPC marketplace, subject to the card terms.'],
            ['Does a gift card expire?', 'Expiry, if any, is shown on the card before purchase and in your account after purchase.'],
            ['Can I send a card to someone else?', 'Yes — digital cards can be personalised and delivered to a recipient email address.'],
            ['How do I check my balance?', 'Sign in and open this page. Card balances are private and never shown to signed-out visitors.'],
          ].map(([question, answer]) => (
            <div key={question} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <dt className="text-xs font-extrabold text-slate-900">{question}</dt>
              <dd className="mt-1 text-[11px] leading-4 text-slate-600">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </PublicFeaturePage>
  );
}
