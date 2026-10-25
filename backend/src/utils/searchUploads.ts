/**
 * Unified search — upload hygiene for the image and voice modes.
 *
 * Two jobs, both server-side (a browser check is a convenience, never a
 * control):
 *
 *  1. PROVE the bytes are what the client claims. Multer's `file.mimetype` is
 *     attacker-controlled, so the real container is sniffed from magic bytes.
 *  2. NEUTRALISE the upload before anything else touches it. Images are
 *     re-encoded through sharp, which drops EXIF/GPS/camera metadata (privacy)
 *     and refuses polyglot payloads; audio is size-capped and never parsed.
 *
 * Uploaded files are processed in memory and are NOT written to disk or object
 * storage by the search surface — see ../../docs/SEARCH_AND_AI.md (retention).
 */
import sharp from 'sharp';
import { createError } from '../middleware/errorHandler.js';

export type SearchImageType = 'jpeg' | 'png' | 'webp' | 'gif' | 'avif' | 'bmp';

/** Container sniffing — the only mimetype the search pipeline trusts. */
export function detectImageType(buffer: Buffer): SearchImageType | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.subarray(0, 6).toString('latin1') === 'GIF87a' || buffer.subarray(0, 6).toString('latin1') === 'GIF89a') return 'gif';
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  // AVIF/HEIF: ISO-BMFF with an `ftyp` box carrying an AV1/HEIC brand.
  if (buffer.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('latin1');
    if (['avif', 'avis', 'mif1', 'msf1'].includes(brand)) return 'avif';
    if (['heic', 'heix', 'hevc', 'hevx'].includes(brand)) return null; // needs a licensed HEIF decoder
    if (brand === 'qt' || brand.startsWith('iP')) return null;
  }
  if (buffer.subarray(0, 2).toString('latin1') === 'BM') return 'bmp';
  return null;
}

/** Audio containers the browser MediaRecorder / native recorders produce. */
export type SearchAudioType = 'webm' | 'ogg' | 'mp4' | 'mpeg' | 'wav';

export function detectAudioType(buffer: Buffer): SearchAudioType | null {
  if (buffer.length < 12) return null;
  // RIFF....WAVE
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WAVE') return 'wav';
  // OggS (Opus in Ogg)
  if (buffer.subarray(0, 4).toString('latin1') === 'OggS') return 'ogg';
  // fLaC
  if (buffer.subarray(0, 4).toString('latin1') === 'fLaC') return null;
  // ISO-BMFF audio (Safari/iOS MediaRecorder → mp4a)
  if (buffer.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('latin1');
    if (['mp42', 'isom', 'iso2', 'M4A ', 'dash', 'mp41'].includes(brand)) return 'mp4';
  }
  // Matroska/WebM EBML header
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) return 'webm';
  // ID3 or an MPEG frame sync
  if (buffer.subarray(0, 3).toString('latin1') === 'ID3') return 'mpeg';
  if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return 'mpeg';
  return null;
}

export interface PreparedSearchImage {
  /** Re-encoded pixels — metadata-free, bounded, safe to hash or OCR. */
  buffer: Buffer;
  type: SearchImageType;
  width: number;
  height: number;
  /** True when EXIF/metadata was present in the original upload. */
  metadataStripped: boolean;
}

/** Longest edge accepted for search uploads (keeps hashing/decoding bounded). */
export const SEARCH_IMAGE_MAX_EDGE = 2048;

/**
 * Validate + sanitise an image-search upload.
 *
 * Throws a 400/413/415 with a message a shopper can act on. The returned
 * buffer is a re-encoded JPEG/PNG: original bytes (and their metadata) never
 * reach the visual index, the OCR provider or a log line.
 */
export async function prepareSearchImage(
  buffer: Buffer,
  options: { maxBytes: number; declaredMimetype?: string | null } = { maxBytes: 8 * 1024 * 1024 },
): Promise<PreparedSearchImage> {
  if (!buffer || buffer.length === 0) {
    throw createError(400, 'EMPTY_UPLOAD', 'The upload was empty. Choose a photo and try again.');
  }
  if (buffer.length > options.maxBytes) {
    throw createError(413, 'IMAGE_TOO_LARGE', `Image search accepts files up to ${Math.round(options.maxBytes / (1024 * 1024))} MB. Choose a smaller photo.`, {
      maxBytes: options.maxBytes,
    });
  }
  const type = detectImageType(buffer);
  if (!type) {
    throw createError(415, 'UNSUPPORTED_IMAGE', 'Use a JPEG, PNG, WebP, GIF, AVIF or BMP photo. iPhone HEIC photos need to be sent as JPEG (Camera → Formats → Most Compatible).', {
      declaredMimetype: options.declaredMimetype ?? null,
    });
  }

  const image = sharp(buffer, { failOn: 'none', limitInputPixels: 40_000_000 });
  let metadata: { width?: number; height?: number; exif?: Buffer; orientation?: number } = {};
  try {
    metadata = await image.metadata();
  } catch {
    throw createError(415, 'UNSUPPORTED_IMAGE', 'That file could not be decoded as an image.');
  }
  const width = Number(metadata.width ?? 0);
  const height = Number(metadata.height ?? 0);
  if (!width || !height || width < 16 || height < 16) {
    throw createError(400, 'IMAGE_TOO_SMALL', 'The image is too small to search with. Use a photo at least 16×16 pixels.');
  }

  // Re-encode: drops EXIF/GPS/ICC profiles, applies orientation, bounds the
  // longest edge. A white background flattens transparency so perceptual
  // hashing and barcode decoding see the same pixels a shopper sees.
  const pipeline = sharp(buffer, { failOn: 'none' })
    .rotate() // honour EXIF orientation before the metadata is discarded
    .resize(SEARCH_IMAGE_MAX_EDGE, SEARCH_IMAGE_MAX_EDGE, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' });
  const reencoded = type === 'png' || type === 'webp' || type === 'avif'
    ? await pipeline.png().toBuffer({ resolveWithObject: true })
    : await pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer({ resolveWithObject: true });

  return {
    buffer: reencoded.data,
    type,
    width: reencoded.info.width,
    height: reencoded.info.height,
    metadataStripped: Boolean(metadata.exif?.length || (metadata.orientation ?? 1) !== 1),
  };
}

/** Validate a voice-audio upload without parsing it (size + container only). */
export function prepareSearchAudio(
  buffer: Buffer,
  options: { maxBytes: number; declaredMimetype?: string | null } = { maxBytes: 8 * 1024 * 1024 },
): { buffer: Buffer; type: SearchAudioType; extension: string } {
  if (!buffer || buffer.length === 0) {
    throw createError(400, 'EMPTY_AUDIO', 'No audio was received. Record your search and try again.');
  }
  if (buffer.length > options.maxBytes) {
    throw createError(413, 'AUDIO_TOO_LARGE', `Voice search accepts recordings up to ${Math.round(options.maxBytes / (1024 * 1024))} MB. Record a shorter query.`, {
      maxBytes: options.maxBytes,
    });
  }
  const type = detectAudioType(buffer);
  if (!type) {
    throw createError(415, 'UNSUPPORTED_AUDIO', 'That recording format is not supported. Use your browser or app recorder (WebM/Opus, MP4/AAC, OGG or WAV).', {
      declaredMimetype: options.declaredMimetype ?? null,
    });
  }
  const extension = type === 'webm' ? 'webm' : type === 'ogg' ? 'ogg' : type === 'mp4' ? 'm4a' : type === 'wav' ? 'wav' : 'mp3';
  return { buffer, type, extension };
}
