'use client';

import CustomSection from './CustomSection';
import { sectionClasses, sectionInline } from './sectionStyle';
import type { PublishedLayout } from './types';

/** The builder sections above or below a page's own content. */
export default function PageSections({ layout, placement, preview }: { layout: PublishedLayout; placement: 'before' | 'after'; preview: boolean }) {
  const sections = layout.sections.filter((s) => !s.hidden && (s.placement ?? 'after') === placement);
  if (!sections.length) return null;
  // A replaced page has lost its own title, so the first builder heading takes its place.
  const main = layout.page?.mode === 'replace'
    ? layout.sections.find((s) => !s.hidden && s.settings.title && s.type !== 'announcementBar' && s.type !== 'slides')?.id
    : undefined;
  return <div data-testid={`page-sections-${placement}`} className="mx-auto flex w-full max-w-[1540px] flex-col gap-3 px-3 py-3 sm:px-5 xl:px-8">
    {sections.map((section) => <div key={section.id} data-section={section.type} className={sectionClasses(section)} style={sectionInline(section)}>
      <CustomSection section={section} rows={layout.data[section.id]} preview={preview} main={section.id === main} />
    </div>)}
  </div>;
}
