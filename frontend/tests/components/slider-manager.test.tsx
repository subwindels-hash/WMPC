import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import SliderView from '@/components/sliders/SliderView';
import SliderManager from '@/components/sliders/SliderManager';
import { newSlide, newSlider, previewSlider, slideState, type Slider } from '@/components/sliders/types';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));

const slide = (id: string, extra: Partial<ReturnType<typeof newSlide>> = {}) => ({ ...newSlide(), id, heading: `Slide ${id}`, ...extra });
const slider = (slides: Slider['slides'], display: Partial<Slider['display']> = {}): Slider => {
  const base = newSlider('Sale');
  return { ...base, slides, display: { ...base.display, ...display } };
};
const active = () => screen.getByRole('button', { name: /Show slide \d/, current: true }).getAttribute('aria-label');

describe('saved slider on the page', () => {
  it('shows only live slides, by priority', () => {
    const made = slider([slide('a'), slide('b', { priority: 3 }), slide('draft', { status: 'draft' }), slide('off', { active: false }),
      slide('old', { endsAt: '2001-01-01T00:00:00.000Z' }), slide('soon', { startsAt: '2099-01-01T00:00:00.000Z' })]);
    expect(previewSlider('slider:x', made).slides.map((s) => s.id)).toEqual(['b', 'a']);
    expect(made.slides.map((s) => slideState(s))).toEqual(['Live', 'Live', 'Draft', 'Inactive', 'Expired', 'Scheduled']);
  });

  it('offers a phone image to phones and the desktop image otherwise', () => {
    const made = previewSlider('slider:x', slider([slide('a', { imageUrl: '/wide.jpg', mobileImageUrl: '/tall.jpg', alt: 'Offer' })]));
    const live = render(<SliderView slider={made} />);
    expect(live.container.querySelector('source')).toHaveAttribute('srcset', '/tall.jpg');
    expect(screen.getByAltText('Offer')).toHaveAttribute('src', '/wide.jpg');
    live.unmount();
    render(<SliderView slider={made} device="mobile" />);
    expect(screen.getByAltText('Offer')).toHaveAttribute('src', '/tall.jpg');
  });

  it('moves with arrows, dots, swipes and the timer, and honours the settings', () => {
    vi.useFakeTimers();
    const made = previewSlider('slider:x', slider([slide('a'), slide('b'), slide('c')], { seconds: 4, transition: 'fade', pauseOnHover: true }));
    const view = render(<SliderView slider={made} />);
    const region = screen.getByRole('region', { name: 'Sale' });
    expect(active()).toBe('Show slide 1');
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(active()).toBe('Show slide 2');
    fireEvent.click(screen.getByRole('button', { name: 'Show slide 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(active()).toBe('Show slide 1'); // loops
    fireEvent.pointerDown(region, { clientX: 200 });
    fireEvent.pointerUp(region, { clientX: 50 });
    expect(active()).toBe('Show slide 2');
    act(() => { vi.advanceTimersByTime(4000); });
    expect(active()).toBe('Show slide 3');
    fireEvent.mouseEnter(region);
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(active()).toBe('Show slide 3');
    view.unmount();

    render(<SliderView slider={previewSlider('slider:x', slider([slide('a'), slide('b')], { autoplay: false, arrows: false, dots: false, swipe: false }))} />);
    expect(screen.queryByRole('button')).toBeNull();
    vi.useRealTimers();
  });

  it('stops showing a campaign that ends while the page is open', () => {
    vi.useFakeTimers();
    const made = previewSlider('slider:x', slider([slide('a'), slide('b', { endsAt: new Date(Date.now() + 20_000).toISOString() })], { autoplay: false }));
    const { container } = render(<SliderView slider={made} />);
    expect(container.querySelector('[data-slide="b"]')).not.toBeNull();
    act(() => { vi.advanceTimersByTime(31_000); });
    expect(container.querySelector('[data-slide="b"]')).toBeNull();
    vi.useRealTimers();
  });
});

describe('Slider & Carousel Manager', () => {
  const draft = slider([slide('a'), slide('b')]);
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation(async (url: string, config?: any) => {
      if (config?.params?.list === 'sliders') return { data: { data: [{ key: 'slider:x', name: 'Sale', slides: 2, placements: [], published: false, hasUnpublishedChanges: true, scheduled: false }] } };
      if (config?.params?.page === 'slider:x') return { data: { data: { draft, revision: 4, published: false, hasUnpublishedChanges: true, schedule: null, canPublish: true } } };
      return { data: { data: [] } };
    });
    api.put.mockImplementation(async (_url: string, body: any) => ({ data: { data: { revision: body.revision + 1, layout: body.layout } } }));
    api.post.mockResolvedValue({ data: { data: {} } });
  });

  it('edits, reorders and assigns a slider, then saves before publishing', async () => {
    render(<SliderManager />);
    fireEvent.click(await screen.findByRole('button', { name: /^Sale/ }));
    const slides = await screen.findByRole('list', { name: 'Slides' });
    fireEvent.click(within(slides).getByRole('button', { name: 'Move slide 2 up' }));
    fireEvent.change(screen.getByLabelText('Heading'), { target: { value: 'Big news' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Pages' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Homepage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/homepage-builder/publish', { revision: 5 }, { params: { page: 'slider:x' } }));
    const [url, body, config] = api.put.mock.calls[0]!;
    expect([url, config]).toEqual(['/admin/homepage-builder/draft', { params: { page: 'slider:x' } }]);
    expect(body.revision).toBe(4);
    expect(body.layout.slides.map((s: { id: string }) => s.id)).toEqual(['b', 'a']);
    expect(body.layout.slides[1].heading).toBe('Big news');
    expect(body.layout.placements).toEqual([{ page: '/', position: 'top' }]);
  });

  it('duplicates a slider without its page assignments', async () => {
    render(<SliderManager />);
    fireEvent.click(await screen.findByRole('button', { name: /^Sale/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate' }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [, body, config] = api.put.mock.calls[0]!;
    expect(config.params.page).toMatch(/^slider:[a-z0-9]+$/);
    expect(config.params.page).not.toBe('slider:x');
    expect(body).toMatchObject({ revision: 0, layout: { name: 'Sale copy', placements: [] } });
    expect(body.layout.slides).toHaveLength(2);
  });

  it('shows the server refusal to someone without access', async () => {
    api.get.mockRejectedValue({ response: { data: { error: { message: 'You do not have permission' } } } });
    render(<SliderManager />);
    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have permission');
  });
});
