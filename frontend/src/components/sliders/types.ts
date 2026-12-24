/** Saved sliders. Mirrors `sliderSchema` on the server, which validates every write. */
import type { Device } from '@/components/homepage-builder/types';

export type PerDevice<T> = Record<Device, T>;
export interface Point { x: number; y: number }

export interface Slide {
  id: string;
  status: 'draft' | 'published';
  active: boolean;
  startsAt: string;
  endsAt: string;
  priority: number;
  eyebrow: string; heading: string; description: string; buttonLabel: string; url: string;
  campaign: { source: string; medium: string; name: string };
  imageUrl: string; mobileImageUrl: string; videoUrl: string; alt: string;
  focus: PerDevice<Point>;
  fit: 'cover' | 'contain';
  background: string;
  overlay: { type: 'none' | 'solid' | 'gradient'; color: string; opacity: number; angle: number };
  font: '' | 'system' | 'serif' | 'mono';
  headingColor: string; textColor: string;
  align: 'left' | 'center' | 'right';
  textWidth: PerDevice<number>;
  textPosition: PerDevice<Point>;
  buttonPosition: PerDevice<Point> | null;
  buttonColor: string; buttonTextColor: string;
}

export interface SliderDisplay {
  autoplay: boolean; seconds: number; speed: number;
  transition: 'slide' | 'fade';
  arrows: boolean; dots: boolean; pauseOnHover: boolean; swipe: boolean; loop: boolean;
  height: PerDevice<number>;
  perView: PerDevice<number>;
  gap: number; maxWidth: number; radius: number; spacing: number;
  animation: 'none' | 'fade' | 'rise' | 'zoom';
  hideOn: PerDevice<boolean>;
}

export interface Placement { page: string; position: 'top' | 'bottom' }
export interface Slider { version: 1; name: string; slides: Slide[]; placements: Placement[]; display: SliderDisplay }

/** What visitors receive: only the slides that are live. */
export interface PublicSlider {
  key: string; name: string; position: 'top' | 'bottom'; display: SliderDisplay;
  slides: Array<Omit<Slide, 'status' | 'active' | 'priority' | 'campaign'>>;
}

export interface SliderSummary {
  key: string; name: string; slides: number; placements: Placement[];
  published: boolean; hasUnpublishedChanges: boolean; scheduled: boolean; updatedAt: string;
}

const each = <T,>(desktop: T, tablet: T, mobile: T): PerDevice<T> => ({ desktop, tablet, mobile });
const shortId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const newSliderKey = () => `slider:${shortId()}`;
export const newSlideId = () => `slide-${shortId()}`;

export const newSlide = (): Slide => ({
  id: newSlideId(), status: 'published', active: true, startsAt: '', endsAt: '', priority: 0,
  eyebrow: '', heading: 'Your headline', description: '', buttonLabel: '', url: '',
  campaign: { source: '', medium: '', name: '' },
  imageUrl: '', mobileImageUrl: '', videoUrl: '', alt: '',
  focus: each({ x: 50, y: 50 }, { x: 50, y: 50 }, { x: 50, y: 50 }), fit: 'cover', background: '#1e293b',
  overlay: { type: 'gradient', color: '#000000', opacity: 55, angle: 90 },
  font: '', headingColor: '#ffffff', textColor: '#ffffff', align: 'left',
  textWidth: each(50, 65, 90), textPosition: each({ x: 0, y: 50 }, { x: 0, y: 50 }, { x: 0, y: 50 }),
  buttonPosition: null, buttonColor: '#8c6908', buttonTextColor: '#ffffff',
});

export const newSlider = (name: string): Slider => ({
  version: 1, name, slides: [newSlide()], placements: [],
  display: {
    autoplay: true, seconds: 6, speed: 500, transition: 'slide', arrows: true, dots: true, pauseOnHover: true, swipe: true, loop: true,
    height: each(420, 340, 280), perView: each(1, 1, 1), gap: 12, maxWidth: 1540, radius: 12, spacing: 12, animation: 'rise',
    hideOn: each(false, false, false),
  },
});

/** The draft as visitors would see it, for the preview. Drafts and paused slides are left out. */
export function previewSlider(key: string, slider: Slider, now = Date.now()): PublicSlider {
  return {
    key, name: slider.name, position: 'top', display: slider.display,
    slides: slider.slides
      .filter((s) => s.status === 'published' && s.active && (!s.startsAt || Date.parse(s.startsAt) <= now) && (!s.endsAt || Date.parse(s.endsAt) > now))
      .sort((a, b) => b.priority - a.priority),
  };
}

export function slideState(slide: Slide, now = Date.now()): 'Draft' | 'Inactive' | 'Scheduled' | 'Expired' | 'Live' {
  if (slide.status === 'draft') return 'Draft';
  if (!slide.active) return 'Inactive';
  if (slide.endsAt && Date.parse(slide.endsAt) <= now) return 'Expired';
  if (slide.startsAt && Date.parse(slide.startsAt) > now) return 'Scheduled';
  return 'Live';
}
