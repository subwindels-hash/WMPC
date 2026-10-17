import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { store } from '@/store';
import styles from '@/components/marketplace/marketplace.module.css';
import MarketplaceFooter from '@/components/marketplace/MarketplaceFooter';
import GlobalAiAgentChat from '@/components/aiAgent/GlobalAiAgentChat';

vi.mock('next/image', () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));

describe('footer and floating AI launcher clearance', () => {
  it('reserves space below the footer credits for the launcher and mobile navigation', () => {
    render(<MarketplaceFooter />);
    const footer = screen.getByRole('contentinfo', { name: 'WMPC wholesale footer' });
    expect(footer.firstElementChild).toHaveClass(styles.container, styles.footerClearance);
    expect(screen.getByText(/Proudly Powered by WIL/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terms of use' })).toHaveAttribute('href', '/terms');
  });
  it('lowers the launcher without losing the chat open/close action', () => {
    render(<Provider store={store}><GlobalAiAgentChat /></Provider>);
    const launcher = screen.getByRole('button', { name: 'Open WMPC AI Agent' });
    expect(launcher.parentElement).toHaveClass('bottom-[calc(4.5rem+env(safe-area-inset-bottom))]', 'lg:bottom-1');
    fireEvent.click(launcher);
    expect(screen.getByRole('dialog', { name: 'WMPC AI Agent chat' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close WMPC AI Agent' }));
    expect(screen.queryByRole('dialog', { name: 'WMPC AI Agent chat' })).not.toBeInTheDocument();
  });
});
