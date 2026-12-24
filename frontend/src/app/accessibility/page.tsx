import type { Metadata } from 'next';
import AccessibilityFramework from '@/components/accessibilityFramework/AccessibilityFramework';
import CapabilityWorkspaceGate from '@/components/layout/CapabilityWorkspaceGate';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/accessibility', pageMetadata('/accessibility'));

export default function Page() {
  return (
    <ProfessionalPageShell
      path="/accessibility"
      eyebrow="Accessibility"
      title="Shopping should work for everyone"
      intro="WMPC is built to meet WCAG 2.2 AA and to be usable with a keyboard, screen reader, voice control, zoom and reduced-motion settings — across every marketplace theme."
      sections={[
        {
          heading: 'Our commitment',
          body: (
            <p>
              Accessibility is part of the product standard, not an afterthought. Every release is checked for keyboard
              access, focus visibility, colour contrast, semantic structure, form labels, error messaging and responsive
              behaviour on small screens.
            </p>
          ),
        },
        {
          heading: 'Built-in accessibility features',
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Full keyboard navigation with visible focus indicators and skip links.</li>
              <li>Screen-reader-friendly landmarks, headings, tables and form controls.</li>
              <li>High-contrast design tokens and support for reduced-motion preferences.</li>
              <li>Resizable text and layouts that reflow without loss of content.</li>
              <li>Captions and transcripts for live shopping and learning content where available.</li>
              <li>Alternative text for product imagery and descriptive link labels.</li>
            </ul>
          ),
        },
        {
          heading: 'Standards we follow',
          body: (
            <p>
              We design against WCAG 2.2 AA, WAI-ARIA authoring practices and platform accessibility APIs on web, iOS
              and Android. Accessibility requirements are included in design reviews, code review and automated testing.
            </p>
          ),
        },
        {
          heading: 'Assistive technology',
          body: (
            <p>
              WMPC is tested with modern screen readers, keyboard-only navigation, browser zoom and operating-system
              accessibility settings. If a specific combination does not work for you, tell us and we will prioritise a
              fix.
            </p>
          ),
        },
        {
          heading: 'Tell us about a barrier',
          body: (
            <p>
              Email our accessibility team through <a className="font-semibold text-primary-700 underline" href="/contact">Contact</a> or open a{' '}
              <a className="font-semibold text-primary-700 underline" href="/support">support request</a> (signed-in customers).
              Please include the page, device and assistive technology you used. We aim to acknowledge accessibility
              reports within two business days.
            </p>
          ),
        },
      ]}
    >
      <CapabilityWorkspaceGate workspace={<AccessibilityFramework />} />
    </ProfessionalPageShell>
  );
}
