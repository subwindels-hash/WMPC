import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CustomSection from '@/components/homepage-builder/CustomSection';
import { inkFor, sectionClasses } from '@/components/homepage-builder/BuilderHomepage';
import { newSection, STARTER_TEMPLATES } from '@/components/homepage-builder/types';

describe('homepage builder rendering', () => {
  it('shows visitors nothing when a data section has no real records', () => {
    const section = newSection('productList', { title: 'Flash sale', source: 'flash' });
    const { container } = render(<CustomSection section={section} rows={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('tells the editor why an empty section is hidden', () => {
    render(<CustomSection section={newSection('vendorList', { title: 'Vendors' })} rows={[]} preview />);
    expect(screen.getByText(/Visitors will not see this section/)).toBeInTheDocument();
  });

  it('hides a section on the chosen screen sizes only', () => {
    const section = { ...newSection('text', { title: 'x' }), hideOn: { desktop: false, tablet: false, mobile: true } };
    expect(sectionClasses(section)).toContain('max-md:hidden');
    expect(sectionClasses(section)).not.toContain('xl:hidden');
  });

  it('picks readable text for custom backgrounds', () => {
    expect(inkFor('#ffffff')).toBe('#0f172a');
    expect(inkFor('#111827')).toBe('#ffffff');
  });

  it('ships starter templates without invented products, vendors or figures', () => {
    for (const template of STARTER_TEMPLATES) {
      const section = template.build();
      expect(section.settings.ids ?? []).toEqual([]);
      expect(JSON.stringify(section.settings)).not.toMatch(/₦|\$|rating|sold/i);
    }
  });
});
