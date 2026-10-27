import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import type { RequestHandler } from 'express';
import type { StorageEngine } from 'multer';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../config/env.js';
import { scanBufferForMalware } from '../services/malwareScanner.service.js';
import { parseByteRange } from '../utils/promotionalMedia.js';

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

const localStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, getStorageDir()),
  filename: (_req, file, cb) => cb(null, generatedFilename(file.originalname)),
});

const MAX_FILE_SIZE = 10 * 1024 * 1024;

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
