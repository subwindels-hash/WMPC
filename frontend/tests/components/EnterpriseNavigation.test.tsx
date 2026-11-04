import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import EnterpriseNavigation from '@/components/enterprise-home/EnterpriseNavigation';

describe('enterprise navigation', () => {
  it('keeps a selected shop section open while moving into its links', async () => {
    const user = userEvent.setup();
    render(<EnterpriseNavigation categories={[]} />);
    await user.click(screen.getByRole('button', { name: /^Shop$/ }));
    const sections = screen.getByRole('navigation', { name: 'Shop sections' });
    await user.click(within(sections).getByRole('button', { name: /Fashion/ }));
    const link = screen.getByRole('link', { name: /^Men$/ });
    expect(link).toHaveAttribute('href', '/search?q=men fashion');
    await user.hover(link);
    expect(link).toBeInTheDocument();
    expect(sections).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(sections).not.toBeInTheDocument();
  });
});
