import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { averageHash, hammingDistance } from '../src/services/imageSearch.service.js';

describe('image search — perceptual hashing', () => {
  // Gradient images (not solid colors — solid colors are the degenerate
  // case where every pixel equals the mean).
  async function gradientImage(direction: 'left-right' | 'top-bottom', color: 'red' | 'blue'): Promise<Buffer> {
    const width = 64;
    const height = 64;
    const pixels = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 3;
        const t = direction === 'left-right' ? x / width : y / height;
        const v = Math.round(t * 255);
        if (color === 'red') {
          pixels[i] = v;
          pixels[i + 1] = 255 - v;
          pixels[i + 2] = 128;
        } else {
          pixels[i] = 128;
          pixels[i + 1] = 255 - v;
          pixels[i + 2] = v;
        }
      }
    }
    return sharp(pixels, { raw: { width, height, channels: 3 } }).png().toBuffer();
  }

  it('produces a 64-bit hex hash', async () => {
    const hash = await averageHash(await gradientImage('left-right', 'red'));
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('identical images hash identically (distance 0)', async () => {
    const a = await averageHash(await gradientImage('left-right', 'red'));
    const b = await averageHash(await gradientImage('left-right', 'red'));
    expect(a).toBe(b);
    expect(hammingDistance(a, b)).toBe(0);
  });

  it('different images differ', async () => {
    const a = await averageHash(await gradientImage('left-right', 'red'));
    const b = await averageHash(await gradientImage('top-bottom', 'blue'));
    expect(a).not.toBe(b);
    expect(hammingDistance(a, b)).toBeGreaterThan(0);
  });

  it('resizing preserves similarity (same image, different size)', async () => {
    const original = await gradientImage('left-right', 'red');
    const small = await sharp(original).resize(16, 16).png().toBuffer();
    const large = await sharp(original).resize(128, 128).png().toBuffer();
    const a = await averageHash(small);
    const b = await averageHash(large);
    expect(hammingDistance(a, b)).toBeLessThanOrEqual(2);
  });
});
