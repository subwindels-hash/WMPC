import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import GlobalBrandingFooter from '@/components/branding/GlobalBrandingFooter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/branding', pageMetadata('/branding'));

export default function BrandingPage() {
  return (
    <ProfessionalPageShell
      path="/branding"
      eyebrow="Brand standards"
      title="The WMPC brand, applied consistently"
      intro="Windels Marketplace Community speaks with one clear voice across every marketplace theme, product surface and platform — web, iOS, Android, Windows and macOS."
      sections={[
        {
          heading: 'Brand architecture',
          body: (
            <p>
              <strong>WINDELS MARKETPLACE</strong> is the master brand. <strong>WMPC</strong> is the short form used in
              navigation and product UI. The WINDELS GROUP signature appears in corporate and legal contexts. Do not
              create alternative logos, taglines or colour treatments for individual themes.
            </p>
          ),
        },
        {
          heading: 'Voice and tone',
          body: (
            <p>
              Professional, direct and human. We explain clearly, avoid hype and never use internal delivery language in
              customer-facing copy. Prices, policies and delivery commitments are stated plainly.
            </p>
          ),
        },
        {
          heading: 'Colour and typography',
          body: (
            <p>
              The official lockup — shopping trolley, WINDELS wordmark and &ldquo;MarketPlace Community&rdquo; — sits on the
              brand orange field (<code>#E67817</code>) and is used everywhere on white and dark surfaces. Interface
              chrome is built from that same brand orange — deep burnt-orange actions on light surfaces — with slate
              neutrals for text and structure, and semantic status colours reserved for feedback. Typography uses the
              agreed sans-serif stack with generous hierarchy and accessible contrast.
            </p>
          ),
        },
        {
          heading: 'Footer signature',
          body: (
            <p>
              Every web and app surface uses the same global footer signature: <em>© Windels Marketplace Community
              (WMPC)</em> with <em>Proudly powered by WINDELS GROUP &amp; COMPANY</em> beneath it, using the dynamically
              generated year. The signature adapts responsively from horizontal to stacked on narrow screens.
            </p>
          ),
        },
      ]}
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Signature preview</p>
        <h2 className="mt-1 text-base font-extrabold">Global branding footer</h2>
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
          <GlobalBrandingFooter theme="light" layout="responsive" />
        </div>
      </section>
    </ProfessionalPageShell>
  );
}
