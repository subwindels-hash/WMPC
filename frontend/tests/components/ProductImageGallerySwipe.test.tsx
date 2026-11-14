import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ProductImageGallery from '@/components/products/ProductImageGallery';

// Mobile gallery: a horizontal swipe moves between photos, a vertical gesture
// is left to the page, and a variant's own photo takes the frame.

const images = { images: ['/images/a.jpg', '/images/b.jpg', '/images/c.jpg'] };

function touch(target: Element, type: 'touchStart' | 'touchEnd', x: number, y: number) {
  const event = createEvent[type](target, {
    touches: type === 'touchStart' ? [{ clientX: x, clientY: y }] : [],
    changedTouches: type === 'touchEnd' ? [{ clientX: x, clientY: y }] : [],
  });
  fireEvent(target, event);
}

describe('ProductImageGallery swipe and variant photo', () => {
  it('moves to the next and previous photo on a horizontal swipe', () => {
    render(<ProductImageGallery images={images} alt="Tee" />);
    const frame = screen.getByTestId('product-image-frame');
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    touch(frame, 'touchStart', 300, 100); touch(frame, 'touchEnd', 200, 104);
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    touch(frame, 'touchStart', 100, 100); touch(frame, 'touchEnd', 220, 100);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('ignores short drags and mostly-vertical gestures so the page still scrolls', () => {
    render(<ProductImageGallery images={images} alt="Tee" />);
    const frame = screen.getByTestId('product-image-frame');
    touch(frame, 'touchStart', 300, 100); touch(frame, 'touchEnd', 280, 100);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    touch(frame, 'touchStart', 300, 100); touch(frame, 'touchEnd', 250, 300);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('shows the chosen variant\'s own photo', () => {
    const { rerender } = render(<ProductImageGallery images={images} alt="Tee" selectedSrc={null} />);
    rerender(<ProductImageGallery images={images} alt="Tee" selectedSrc="/images/c.jpg" />);
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
  });

  it('keeps a shopper\'s own thumbnail choice when the same variant is re-rendered', () => {
    const { rerender } = render(<ProductImageGallery images={images} alt="Tee" selectedSrc="/images/c.jpg" />);
    fireEvent.click(screen.getByRole('button', { name: 'View image 1 of Tee' }));
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    rerender(<ProductImageGallery images={{ images: [...images.images] }} alt="Tee" selectedSrc="/images/c.jpg" />);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('does not move for a variant photo that is not in the gallery', () => {
    render(<ProductImageGallery images={images} alt="Tee" selectedSrc="/images/missing.jpg" />);
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });
});
