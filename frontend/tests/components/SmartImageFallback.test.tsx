// ============================================================
// SmartImage — resilient failure handling (opt-in via fallbackSrc/fallback).
//
// A missing, invalid or failing image must never show the browser's broken
// image icon, and the recovery sequence must be finite: optimised → direct
// (remote only) → fallbackSrc → non-network placeholder, each at most once.
// ============================================================
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const imageMock = vi.fn((props: Record<string, unknown>) => {
  const { src, alt, unoptimized, onError, className, fill } = props as {
    src: string; alt: string; unoptimized?: boolean; onError?: () => void; className?: string; fill?: boolean;
  };
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} data-unoptimized={unoptimized ? 'true' : 'false'} data-fill={fill ? 'true' : 'false'} onError={onError} />;
});
vi.mock('next/image', () => ({ default: (props: Record<string, unknown>) => imageMock(props) }));

import SmartImage, { buildImageAttempts } from '@/components/ui/SmartImage';

const FALLBACK = '/images/fallbacks/event-cover.svg';
const REMOTE = 'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=800';

function currentImage(container: HTMLElement) {
  return container.querySelector('img');
}

describe('buildImageAttempts', () => {
  it('orders optimised → direct (remote only) → fallback, deduplicated', () => {
    expect(buildImageAttempts(REMOTE, FALLBACK)).toEqual([
      { src: REMOTE, unoptimized: false },
      { src: REMOTE, unoptimized: true },
      { src: FALLBACK, unoptimized: true },
    ]);
    expect(buildImageAttempts('/uploads/a.jpg', FALLBACK)).toEqual([
      { src: '/uploads/a.jpg', unoptimized: false },
      { src: FALLBACK, unoptimized: true },
    ]);
    expect(buildImageAttempts(FALLBACK, FALLBACK)).toEqual([{ src: FALLBACK, unoptimized: true }]);
    expect(buildImageAttempts('javascript:alert(1)', FALLBACK)).toEqual([{ src: FALLBACK, unoptimized: true }]);
    expect(buildImageAttempts('', undefined)).toEqual([]);
    // Outside images.remotePatterns: loaded directly instead of crashing next/image.
    expect(buildImageAttempts('http://cdn.example.com/a.jpg')).toEqual([{ src: 'http://cdn.example.com/a.jpg', unoptimized: true }]);
  });
});

describe('SmartImage resilient path', () => {
  it('walks optimised → direct → fallback → placeholder and then stops', () => {
    const { container } = render(
      <div className="relative h-40">
        <SmartImage src={REMOTE} alt="Lagos Fashion Week Live" fallbackSrc={FALLBACK} fallback={<span>LFW</span>} className="object-cover" />
      </div>,
    );
    expect(currentImage(container)).toHaveAttribute('src', REMOTE);
    expect(currentImage(container)).toHaveAttribute('data-unoptimized', 'false');

    fireEvent.error(currentImage(container)!);
    expect(currentImage(container)).toHaveAttribute('src', REMOTE);
    expect(currentImage(container)).toHaveAttribute('data-unoptimized', 'true');

    fireEvent.error(currentImage(container)!);
    expect(currentImage(container)).toHaveAttribute('src', FALLBACK);
    expect(currentImage(container)).toHaveClass('object-cover');

    fireEvent.error(currentImage(container)!);
    expect(currentImage(container)).toBeNull();
    expect(screen.getByRole('img', { name: 'Lagos Fashion Week Live' })).toHaveTextContent('LFW');
    // Terminal: nothing left that can request or fail again.
    expect(imageMock).toHaveBeenCalledTimes(3);
  });

  it('does not retry local paths directly — straight to the fallback', () => {
    const { container } = render(<SmartImage src="/uploads/missing.jpg" alt="Event" fallbackSrc={FALLBACK} />);
    fireEvent.error(currentImage(container)!);
    expect(currentImage(container)).toHaveAttribute('src', FALLBACK);
  });

  it('renders the fallback immediately for missing or invalid sources', () => {
    const { container, rerender } = render(<SmartImage src="" alt="Event" fallbackSrc={FALLBACK} />);
    expect(currentImage(container)).toHaveAttribute('src', FALLBACK);
    rerender(<SmartImage src="javascript:alert(1)" alt="Event" fallbackSrc={FALLBACK} />);
    expect(currentImage(container)).toHaveAttribute('src', FALLBACK);
    rerender(<SmartImage src="null" alt="" fallback={<span data-testid="initials">AF</span>} />);
    expect(currentImage(container)).toBeNull();
    expect(screen.getByTestId('initials').parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('never loops when the fallback itself fails', () => {
    const { container } = render(<SmartImage src={FALLBACK} alt="Event" fallbackSrc={FALLBACK} />);
    expect(currentImage(container)).toHaveAttribute('src', FALLBACK);
    fireEvent.error(currentImage(container)!);
    expect(currentImage(container)).toBeNull();
    expect(imageMock).toHaveBeenCalledTimes(1);
  });

  it('ignores a duplicate/stale error event for a step that already advanced', () => {
    render(<SmartImage src={REMOTE} alt="Event" fallbackSrc={FALLBACK} />);
    const firstOnError = (imageMock.mock.calls[0][0] as { onError: (event: unknown) => void }).onError;
    // next/image replays a pre-hydration error: the same step reports twice.
    act(() => { firstOnError({}); firstOnError({}); });
    const last = imageMock.mock.lastCall![0] as { src: string; unoptimized: boolean };
    expect(last).toMatchObject({ src: REMOTE, unoptimized: true }); // step 2, not skipped to the fallback
  });

  it('restarts the sequence when the source changes', () => {
    const { container, rerender } = render(<SmartImage src="/uploads/a.jpg" alt="Event" fallbackSrc={FALLBACK} />);
    fireEvent.error(currentImage(container)!);
    expect(currentImage(container)).toHaveAttribute('src', FALLBACK);
    rerender(<SmartImage src="/uploads/b.jpg" alt="Event" fallbackSrc={FALLBACK} />);
    expect(currentImage(container)).toHaveAttribute('src', '/uploads/b.jpg');
    expect(currentImage(container)).toHaveAttribute('data-unoptimized', 'false');
  });

  it('keeps the sized fill wrapper so layout and aspect ratio are preserved', () => {
    const { container } = render(<SmartImage src="" alt="Event" fallbackSrc={FALLBACK} />);
    expect(container.querySelector('span')).toHaveClass('relative', 'block', 'h-full', 'w-full', 'overflow-hidden');
    expect(currentImage(container)).toHaveAttribute('data-fill', 'true');
  });

  it('leaves the legacy behaviour untouched without fallback props', () => {
    const { container } = render(<SmartImage src={REMOTE} alt="Event" />);
    fireEvent.error(currentImage(container)!);
    expect(currentImage(container)).toHaveAttribute('src', REMOTE);
    expect(imageMock).toHaveBeenCalledTimes(1);
  });
});
