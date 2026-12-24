import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { Readable } from 'stream';
import sharp from 'sharp';
import type { RequestHandler } from 'express';
import type { StorageEngine } from 'multer';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../config/env.js';
import { scanBufferForMalware } from '../services/malwareScanner.service.js';
import { parseByteRange } from '../utils/promotionalMedia.js';
import { detectImageType } from '../utils/searchUploads.js';
import { createError } from './errorHandler.js';

// Local disk is deliberately development-only. Staging/production set
// STORAGE_PROVIDER=s3 and use the task role (AWS) or explicit endpoint
// credentials (R2/S3-compatible) without writing uploads to ephemeral disk.

export function getStorageDir(): string {
  const dir = path.resolve(env.FILE_STORAGE_DIR);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function generatedFilename(originalname: string): string {
  const ext = path.extname(originalname).replace(/[^.a-zA-Z0-9]/g, '').slice(0, 10);
  return `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
}

function objectKey(filename: string): string {
  const prefix = env.S3_PREFIX.replace(/^\/+|\/+$/g, '');
  return prefix ? `${prefix}/${filename}` : filename;
}

let s3Instance: S3Client | null = null;
function s3(): S3Client {
  if (!s3Instance) {
    s3Instance = new S3Client({
      region: env.AWS_REGION,
      ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true' } : {}),
    });
  }
  return s3Instance;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Local uploads are development-only, but they still pass through the same
 * malware verdict gate as S3. Buffer at most the configured upload limit so an
 * unscanned artifact is never briefly written to the served upload directory. */
export class LocalScannedStorage implements StorageEngine {
  constructor(
    private readonly scan = scanBufferForMalware,
    private readonly directory = getStorageDir,
  ) {}

  _handleFile(_req: Express.Request, file: Express.Multer.File, cb: (error?: Error | null, info?: Partial<Express.Multer.File>) => void): void {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cb(error);
    };
    file.stream.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_FILE_SIZE) {
        fail(createError(413, 'UPLOAD_TOO_LARGE', 'Upload exceeds the file size limit'));
        file.stream.resume();
        return;
      }
      if (!settled) chunks.push(chunk);
    });
    file.stream.once('error', fail);
    file.stream.once('end', () => {
      if (settled) return;
      if ((file.stream as typeof file.stream & { truncated?: boolean }).truncated)
        return fail(createError(413, 'UPLOAD_TOO_LARGE', 'Upload exceeds the file size limit'));
      const body = Buffer.concat(chunks, size);
      this.scan(body)
        .then((result) => {
          if (!result.clean) throw createError(422, 'MALWARE_DETECTED', 'Upload rejected by malware scanner');
          const filename = generatedFilename(file.originalname);
          const target = path.join(this.directory(), filename);
          return fs.promises.writeFile(target, body, { flag: 'wx', mode: 0o600 })
            .then(() => ({ filename, size, destination: this.directory(), path: target }));
        })
        .then((info) => {
          if (settled) return;
          settled = true;
          cb(null, info);
        })
        .catch(fail);
    });
  }

  _removeFile(_req: Express.Request, file: Express.Multer.File, cb: (error: Error | null) => void): void {
    if (!file.path) return cb(null);
    fs.promises.rm(file.path, { force: true }).then(() => cb(null)).catch(cb);
  }
}

class S3MulterStorage implements StorageEngine {
  _handleFile(_req: Express.Request, file: Express.Multer.File, cb: (error?: Error | null, info?: Partial<Express.Multer.File>) => void): void {
    const chunks: Buffer[] = [];
    let size = 0;
    file.stream.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
      size += chunk.length;
    });
    file.stream.once('error', cb);
    file.stream.once('end', () => {
      const filename = generatedFilename(file.originalname);
      const body = Buffer.concat(chunks);
      scanBufferForMalware(body)
        .then(() => s3().send(new PutObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: objectKey(filename),
          Body: body,
          ContentType: file.mimetype,
          ServerSideEncryption: env.S3_SERVER_SIDE_ENCRYPTION === 'none' ? undefined : 'AES256',
          Metadata: { originalname: encodeURIComponent(file.originalname).slice(0, 1000) },
        })))
        .then(() => cb(null, { filename, size, path: objectKey(filename) }))
        .catch((error: Error) => cb(error));
    });
  }

  _removeFile(_req: Express.Request, file: Express.Multer.File, cb: (error: Error | null) => void): void {
    if (!file.filename) return cb(null);
    s3().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey(file.filename) }))
      .then(() => cb(null))
      .catch((error: Error) => cb(error));
  }
}

const localStorage = new LocalScannedStorage();

const s3Storage = new S3MulterStorage();
const runtimeStorage: StorageEngine = {
  _handleFile(req, file, cb) {
    const selected = env.STORAGE_PROVIDER === 's3' ? s3Storage : localStorage;
    selected._handleFile(req, file, cb);
  },
  _removeFile(req, file, cb) {
    const selected = env.STORAGE_PROVIDER === 's3' ? s3Storage : localStorage;
    selected._removeFile(req, file, cb);
  },
};

export const upload = multer({
  storage: runtimeStorage,
  limits: { fileSize: MAX_FILE_SIZE, files: 4 },
  fileFilter: (_req, file, cb) => {
    // WebVTT is a text subtitle container, not an executable. The carousel's
    // folder-specific validator applies the exact MIME/extension allow-list
    // after multer has generated its safe storage filename.
    const allowed = /^(image\/|application\/pdf|text\/(plain|vtt)|application\/json|audio\/|video\/)/;
    if (allowed.test(file.mimetype)) cb(null, true);
    else cb(new Error('File type not allowed'));
  },
});

/** Artwork formats the promotional carousel accepts (modern formats first). */
export const PROMO_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;

/**
 * Promotional artwork upload: one image, 5 MiB.
 *
 * Deliberately narrower than the general `upload` middleware, which also
 * serves chat attachments and therefore accepts video/audio/PDF. A homepage
 * promotional card has no legitimate reason to store those, so the filter
 * rejects them before anything is written to disk or S3.
 */
export const imageUpload = multer({
  storage: runtimeStorage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if ((PROMO_IMAGE_MIME_TYPES as readonly string[]).includes(file.mimetype)) cb(null, true);
    else cb(new Error('Promotional artwork must be a JPEG, PNG, WebP or AVIF image'));
  },
});

// ------------------------------------------------------------------
// Verified public artwork (event covers).
//
// Narrower than `imageUpload`, which trusts the browser-declared MIME type:
// here the declared type must agree with the filename extension, with the
// magic bytes actually received, and the bytes must decode as an image of
// sane dimensions. Only then is the file handed to the normal local-disk /
// S3 (+ malware scan) storage, so nothing unverified is ever written and the
// `/uploads/<file>` URL returned to the client always renders.
// ------------------------------------------------------------------

export const VERIFIED_IMAGE_RULES = {
  'image/jpeg': { type: 'jpeg', extensions: ['.jpg', '.jpeg'] },
  'image/png': { type: 'png', extensions: ['.png'] },
  'image/webp': { type: 'webp', extensions: ['.webp'] },
  'image/avif': { type: 'avif', extensions: ['.avif'] },
} as const;
export type VerifiedImageMime = keyof typeof VERIFIED_IMAGE_RULES;
export const MAX_VERIFIED_IMAGE_BYTES = 5 * 1024 * 1024;
/** Longest accepted edge; rejects decompression-bomb style dimensions. */
export const MAX_VERIFIED_IMAGE_EDGE = 12_000;

const VERIFIED_IMAGE_TYPES_LABEL = 'JPEG, PNG, WebP or AVIF';

function verifiedImageRule(mime: string | undefined) {
  return Object.prototype.hasOwnProperty.call(VERIFIED_IMAGE_RULES, mime ?? '')
    ? VERIFIED_IMAGE_RULES[mime as VerifiedImageMime]
    : undefined;
}

/** Declared MIME type + filename extension agreement (cheap pre-filter). */
export function isAcceptedImageDeclaration(mime: string | undefined, originalname: string | undefined): boolean {
  const rule = verifiedImageRule(mime);
  const extension = path.extname(originalname ?? '').toLowerCase();
  return Boolean(rule && (rule.extensions as readonly string[]).includes(extension));
}

/** Authoritative content check: magic bytes, decodability and dimensions. */
export async function verifyImageBuffer(body: Buffer, declaredMime: string | undefined): Promise<void> {
  const rule = verifiedImageRule(declaredMime);
  if (!rule) {
    throw createError(415, 'UNSUPPORTED_MEDIA', `Upload a ${VERIFIED_IMAGE_TYPES_LABEL} image.`);
  }
  if (detectImageType(body) !== rule.type) {
    throw createError(415, 'IMAGE_CONTENT_MISMATCH', `The file content is not a valid ${VERIFIED_IMAGE_TYPES_LABEL} image.`);
  }
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(body).metadata();
  } catch {
    throw createError(422, 'IMAGE_UNREADABLE', 'The image could not be read. Re-export it and try again.');
  }
  if (!metadata.width || !metadata.height) {
    throw createError(422, 'IMAGE_UNREADABLE', 'The image could not be read. Re-export it and try again.');
  }
  if (metadata.width > MAX_VERIFIED_IMAGE_EDGE || metadata.height > MAX_VERIFIED_IMAGE_EDGE) {
    throw createError(422, 'IMAGE_DIMENSIONS_TOO_LARGE', `Images must be at most ${MAX_VERIFIED_IMAGE_EDGE}px on each side.`);
  }
}

// Parameter types come from multer's StorageEngine (Express' full Request),
// because the verified bytes are handed on to `runtimeStorage` unchanged.
type StorageRequest = Parameters<StorageEngine['_handleFile']>[0];

class VerifiedImageStorage implements StorageEngine {
  _handleFile(req: StorageRequest, file: Express.Multer.File, cb: (error?: Error | null, info?: Partial<Express.Multer.File>) => void): void {
    const chunks: Buffer[] = [];
    let settled = false;
    const finish = (error?: Error | null, info?: Partial<Express.Multer.File>) => {
      if (settled) return;
      settled = true;
      cb(error, info);
    };
    file.stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    file.stream.once('error', (error: Error) => finish(error));
    file.stream.once('end', () => {
      // Over the size limit busboy truncates the stream and multer reports
      // LIMIT_FILE_SIZE; never persist the partial bytes.
      if ((file.stream as Readable & { truncated?: boolean }).truncated) {
        finish(createError(413, 'UPLOAD_TOO_LARGE', `Images must be ${MAX_VERIFIED_IMAGE_BYTES / (1024 * 1024)} MB or smaller.`));
        return;
      }
      const body = Buffer.concat(chunks);
      verifyImageBuffer(body, file.mimetype)
        .then(() => runtimeStorage._handleFile(req, { ...file, stream: Readable.from([body]) }, finish))
        .catch((error: Error) => finish(error));
    });
  }

  _removeFile(req: StorageRequest, file: Express.Multer.File, cb: (error: Error | null) => void): void {
    runtimeStorage._removeFile(req, file, cb);
  }
}

const verifiedImageMulter = multer({
  storage: new VerifiedImageStorage(),
  limits: { fileSize: MAX_VERIFIED_IMAGE_BYTES, files: 1, fields: 8 },
  fileFilter: (_req, file, cb) => {
    if (isAcceptedImageDeclaration(file.mimetype, file.originalname)) cb(null, true);
    else cb(createError(415, 'UNSUPPORTED_MEDIA', `Upload a ${VERIFIED_IMAGE_TYPES_LABEL} image whose file extension matches its type.`));
  },
});

/**
 * Single verified image upload on `field`, with multer's own failures
 * translated into the standard WMPC error envelope (413/400) instead of 500.
 */
export function verifiedImageUpload(field = 'file'): RequestHandler {
  const single = verifiedImageMulter.single(field);
  return (req, res, next) => {
    single(req, res, (error: unknown) => {
      if (!error) return next();
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          return next(createError(413, 'UPLOAD_TOO_LARGE', `Images must be ${MAX_VERIFIED_IMAGE_BYTES / (1024 * 1024)} MB or smaller.`));
        }
        return next(createError(400, 'UPLOAD_FAILED', error.message));
      }
      return next(error);
    });
  };
}

// Maintains the existing /uploads/:filename contract while the S3 bucket stays
// private. CloudFront can replace this API proxy later without changing stored
// URLs. Streaming avoids loading downloaded objects into application memory.
export const serveUpload: RequestHandler = async (req, res, next) => {
  if (env.STORAGE_PROVIDER !== 's3') {
    return next();
  }
  try {
    const filename = path.basename(req.params.filename ?? '');
    if (!filename) return res.status(404).end();
    // Browsers seek MP4/WebM with byte-range requests. Forward the range to
    // S3 instead of downloading the entire private object for every seek.
    // Local development's express.static already supports ranges.
    const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    const validRange = rawRange && (
      parseByteRange(rawRange) !== null || /^bytes=-\d+$/.test(rawRange)
    );
    const object = await s3().send(new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey(filename),
      ...(validRange ? { Range: rawRange } : {}),
    }));
    if (object.ContentType) res.type(object.ContentType);
    if (object.ContentLength !== undefined) res.setHeader('Content-Length', String(object.ContentLength));
    if (object.ETag) res.setHeader('ETag', object.ETag);
    res.setHeader('Accept-Ranges', 'bytes');
    if (object.ContentRange && validRange) {
      res.status(206);
      res.setHeader('Content-Range', object.ContentRange);
    }
    res.setHeader('Cache-Control', object.CacheControl ?? 'public, max-age=604800, immutable');
    const body = object.Body as NodeJS.ReadableStream | undefined;
    if (!body?.pipe) return res.status(404).end();
    body.on('error', next);
    body.pipe(res);
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404 || status === 403) return res.status(404).end();
    next(error);
  }
};

export const storageDir = getStorageDir;

/**
 * Product Management Engine — persist an in-memory buffer (e.g. a `sharp`
 * WebP variant or an export file) through the SAME storage as multipart
 * uploads (malware scan → local disk or private S3) and return the public
 * `/uploads/<file>` URL. Never introduces a second storage system.
 */
export async function storePublicBuffer(buffer: Buffer, extension: string, contentType: string): Promise<string> {
  const safeExt = extension.replace(/[^.a-zA-Z0-9]/g, '').slice(0, 10) || '.bin';
  const filename = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${safeExt.startsWith('.') ? safeExt : `.${safeExt}`}`;
  await scanBufferForMalware(buffer);
  if (env.STORAGE_PROVIDER === 's3') {
    await s3().send(new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey(filename),
      Body: buffer,
      ContentType: contentType,
      ServerSideEncryption: env.S3_SERVER_SIDE_ENCRYPTION === 'none' ? undefined : 'AES256',
      CacheControl: 'public, max-age=604800, immutable',
    }));
  } else {
    await fs.promises.writeFile(path.join(getStorageDir(), filename), buffer);
  }
  return `/uploads/${filename}`;
}

/** Only a server-derived tenant, release UUID and verified digest may name a
 * package. Never place it below the public /uploads directory or S3 prefix. */
export async function storePrivateFile(buffer: Buffer, tenant: number, id: string, digest: string, purpose: 'releases' | 'support' | 'digital' | 'automotive' | 'supplier') {
  if (!Number.isSafeInteger(tenant) || !/^[0-9a-f-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(digest)
    || buffer.length === 0 || buffer.length > 16 * 1024 * 1024
    || crypto.createHash('sha256').update(buffer).digest('hex') !== digest) {
    throw createError(422,'PACKAGE_MISMATCH','Private file does not match its declared digest or size');
  }
  if (!env.MALWARE_SCAN_HOST && env.NODE_ENV !== 'test') {
    throw createError(503,'MALWARE_SCANNER_UNAVAILABLE','Private files require malware scanning');
  }
  const result = await scanBufferForMalware(buffer);
  if (!result.clean) throw createError(422,'MALWARE_DETECTED','Private file rejected');
  const scan = result.response === 'scanner-disabled-development' ? 'TEST_ONLY' : 'CLEAN';
  if (scan === 'TEST_ONLY' && env.NODE_ENV !== 'test') throw createError(503,'SCAN_REQUIRED','Scan required');
  const relative = `${purpose}/${tenant}/${id}/${digest}`;
  if (env.STORAGE_PROVIDER === 's3') {
    const bucket = process.env.LICENSE_PRIVATE_BUCKET;
    if (!bucket || bucket === env.S3_BUCKET || scan !== 'CLEAN') throw createError(503,'PRIVATE_STORAGE_REQUIRED','Configure dedicated private storage');
    await s3().send(new PutObjectCommand({ Bucket: bucket, Key: relative, Body: buffer,
      ServerSideEncryption: 'AES256', ContentType: 'application/octet-stream', CacheControl: 'private, no-store',
      ChecksumSHA256: Buffer.from(digest,'hex').toString('base64') }));
  } else {
    if (env.NODE_ENV === 'production') throw createError(503,'PRIVATE_STORAGE_REQUIRED','Private object storage required');
    const file = path.resolve('uploads-private',relative);
    if (file.startsWith(`${getStorageDir()}${path.sep}`)) throw createError(503,'PRIVATE_STORAGE_REQUIRED','Private storage overlaps public uploads');
    await fs.promises.mkdir(path.dirname(file),{ recursive: true, mode: 0o700 });
    const temp = `${file}.${crypto.randomUUID()}`;
    try {
      await fs.promises.writeFile(temp,buffer,{ flag: 'wx', mode: 0o600 });
      await fs.promises.rename(temp,file);
    } finally { await fs.promises.rm(temp,{ force: true }); }
  }
  return scan;
}

/** Read only after participant/entitlement checks. Never return a storage URL. */
export async function deletePrivateFile(tenant: number, id: string, digest: string, purpose: 'releases'|'support'|'digital'|'automotive'): Promise<void> {
  if (!Number.isSafeInteger(tenant) || !/^[0-9a-f-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(digest))
    throw createError(422, 'PRIVATE_FILE_INVALID', 'Invalid private file reference');
  const relative = `${purpose}/${tenant}/${id}/${digest}`;
  if (env.STORAGE_PROVIDER === 's3') {
    const bucket = process.env.LICENSE_PRIVATE_BUCKET;
    if (!bucket || bucket === env.S3_BUCKET) throw createError(503, 'PRIVATE_STORAGE_REQUIRED', 'Configure dedicated private storage');
    await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: relative }));
    return;
  }
  if (env.NODE_ENV === 'production') throw createError(503, 'PRIVATE_STORAGE_REQUIRED', 'Private object storage required');
  await fs.promises.rm(path.resolve('uploads-private', relative), { force: true });
}

export async function readPrivateFile(tenant: number, id: string, digest: string, size: number, purpose: 'support'|'releases'|'digital'|'automotive'|'supplier') {
  const unavailable = () => createError(503,'FILE_UNAVAILABLE','Private file unavailable');
  const maxSize = purpose === 'support' ? MAX_VERIFIED_IMAGE_BYTES : 16 * 1024 * 1024;
  if (!Number.isSafeInteger(tenant) || !/^[0-9a-f-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(digest)
    || !Number.isSafeInteger(size) || size<=0 || size > maxSize) throw unavailable();
  const relative = `${purpose}/${tenant}/${id}/${digest}`;
  let bytes: Buffer;
  if (env.STORAGE_PROVIDER === 's3') {
    const bucket = process.env.LICENSE_PRIVATE_BUCKET;
    if (!bucket || bucket === env.S3_BUCKET) throw unavailable();
    const result = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: relative, Range: `bytes=0-${size}` }),
      { abortSignal: AbortSignal.timeout(20000) });
    if (!result.Body || result.ContentLength !== size) {
      if (result.Body instanceof Readable) result.Body.destroy();
      throw unavailable();
    }
    bytes = Buffer.from(await result.Body.transformToByteArray());
  } else {
    if (env.NODE_ENV === 'production') throw unavailable();
    const file = path.resolve('uploads-private',relative);
    if ((await fs.promises.stat(file)).size!==size) throw unavailable();
    bytes = await fs.promises.readFile(file);
  }
  if (bytes.length !== size || crypto.createHash('sha256').update(bytes).digest('hex') !== digest) throw unavailable();
  return bytes;
}
