import { formatNaira, formatViewers, initials, productImage } from '../src/utils/format';

describe('format utils', () => {
  it('formats NGN with naira symbol', () => {
    expect(formatNaira(1250000)).toContain('1,250,000');
    expect(formatNaira(1250000)).toMatch(/^₦/);
  });

  it('formats viewer counts', () => {
    expect(formatViewers(1200)).toBe('1.2K');
    expect(formatViewers(850)).toBe('850');
  });

  it('builds initials', () => {
    expect(initials('Gadget World')).toBe('GW');
  });

  it('resolves product cover images from WMPC shapes', () => {
    expect(productImage({ images: { images: ['https://a.jpg'] } })).toBe('https://a.jpg');
    expect(productImage({ images: ['https://b.jpg'] })).toBe('https://b.jpg');
    expect(productImage({ image: 'https://c.jpg' })).toBe('https://c.jpg');
    expect(productImage(null)).toBeNull();
  });
});
