import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  detectAudioType,
  detectImageType,
  prepareSearchAudio,
  prepareSearchImage,
  SEARCH_IMAGE_MAX_EDGE,
} from '../src/utils/searchUploads.js';

/**
 * Unified search — server-side upload hygiene (modes 2 and 3).
 *
 * The declared mimetype is attacker-controlled, so these tests assert the
 * authoritative checks: magic-byte sniffing, size caps, EXIF/GPS stripping and
 * edge bounding. Every rejection carries a message a shopper can act on.
 */
const jpeg = (width = 40, height = 30) =>
  sharp({ create: { width, height, channels: 3, background: '#4a7fb5' } }).jpeg().toBuffer();

describe('search uploads — container sniffing', () => {
  it('identifies real image containers and refuses everything else', async () => {
    expect(detectImageType(await jpeg())).toBe('jpeg');
    expect(detectImageType(await sharp({ create: { width: 20, height: 20, channels: 3, background: '#fff' } }).png().toBuffer())).toBe('png');
    expect(detectImageType(await sharp({ create: { width: 20, height: 20, channels: 3, background: '#fff' } }).webp().toBuffer())).toBe('webp');
    expect(detectImageType(Buffer.from('GIF89a......'))).toBe('gif');
    expect(detectImageType(Buffer.from('<?php echo "not an image"; ?>'))).toBeNull();
    expect(detectImageType(Buffer.from('MZ............'))).toBeNull();
    expect(detectImageType(Buffer.alloc(4))).toBeNull();
  });

  it('identifies recorder audio containers', () => {
    const ebml = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(32)]);
    const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(32)]);
    const ogg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(32)]);
    const mp4 = Buffer.concat([Buffer.alloc(4), Buffer.from('ftyp'), Buffer.from('mp42'), Buffer.alloc(32)]);
    expect(detectAudioType(ebml)).toBe('webm');
    expect(detectAudioType(wav)).toBe('wav');
    expect(detectAudioType(ogg)).toBe('ogg');
    expect(detectAudioType(mp4)).toBe('mp4');
    // A JPEG is not audio, however it is labelled.
    expect(detectAudioType(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(32)]))).toBeNull();
  });
});

describe('search uploads — image preparation', () => {
  it('accepts a normal photo and bounds the longest edge', async () => {
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#222' } }).jpeg().toBuffer();
    const prepared = await prepareSearchImage(big, { maxBytes: 8 * 1024 * 1024 });
    expect(prepared.type).toBe('jpeg');
    expect(Math.max(prepared.width, prepared.height)).toBeLessThanOrEqual(SEARCH_IMAGE_MAX_EDGE);
    expect(prepared.buffer.length).toBeGreaterThan(0);
  });

  it('strips EXIF/GPS metadata so a photo never leaks a location', async () => {
    const exif = Buffer.from(
      '457869f6000249492a000800000001000100100100000026000000' + '00'.repeat(16),
      'hex',
    );
    const withExif = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#7a5' } })
      .jpeg()
      .toBuffer()
      .then((buffer) => sharp(buffer).withExif({ IFD0: { Copyright: 'WMPC test', ImageDescription: 'GPS-tagged shot' } }).jpeg().toBuffer())
      .catch(async () => {
        // withExif is unavailable on older sharp builds: fall back to a raw
        // APP1 append, which the re-encode must drop all the same.
        const base = await jpeg(60, 40);
        return Buffer.concat([base.subarray(0, 2), Buffer.from([0xff, 0xe1]), Buffer.from([0, exif.length + 2]), exif, base.subarray(2)]);
      });

    const prepared = await prepareSearchImage(withExif, { maxBytes: 8 * 1024 * 1024 });
    const meta = await sharp(prepared.buffer).metadata();
    expect(meta.exif).toBeUndefined();
    expect(prepared.width).toBeGreaterThan(0);
  });

  it('rejects oversized uploads with 413 and a real limit', async () => {
    const buffer = await jpeg(200, 200);
    await expect(prepareSearchImage(buffer, { maxBytes: 64 })).rejects.toMatchObject({
      statusCode: 413,
      code: 'IMAGE_TOO_LARGE',
    });
  });

  it('rejects a non-image (415) and an empty upload (400)', async () => {
    await expect(prepareSearchImage(Buffer.from('this is definitely not a picture'), { maxBytes: 8 * 1024 * 1024 }))
      .rejects.toMatchObject({ statusCode: 415, code: 'UNSUPPORTED_IMAGE' });
    await expect(prepareSearchImage(Buffer.alloc(0), { maxBytes: 8 * 1024 * 1024 }))
      .rejects.toMatchObject({ statusCode: 400, code: 'EMPTY_UPLOAD' });
  });

  it('rejects an image too small to search with', async () => {
    const tiny = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#000' } }).png().toBuffer();
    await expect(prepareSearchImage(tiny, { maxBytes: 8 * 1024 * 1024 }))
      .rejects.toMatchObject({ statusCode: 400, code: 'IMAGE_TOO_SMALL' });
  });
});

describe('search uploads — audio preparation', () => {
  it('accepts a recorder clip and names the container it will send to STT', () => {
    const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4096)]);
    const prepared = prepareSearchAudio(webm, { maxBytes: 8 * 1024 * 1024 });
    expect(prepared.type).toBe('webm');
    expect(prepared.extension).toBe('webm');
  });

  it('rejects oversized recordings (413) and non-audio (415)', () => {
    expect(() => prepareSearchAudio(Buffer.alloc(2048), { maxBytes: 1024 })).toThrowError(
      expect.objectContaining({ statusCode: 413, code: 'AUDIO_TOO_LARGE' }),
    );
    const pngLike = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
    expect(() => prepareSearchAudio(pngLike, { maxBytes: 8 * 1024 * 1024 })).toThrowError(
      expect.objectContaining({ statusCode: 415, code: 'UNSUPPORTED_AUDIO' }),
    );
    expect(() => prepareSearchAudio(Buffer.alloc(0), { maxBytes: 8 * 1024 * 1024 })).toThrowError(
      expect.objectContaining({ statusCode: 400, code: 'EMPTY_AUDIO' }),
    );
  });
});
