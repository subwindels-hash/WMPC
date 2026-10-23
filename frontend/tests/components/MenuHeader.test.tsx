import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MenuHeader from '@/components/layout/MenuHeader';

describe('shared menu header', () => {
  it('puts the brand in the centre track of an equal-sided grid', () => {
    render(<MenuHeader title="Site menu" onClose={vi.fn()} closeLabel="Close menu panel" />);

    const brand = screen.getByTestId('menu-header-brand');
    const header = brand.parentElement!;

    // Equal 1fr tracks on both sides of an auto-sized centre track: the mark
    // sits on the exact centre line whatever the label or button width is.
    expect(header.className).toContain('grid');
    expect(header.className).toContain(
      'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]',
    );

    // The centre cell is the second of the three children.
    expect(Array.from(header.children)[1]).toBe(brand);
    // The label and the close control live in their own tracks, so neither can
    // move the mark.
    expect(within(brand).queryByRole('button')).toBeNull();
  });

  it('closes from its own button, which is the header’s only tab stop', async () => {
    const onClose = vi.fn();
    render(<MenuHeader title="Menu" onClose={onClose} closeLabel="Close menu" />);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName('Close menu');

    await userEvent.click(buttons[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps a template brand centred when one is supplied', () => {
    render(
      <MenuHeader
        title="Menu"
        onClose={vi.fn()}
        brand={<span data-testid="template-brand">B2B</span>}
      />,
    );
    const brand = screen.getByTestId('menu-header-brand');
    expect(within(brand).getByTestId('template-brand')).toBeInTheDocument();
    expect(Array.from(brand.parentElement!.children)[1]).toBe(brand);
  });
});
