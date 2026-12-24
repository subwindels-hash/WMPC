import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { siteCss } from '@/components/homepage-builder/SiteStyle';
import SiteStylePanel from '@/components/homepage-builder/SiteStylePanel';
import api from '@/lib/api';

vi.mock('@/lib/api', () => ({ default: { get: vi.fn().mockResolvedValue({ data: { data: [{ id: 1, name: 'Ocean', config: { primaryColor: '#1a4f8b' } }] } }) } }));

const none = { font: '', textSize: '', brandColor: '', corners: '' } as const;

describe('site style', () => {
  it('writes no CSS until something is chosen', () => {
    expect(siteCss(undefined)).toBe('');
    expect(siteCss({ ...none })).toBe('');
  });

  it('styles only the public site, from fixed values', () => {
    const css = siteCss({ font: 'serif', textSize: 'large', brandColor: '#1a4f8b', corners: 'pill' });
    expect(css).toContain('Georgia');
    expect(css).toContain('--market-action: #1a4f8b');
    expect(css).toContain('border-radius: 9999px');
    for (const rule of css.split('\n')) expect(rule).toMatch(/^(\[data-wmpc-site\]|:root \{ font-size)/);
  });

  it('ignores values that are not on the list', () => {
    expect(siteCss({ ...none, brandColor: 'red}body{display:none', font: 'x' as never, corners: 'y' as never })).toBe('');
  });

  it('copies a colour from a Theme Studio theme', async () => {
    const onChange = vi.fn();
    render(<SiteStylePanel onChange={onChange} />);
    fireEvent.change(await screen.findByLabelText('Copy colour from a Theme Studio theme'), { target: { value: '#1a4f8b' } });
    expect(onChange).toHaveBeenCalledWith({ ...none, brandColor: '#1a4f8b' });
    expect(api.get).toHaveBeenCalledWith('/themes/packages');
  });
});
