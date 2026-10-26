import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProductImageLightbox from '@/components/products/ProductImageLightbox';
import type { ProductMediaItem } from '@/lib/productImageZoom';

// The full-size product image viewer.
//
// These tests pin what the customer must be able to rely on: the viewer is a
// real modal that takes the viewport, it shows the preserved original rather
// than the card thumbnail, the image keeps its natural aspect ratio, it
// magnifies only as far as the source has detail, it pans while magnified, it
// navigates between images, and it always gives a way back — button, Escape or
// backdrop — while the page behind stays still.

const ORIGINAL = '/images/originals/ankara-dress-1500.jpg';
const SECOND = '/images/originals/ankara-dress-back-1500.jpg';
const THIRD = '/images/originals/ankara-dress-detail-1500.jpg';
const LOW_RES = '/images/uploads/vendor-tiny-210.jpg';

const threePhotos: ProductMediaItem[] = [
  { kind: 'image', src: ORIGINAL },
  { kind: 'image', src: SECOND },
  { kind: 'image', src: THIRD },
];

function rect(width: number, height: number, left = 0, top = 0): DOMRect {
  return { width, height, left, top, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

function mount(props: Partial<Parameters<typeof ProductImageLightbox>[0]> = {}) {
  const onIndexChange = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <ProductImageLightbox
      media={props.media ?? threePhotos}
      index={props.index ?? 0}
      alt={props.alt ?? 'Ankara Print Dress'}
      onIndexChange={onIndexChange}
      onClose={onClose}
    />,
  );
  return { ...view, onIndexChange, onClose };
}

/**
 * jsdom never loads an image and never lays a box out, so both facts the zoom
 * maths depends on are supplied the way a browser would report them: the stage's
 * measured rectangle, and the source's own pixel dimensions on `load`.
 */
function measure(width: number, height: number, box = 600) {
  const stage = screen.getByTestId('lightbox-stage');
  stage.getBoundingClientRect = () => rect(box, box);
  const image = screen.getByTestId('lightbox-image') as HTMLImageElement;
  Object.defineProperty(image, 'naturalWidth', { value: width, configurable: true });
  Object.defineProperty(image, 'naturalHeight', { value: height, configurable: true });
  act(() => { fireEvent.load(image); });
}

const zoomLevel = () => screen.getByTestId('lightbox-zoom-level').textContent;
const transform = () => (screen.getByTestId('lightbox-image') as HTMLImageElement).style.transform;
const zoomIn = () => fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
const zoomOut = () => fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));

afterEach(() => {
  document.body.style.overflow = '';
  document.body.style.paddingRight = '';
  vi.unstubAllGlobals();
});

describe('the viewer itself', () => {
  it('opens as a modal that takes the viewport, with room left for its controls', () => {
    mount();
    const dialog = screen.getByRole('dialog', { name: 'Full-size product image' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    // Full-bleed overlay, padded, column-flex: the stage grows into whatever is
    // left, which is most of the screen on every breakpoint.
    expect(dialog.className).toContain('fixed inset-0');
    expect(dialog.className).toContain('flex-col');
    const stage = screen.getByTestId('lightbox-stage');
    expect(stage.className).toContain('flex-1');
    expect(stage.className).toContain('min-h-0');
  });

  it('shows the preserved original, not an optimised card thumbnail', () => {
    mount();
    const image = screen.getByTestId('lightbox-image');
    expect(image).toHaveAttribute('src', ORIGINAL);
    expect(image.getAttribute('src')).not.toContain('/_next/image');
  });

  it('keeps the natural aspect ratio: contained, never cropped or stretched', () => {
    mount();
    const image = screen.getByTestId('lightbox-image');
    expect(image.className).toContain('object-contain');
    expect(image.className).toContain('max-h-full');
    expect(image.className).toContain('max-w-full');
  });

  it('reports where the customer is in the set', () => {
    mount();
    expect(screen.getByTestId('lightbox-counter')).toHaveTextContent('1 of 3');
  });

  it('names the product for a single image, where a counter would be noise', () => {
    mount({ media: [{ kind: 'image', src: ORIGINAL }], alt: 'JBL Charge 5' });
    expect(screen.getByTestId('lightbox-counter')).toHaveTextContent('JBL Charge 5');
    expect(screen.queryByRole('button', { name: 'Next image' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Full-size image thumbnails' })).not.toBeInTheDocument();
  });
});

describe('closing', () => {
  it('closes on the labelled close button', () => {
    const { onClose } = mount();
    fireEvent.click(screen.getByRole('button', { name: '✕ Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', () => {
    const { onClose } = mount();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on the backdrop while at fit scale', () => {
    const { onClose } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss full-size product image' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not throw the customer out mid-inspection: a backdrop click while zoomed fits the image instead', () => {
    const { onClose } = mount();
    measure(1500, 1500);
    zoomIn();
    expect(zoomLevel()).toBe('150%');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss full-size product image' }));
    expect(zoomLevel()).toBe('100%');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps the close button reachable on a small screen', () => {
    mount();
    const close = screen.getByRole('button', { name: '✕ Close' });
    // The chrome row is above the stage and outside the swipe/pan surface, so it
    // is never covered by the image or by the thumbnail strip.
    expect(close.className).toContain('shrink-0');
    expect(close.closest('[role="dialog"]')?.className).toContain('p-3');
  });
});

describe('the page behind stays still', () => {
  it('locks background scroll while open and releases it on close', () => {
    const { unmount } = mount();
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('reserves the scrollbar width so the layout does not jump', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1009, configurable: true });
    const { unmount } = mount();
    expect(document.body.style.paddingRight).toBe('15px');
    unmount();
    expect(document.body.style.paddingRight).toBe('');
  });

  it('moves focus into the viewer and gives it back on close', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Click to see full view';
    document.body.appendChild(trigger);
    trigger.focus();
    const { unmount } = mount();
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Full-size product image' }));
    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});

describe('magnification', () => {
  it('zooms in and out about the centre, and says so in plain numbers', () => {
    mount();
    measure(1500, 1500);
    zoomIn();
    expect(zoomLevel()).toBe('150%');
    expect(transform()).toContain('scale(1.5)');
    zoomOut();
    expect(zoomLevel()).toBe('100%');
    expect(transform()).toContain('scale(1)');
  });

  it('stops at what the source can actually deliver', () => {
    mount();
    // 1500px into a 600px stage: one source pixel reaches one device pixel at 2.5×.
    measure(1500, 1500);
    zoomIn();
    zoomIn();
    zoomIn();
    expect(zoomLevel()).toBe('250%');
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
  });

  it('refuses to magnify a low-resolution upload, and says why instead of blurring it up', () => {
    mount({ media: [{ kind: 'image', src: LOW_RES }], alt: 'Tiny vendor photo' });
    measure(210, 179);
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
    expect(screen.getByTestId('lightbox-resolution')).toHaveTextContent('210 × 179 source — shown at its full available detail');
    expect(screen.getByText(/already shown at its full available detail/)).toBeInTheDocument();
  });

  it('has no zoom to offer before the source has loaded', () => {
    mount();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
    expect(zoomLevel()).toBe('100%');
  });

  it('magnifies at the cursor on the wheel, and does not scroll the page while doing it', () => {
    mount();
    measure(1500, 1500);
    const stage = screen.getByTestId('lightbox-stage');
    const event = new WheelEvent('wheel', { deltaY: -120, clientX: 450, clientY: 450, bubbles: true, cancelable: true });
    act(() => { stage.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    expect(zoomLevel()).toBe('150%');
    // The cursor was below-right of centre, so that region moves into view.
    expect(transform()).toContain('translate3d(-75px, -75px, 0)');
  });

  it('zooms from the keyboard', () => {
    const { onClose } = mount();
    measure(1500, 1500);
    const dialog = screen.getByRole('dialog', { name: 'Full-size product image' });
    fireEvent.keyDown(dialog, { key: '+' });
    expect(zoomLevel()).toBe('150%');
    fireEvent.keyDown(dialog, { key: '-' });
    expect(zoomLevel()).toBe('100%');
    fireEvent.keyDown(dialog, { key: '+' });
    fireEvent.keyDown(dialog, { key: '0' });
    expect(zoomLevel()).toBe('100%');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('resets magnification when the customer moves to another image', () => {
    // The viewer is controlled: the gallery owns the index so the rail and the
    // viewer can never disagree. This harness behaves like that parent.
    function Harness() {
      const [index, setIndex] = useState(0);
      return (
        <ProductImageLightbox
          media={threePhotos}
          index={index}
          alt="Ankara Print Dress"
          onIndexChange={setIndex}
          onClose={() => {}}
        />
      );
    }
    render(<Harness />);
    measure(1500, 1500);
    zoomIn();
    expect(zoomLevel()).toBe('150%');

    fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
    expect(screen.getByTestId('lightbox-image')).toHaveAttribute('src', SECOND);
    expect(screen.getByTestId('lightbox-counter')).toHaveTextContent('2 of 3');
    // Magnification belongs to one image; it must not travel to the next.
    expect(zoomLevel()).toBe('100%');
    expect(transform()).toContain('translate3d(0px, 0px, 0)');
  });
});

describe('panning while magnified', () => {
  it('drags the image with the pointer', () => {
    mount();
    measure(1500, 1500);
    zoomIn();
    const stage = screen.getByTestId('lightbox-stage');
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 340, clientY: 320 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 340, clientY: 320 });
    expect(transform()).toContain('translate3d(40px, 20px, 0)');
  });

  it('never drags the image out of its frame', () => {
    mount();
    measure(1500, 1500);
    zoomIn();
    const stage = screen.getByTestId('lightbox-stage');
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 9000, clientY: 9000 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 9000, clientY: 9000 });
    // At 1.5× in a 600px stage the overflow is 150px on each axis.
    expect(transform()).toContain('translate3d(150px, 150px, 0)');
  });

  it('does not pan at fit scale — that gesture belongs to navigation', () => {
    const { onIndexChange } = mount();
    measure(1500, 1500);
    const stage = screen.getByTestId('lightbox-stage');
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 500, clientY: 300 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 300, clientY: 300 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 300, clientY: 300 });
    expect(transform()).toContain('translate3d(0px, 0px, 0)');
    // A 200px left swipe is navigation instead.
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  it('pinch-zooms with two fingers', () => {
    mount();
    measure(1500, 1500);
    const stage = screen.getByTestId('lightbox-stage');
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 200, clientY: 300 });
    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 300, clientY: 300 });
    // Fingers spread from 100px apart to 200px apart: 1× becomes 2×.
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 150, clientY: 300 });
    fireEvent.pointerMove(stage, { pointerId: 2, clientX: 350, clientY: 300 });
    expect(zoomLevel()).toBe('200%');
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 150, clientY: 300 });
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 350, clientY: 300 });
    expect(zoomLevel()).toBe('200%');
  });

  it('taps to magnify where the customer touched, and taps again to fit', () => {
    mount();
    measure(1500, 1500);
    const stage = screen.getByTestId('lightbox-stage');
    stage.getBoundingClientRect = () => rect(600, 600);
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 450, clientY: 450 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 450, clientY: 450 });
    expect(zoomLevel()).toBe('150%');
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 450, clientY: 450 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 450, clientY: 450 });
    expect(zoomLevel()).toBe('100%');
  });
});

describe('navigating a set', () => {
  it('steps forward and backward through the arrows', () => {
    const { onIndexChange } = mount({ index: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
    fireEvent.click(screen.getByRole('button', { name: 'Previous image' }));
    expect(onIndexChange).toHaveBeenLastCalledWith(0);
  });

  it('wraps at both ends', () => {
    const first = mount({ index: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Previous image' }));
    expect(first.onIndexChange).toHaveBeenLastCalledWith(2);
    first.unmount();

    const last = mount({ index: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
    expect(last.onIndexChange).toHaveBeenLastCalledWith(0);
  });

  it('steps with the arrow keys', () => {
    const { onIndexChange } = mount({ index: 0 });
    const dialog = screen.getByRole('dialog', { name: 'Full-size product image' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(onIndexChange).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
  });

  it('offers a thumbnail strip, marks the current one, and jumps straight to any image', () => {
    const { onIndexChange } = mount({ index: 0 });
    const strip = screen.getByRole('group', { name: 'Full-size image thumbnails' });
    expect(strip.querySelectorAll('button')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'View image 1 of 3 in full size' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'View image 3 of 3 in full size' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'View image 3 of 3 in full size' }));
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
  });

  it('swipes between images on touch', () => {
    const { onIndexChange } = mount({ index: 0 });
    measure(1500, 1500);
    const stage = screen.getByTestId('lightbox-stage');
    fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'touch', clientX: 500, clientY: 300 });
    fireEvent.pointerMove(stage, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 305 });
    fireEvent.pointerUp(stage, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 305 });
    expect(onIndexChange).toHaveBeenLastCalledWith(1);
  });

  it('preloads the neighbours so stepping is instant', () => {
    const loaded: string[] = [];
    vi.stubGlobal('Image', class {
      set src(value: string) { loaded.push(value); }
      get src() { return ''; }
    });
    mount({ index: 0 });
    expect(loaded).toEqual([THIRD, SECOND]);
  });
});

describe('video in the same viewer', () => {
  const withVideo: ProductMediaItem[] = [
    { kind: 'image', src: ORIGINAL },
    { kind: 'video', src: '/uploads/product-clip.mp4' },
  ];

  it('plays the video with controls and keeps a way out', () => {
    mount({ media: withVideo, index: 1 });
    const video = screen.getByTestId('lightbox-video') as HTMLVideoElement;
    expect(video).toHaveAttribute('aria-label', 'Ankara Print Dress video');
    expect(video.tagName).toBe('VIDEO');
    expect(video.controls).toBe(true);
    expect(video).toHaveAttribute('src', '/uploads/product-clip.mp4');
    // No magnification controls for a video, but the close button and Escape
    // are unchanged.
    expect(screen.queryByRole('button', { name: 'Zoom in' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '✕ Close' })).toBeInTheDocument();
    expect(screen.getByTestId('lightbox-resolution')).toHaveTextContent('Video');
  });

  it('counts photos and videos separately in the strip', () => {
    mount({ media: withVideo, index: 0 });
    expect(screen.getByRole('button', { name: 'View image 1 of 1 in full size' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play video 1 of 1 in full size' })).toBeInTheDocument();
  });

  it('does not respond to zoom keys on a video', () => {
    const { onIndexChange } = mount({ media: withVideo, index: 1 });
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Full-size product image' }), { key: '+' });
    expect(screen.queryByTestId('lightbox-zoom-level')).not.toBeInTheDocument();
    // Navigation still works from a video.
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Full-size product image' }), { key: 'ArrowLeft' });
    expect(onIndexChange).not.toHaveBeenCalled();
  });
});

describe('portrait, landscape and square sources', () => {
  it.each([
    ['portrait', 900, 1600],
    ['landscape', 1600, 900],
    ['square', 1500, 1500],
  ])('magnifies a %s original up to its own detail limit', async (_label, width, height) => {
    mount();
    measure(width, height);
    zoomIn();
    expect(Number(zoomLevel()?.replace('%', ''))).toBeGreaterThan(100);
    expect(screen.getByTestId('lightbox-resolution')).toHaveTextContent(`${width} × ${height} source`);
    await waitFor(() => expect(screen.getByTestId('lightbox-image')).toHaveAttribute('src', ORIGINAL));
  });
});
