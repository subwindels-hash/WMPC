import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProductImageGallery from '@/components/products/ProductImageGallery';

// The shared product gallery: the thumbnail rail and fitted main image the
// detail page already had, plus hover-to-zoom inside that same frame and the
// click/tap that opens the full-size viewer.
//
// What is pinned here is the promise made to the customer and to the rest of the
// page: the magnifier lives *inside* the frame the image already occupied, it
// swallows no clicks, it never covers the buy box beside it, it magnifies only
// where the source really has detail, and every detail surface gets the same
// component.

const NAME = 'Ankara Print Dress';
const FIRST = '/images/originals/ankara-front-1500.jpg';
const SECOND = '/images/originals/ankara-back-1500.jpg';
const THIRD = '/images/originals/ankara-detail-1500.jpg';
const CLIP = '/uploads/products/ankara-clip.mp4';
const LOW_RES = '/images/uploads/vendor-tiny-210.jpg';

const envelope = { images: [FIRST, SECOND, THIRD], videos: [CLIP] };

function rect(size: number, left = 0, top = 0): DOMRect {
  return { width: size, height: size, left, top, right: left + size, bottom: top + size, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

function mount(props: Partial<React.ComponentProps<typeof ProductImageGallery>> = {}) {
  return render(<ProductImageGallery images={envelope} alt={NAME} hoverZoom="always" {...props} />);
}

/**
 * jsdom lays nothing out and loads no image, so the two measurements the zoom
 * maths needs are supplied as a browser would report them: the frame's rectangle
 * (re-read on resize) and the source's own pixel size (on `load`).
 */
function measure(box = 400, natural = { width: 1500, height: 1500 }) {
  const frame = screen.getByTestId('product-image-frame');
  frame.getBoundingClientRect = () => rect(box);
  act(() => { window.dispatchEvent(new Event('resize')); });

  const magnifier = magnifierImage();
  Object.defineProperty(magnifier, 'naturalWidth', { value: natural.width, configurable: true });
  Object.defineProperty(magnifier, 'naturalHeight', { value: natural.height, configurable: true });
  act(() => { fireEvent.load(magnifier); });
  return magnifier;
}

function magnifierImage(): HTMLImageElement {
  return screen.getByTestId('product-image-hover-zoom').querySelector('img') as HTMLImageElement;
}

function hoverLayer() {
  return screen.getByTestId('product-image-hover-zoom');
}

function hoverTo(clientX: number, clientY: number, pointerType = 'mouse') {
  fireEvent.pointerMove(screen.getByTestId('product-image-frame'), { pointerType, clientX, clientY });
}

function stubPointerCapability(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the rail and the fitted image (unchanged design)', () => {
  it('lists every photo and video, photos first, with the labels the page has always used', () => {
    mount();
    expect(screen.getByRole('group', { name: 'Product images' }).querySelectorAll('button')).toHaveLength(4);
    expect(screen.getByRole('button', { name: `View image 1 of ${NAME}` })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: `View image 3 of ${NAME}` })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: `Play video 1 of ${NAME}` })).toBeInTheDocument();
  });

  it('serves the fitted view through the image optimizer', () => {
    mount();
    const fitted = screen.getByAltText(NAME) as HTMLImageElement;
    expect(fitted.getAttribute('src')).toContain('/_next/image?url=');
    expect(fitted.getAttribute('src')).toContain(encodeURIComponent(FIRST));
  });

  it('switches the fitted image when a thumbnail is chosen', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: `View image 2 of ${NAME}` }));
    expect(screen.getByRole('button', { name: `View image 2 of ${NAME}` })).toHaveAttribute('aria-pressed', 'true');
    expect((screen.getByAltText(NAME) as HTMLImageElement).getAttribute('src')).toContain(encodeURIComponent(SECOND));
  });

  it('drops the rail for a product with a single photo, and keeps the viewer', () => {
    mount({ images: { images: [FIRST] } });
    expect(screen.queryByRole('group', { name: 'Product images' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Click to see full view' })).toBeInTheDocument();
  });

  it('falls back to the placeholder when a vendor uploaded nothing', () => {
    mount({ images: null });
    expect(screen.getByAltText(`${NAME} image coming soon`)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Click to see full view' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('product-image-hover-zoom')).not.toBeInTheDocument();
  });

  it('resets to the first photo when a different product arrives in the same tree', () => {
    const { rerender } = mount();
    fireEvent.click(screen.getByRole('button', { name: `View image 3 of ${NAME}` }));
    expect((screen.getByAltText(NAME) as HTMLImageElement).getAttribute('src')).toContain(encodeURIComponent(THIRD));

    rerender(<ProductImageGallery images={{ images: [SECOND, THIRD] }} alt={NAME} hoverZoom="always" />);
    expect((screen.getByAltText(NAME) as HTMLImageElement).getAttribute('src')).toContain(encodeURIComponent(SECOND));
  });
});

describe('opening the full-size viewer', () => {
  it('opens from the image itself, and from the text link beneath it', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: `Open full-size image of ${NAME}` }));
    expect(screen.getByRole('dialog', { name: 'Full-size product image' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));
    expect(screen.getByRole('dialog', { name: 'Full-size product image' })).toBeInTheDocument();
  });

  it('hands the viewer the preserved original, while the page keeps the optimized derivative', () => {
    mount();
    // Read the fitted view before the viewer opens: the viewer's own image
    // carries the same alt text, and both are on screen at once.
    const fitted = screen.getByAltText(NAME) as HTMLImageElement;
    expect(fitted.getAttribute('src')).toContain('/_next/image?url=');

    fireEvent.click(screen.getByRole('button', { name: `Open full-size image of ${NAME}` }));
    const viewer = screen.getByTestId('lightbox-image') as HTMLImageElement;
    expect(viewer).toHaveAttribute('src', FIRST);
    expect(viewer.getAttribute('src')).not.toContain('/_next/image');
    expect(fitted.getAttribute('src')).toContain('/_next/image?url=');
  });

  it('opens on the photo that was selected in the rail', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: `View image 2 of ${NAME}` }));
    fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));
    // The IMAGES tab counts photos, not photos-plus-videos.
    expect(screen.getByTestId('lightbox-counter')).toHaveTextContent('2 of 3');
    expect(screen.getByTestId('lightbox-image')).toHaveAttribute('src', SECOND);
  });

  it('leaves floated controls their own clicks — the Applause overlay still applauds', () => {
    const applaud = vi.fn();
    mount({ overlay: <button type="button" onClick={applaud}>👏 Applaud</button> });
    fireEvent.click(screen.getByRole('button', { name: '👏 Applaud' }));
    expect(applaud).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: 'Full-size product image' })).not.toBeInTheDocument();
    // The overlay is stacked above the click-catcher, so a floated control is
    // never swallowed by the zoom affordance.
    const overlay = screen.getByRole('button', { name: '👏 Applaud' }).parentElement as HTMLElement;
    expect(overlay.className).toContain('z-30');
    expect(screen.getByTestId('product-image-open-viewer').className).toContain('z-20');
  });

  it('closes the viewer when a different product is loaded', () => {
    const { rerender } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));
    expect(screen.getByRole('dialog', { name: 'Full-size product image' })).toBeInTheDocument();
    rerender(<ProductImageGallery images={{ images: [SECOND] }} alt="Another product" hoverZoom="always" />);
    expect(screen.queryByRole('dialog', { name: 'Full-size product image' })).not.toBeInTheDocument();
  });
});

describe('hover to zoom (desktop)', () => {
  it('magnifies inside the frame the image already occupied — nothing outside moves', () => {
    mount();
    measure(400, { width: 1500, height: 1500 });
    hoverTo(100, 300);

    const layer = hoverLayer();
    expect(layer).toHaveAttribute('data-active', 'true');
    expect(layer.className).toContain('opacity-100');
    // The magnifier is the same box as the fitted image, layered over it.
    expect(layer.className).toContain('absolute inset-0');
    expect(layer.parentElement?.className).toContain('aspect-square');
    expect(layer.parentElement).toBe((screen.getByAltText(NAME) as HTMLImageElement).parentElement);
    // And it cannot intercept anything: no click, no scroll, no covered control.
    expect(layer.className).toContain('pointer-events-none');
    expect(layer).toHaveAttribute('aria-hidden', 'true');
  });

  it('magnifies the area under the cursor, and follows it smoothly', () => {
    mount();
    const magnifier = measure(400, { width: 1500, height: 1500 });
    hoverTo(100, 300);
    expect(magnifier.style.transform).toBe('scale(2.5)');
    expect(magnifier.style.transformOrigin).toBe('25% 75%');

    hoverTo(300, 100);
    expect(magnifier.style.transformOrigin).toBe('75% 25%');

    hoverTo(200, 200);
    expect(magnifier.style.transformOrigin).toBe('50% 50%');
  });

  it('clears when the cursor leaves the frame', () => {
    mount();
    measure();
    hoverTo(100, 300);
    expect(hoverLayer()).toHaveAttribute('data-active', 'true');
    fireEvent.pointerLeave(screen.getByTestId('product-image-frame'));
    expect(hoverLayer()).toHaveAttribute('data-active', 'false');
    expect(hoverLayer().className).toContain('opacity-0');
  });

  it('magnifies only as far as the source really goes', () => {
    mount();
    // 750px source in a 400px frame: 1.88× is where its detail ends.
    measure(400, { width: 750, height: 750 });
    hoverTo(200, 200);
    expect(magnifierImage().style.transform).toBe('scale(1.88)');
  });

  it('re-measures the source when the shopper switches photo instead of trusting the previous one', () => {
    mount({ images: { images: [FIRST, LOW_RES] } });
    measure(400, { width: 1500, height: 1500 });
    hoverTo(100, 300);
    expect(hoverLayer()).toHaveAttribute('data-active', 'true');

    // The second upload is a 210px thumbnail: the 1500px measurement must not
    // be carried across to it, or the magnifier would claim detail it never had.
    fireEvent.click(screen.getByRole('button', { name: `View image 2 of ${NAME}` }));
    expect(hoverLayer()).toHaveAttribute('data-active', 'false');
    expect(magnifierImage().style.transform).toBe('scale(1)');
    expect(magnifierImage()).toHaveAttribute('src', LOW_RES);

    measure(400, { width: 210, height: 179 });
    hoverTo(100, 300);
    expect(hoverLayer()).toHaveAttribute('data-active', 'false');
  });

  it('never upscales a low-resolution upload, and says what it offers instead', () => {
    mount({ images: { images: [LOW_RES] } });
    measure(400, { width: 210, height: 179 });
    hoverTo(100, 300);
    expect(hoverLayer()).toHaveAttribute('data-active', 'false');
    expect(magnifierImage().style.transform).toBe('scale(1)');
    expect(screen.getByText('Click for full view')).toBeInTheDocument();
    expect(screen.queryByText('Hover to zoom · click for full view')).not.toBeInTheDocument();
  });

  it('offers the hover hint only where hovering can reveal something', () => {
    mount();
    measure(400, { width: 1500, height: 1500 });
    hoverTo(120, 120);
    expect(screen.getByText('Hover to zoom · click for full view')).toBeInTheDocument();
  });

  it('ignores touch pointers — a tap opens the viewer instead', () => {
    mount();
    measure();
    hoverTo(100, 300, 'touch');
    expect(hoverLayer()).toHaveAttribute('data-active', 'false');
    fireEvent.click(screen.getByRole('button', { name: `Open full-size image of ${NAME}` }));
    expect(screen.getByRole('dialog', { name: 'Full-size product image' })).toBeInTheDocument();
  });

  it('mounts no magnifier at all on a device that cannot hover', () => {
    mount({ hoverZoom: 'auto' });
    // jsdom reports no fine pointer, which is the touch-device case.
    expect(screen.queryByTestId('product-image-hover-zoom')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Open full-size image of ${NAME}` })).toBeInTheDocument();
  });

  it('mounts the magnifier when the device reports a fine pointer', () => {
    stubPointerCapability(true);
    mount({ hoverZoom: 'auto' });
    expect(screen.getByTestId('product-image-hover-zoom')).toBeInTheDocument();
  });

  it('can be told never to magnify on hover', () => {
    mount({ hoverZoom: 'never' });
    expect(screen.queryByTestId('product-image-hover-zoom')).not.toBeInTheDocument();
  });

  it('magnifies portrait and landscape originals without distorting them', () => {
    const { unmount } = mount();
    const portrait = measure(400, { width: 900, height: 1600 });
    hoverTo(200, 200);
    expect(portrait.className).toContain('object-contain');
    expect(portrait.style.transform).toBe('scale(2.5)');
    unmount();

    mount({ images: { images: ['/images/originals/wide-1600.jpg'] } });
    const landscape = measure(400, { width: 1600, height: 900 });
    hoverTo(200, 200);
    expect(landscape.style.transform).toBe('scale(2.5)');
    expect(landscape.className).toContain('object-contain');
  });

  it('defers the high-resolution original so the main image is never delayed', () => {
    mount({ priority: true });
    // The magnifier's source is the preserved original, fetched lazily; the
    // above-the-fold main image keeps its priority.
    expect(magnifierImage()).toHaveAttribute('loading', 'lazy');
    expect(magnifierImage()).toHaveAttribute('decoding', 'async');
    expect(magnifierImage()).toHaveAttribute('src', FIRST);
    // next/image drops the loading attribute for a priority image rather than
    // setting "eager"; what matters is that the main image is never deferred.
    expect(screen.getByAltText(NAME)).not.toHaveAttribute('loading', 'lazy');
  });

  it('keeps working when the high-resolution original fails to load', () => {
    mount();
    const frame = screen.getByTestId('product-image-frame');
    frame.getBoundingClientRect = () => rect(400);
    act(() => { window.dispatchEvent(new Event('resize')); });
    fireEvent.error(magnifierImage());
    hoverTo(100, 300);
    // No measured source means no claim of extra detail: the layer stays clear.
    expect(hoverLayer()).toHaveAttribute('data-active', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));
    expect(screen.getByRole('dialog', { name: 'Full-size product image' })).toBeInTheDocument();
  });
});

describe('one gallery for every product surface', () => {
  it('accepts the shapes the catalogue actually stores', () => {
    const { unmount } = mount({ images: [FIRST, SECOND] });
    expect(screen.getByRole('button', { name: `View image 2 of ${NAME}` })).toBeInTheDocument();
    unmount();

    const { unmount: unmount2 } = mount({ images: FIRST });
    expect(screen.getByAltText(NAME)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Product images' })).not.toBeInTheDocument();
    unmount2();

    mount({ images: [{ url: FIRST }, { secure_url: SECOND }] });
    expect(screen.getByRole('button', { name: `View image 2 of ${NAME}` })).toBeInTheDocument();
  });

  it('keeps a video in the rail and in the viewer', () => {
    const { container } = mount({ images: { images: [FIRST], videos: [CLIP] } });
    fireEvent.click(screen.getByRole('button', { name: `Play video 1 of ${NAME}` }));
    // A video has nothing to magnify, so no hover layer and no full-view link.
    expect(screen.queryByTestId('product-image-hover-zoom')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Click to see full view' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Open full-size image of ${NAME}` })).not.toBeInTheDocument();
    const video = container.querySelector('video') as HTMLVideoElement;
    expect(video).not.toBeNull();
    expect(video).toHaveAttribute('aria-label', `${NAME} video`);
    expect(video).toHaveAttribute('src', CLIP);
  });
});
