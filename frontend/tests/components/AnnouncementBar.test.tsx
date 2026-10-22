import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss from 'postcss';
import AnnouncementBar from '@/components/layout/AnnouncementBar';

// ============================================================
// Global announcement bar.
//
// Renders on every route, so its accessibility contract matters: the marquee
// track is duplicated to make the scroll seamless, and that duplicate must
// stay hidden from assistive tech or every message is announced twice.
// ============================================================

describe('AnnouncementBar', () => {
  it('provides one keyboard-reachable pause/resume control inside the scrollable viewport', () => {
    const { container } = render(<AnnouncementBar messages={['Published marketplace information.']} />);
    const pause = screen.getByRole('button', { name: 'Pause announcements' });
    expect(container.querySelector('.wmpc-marquee')).toContainElement(pause);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(pause);
    expect(screen.getByRole('button', { name: 'Resume announcements' })).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('.wmpc-marquee__track')).toHaveStyle({ animationPlayState: 'paused' });
    fireEvent.click(screen.getByRole('button', { name: 'Resume announcements' }));
    expect(screen.getByRole('button', { name: 'Pause announcements' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('exposes a labelled landmark', () => {
    render(<AnnouncementBar messages={['Free delivery nationwide.']} />);
    expect(screen.getByRole('region', { name: 'Site announcements' })).toBeInTheDocument();
  });

  it('renders the supplied messages', () => {
    render(<AnnouncementBar messages={['Free delivery nationwide.']} />);
    expect(screen.getAllByText('Free delivery nationwide.').length).toBeGreaterThan(0);
  });

  it('hides the duplicated marquee copy from assistive tech', () => {
    const { container } = render(<AnnouncementBar messages={['Free delivery nationwide.']} />);

    const groups = container.querySelectorAll('.wmpc-marquee__group');
    expect(groups).toHaveLength(2);
    expect(groups[0]).not.toHaveAttribute('aria-hidden');
    expect(groups[1]).toHaveAttribute('aria-hidden', 'true');

    // Announced exactly once despite being painted twice.
    expect(screen.getAllByText('Free delivery nationwide.', {
      ignore: '[aria-hidden="true"], [aria-hidden="true"] *',
    })).toHaveLength(1);
  });

  it('renders nothing when there are no messages', () => {
    const { container } = render(<AnnouncementBar messages={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when every message is blank', () => {
    const { container } = render(<AnnouncementBar messages={['', '   ']} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('drops blank messages but keeps the real ones', () => {
    render(<AnnouncementBar messages={['', 'Verified vendors.', '  ']} />);
    const items = document.querySelectorAll('.wmpc-marquee__item');
    // One real message across two duplicated tracks.
    expect(items).toHaveLength(2);
  });

  it('falls back to the default messages when none are supplied', () => {
    render(<AnnouncementBar />);
    expect(screen.getAllByText(/Welcome to WINDELS MarketPlace Community/).length).toBeGreaterThan(0);
  });

  it('drives the marquee speed from the speedSeconds prop', () => {
    const { container } = render(<AnnouncementBar messages={['Hello']} speedSeconds={20} />);
    const marquee = container.querySelector('.wmpc-marquee') as HTMLElement;
    expect(marquee.style.getPropertyValue('--wmpc-marquee-duration')).toBe('20s');
  });

  it('clamps absurdly fast speeds to a readable minimum', () => {
    const { container } = render(<AnnouncementBar messages={['Hello']} speedSeconds={0} />);
    const marquee = container.querySelector('.wmpc-marquee') as HTMLElement;
    expect(marquee.style.getPropertyValue('--wmpc-marquee-duration')).toBe('5s');
  });
});
