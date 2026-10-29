import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import sharp from 'sharp';
import {
  MAX_VERIFIED_IMAGE_BYTES,
  getStorageDir,
  isAcceptedImageDeclaration,
  verifiedImageUpload,
  verifyImageBuffer,
} from '../src/middleware/upload.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';

/**
 * Verified public artwork uploads (event covers).
 *
 * The browser-declared MIME type is attacker-controlled: the declared type
 * must agree with the extension and with the bytes actually received, the
 * bytes must decode with sane dimensions, and the size is capped. Nothing
 * that fails is ever written to storage.
 */
const png = (width = 64, height = 36) => sharp({ create: { width, height, channels: 3, background: '#e67817' } }).png().toBuffer();
const jpeg = () => sharp({ create: { width: 64, height: 36, channels: 3, background: '#232f3e' } }).jpeg().toBuffer();
const webp = () => sharp({ create: { width: 64, height: 36, channels: 3, background: '#37475a' } }).webp().toBuffer();

let server: Server;
let base = '';
const storageDir = getStorageDir();
let before = new Set<string>();

beforeAll(async () => {
  const app = express();
  app.post('/upload', verifiedImageUpload('file'), (req, res) => {
    const file = (req as { file?: { filename?: string; size?: number } }).file;
    res.status(201).json({ filename: file?.filename, size: file?.size });
  });
  app.use(globalErrorHandler);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address();
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function storedFiles(): Set<string> {
  return new Set(fs.existsSync(storageDir) ? fs.readdirSync(storageDir) : []);
}

function newFiles(): string[] {
  return [...storedFiles()].filter((file) => !before.has(file));
}

afterEach(() => {
  // Remove only what this test stored.
  for (const file of newFiles()) fs.rmSync(path.join(storageDir, file), { force: true });
});

async function upload(bytes: Buffer, name: string, type: string) {
  before = storedFiles();
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type }), name);
  const response = await fetch(`${base}/upload`, { method: 'POST', body: form });
  return { status: response.status, body: await response.json() as { filename?: string; size?: number; error?: { code: string; message: string } } };
}

describe('verified image upload — declaration pre-filter', () => {
  it('requires an allowed MIME type whose extension agrees', () => {
    expect(isAcceptedImageDeclaration('image/jpeg', 'Cover.JPG')).toBe(true);
    expect(isAcceptedImageDeclaration('image/jpeg', 'cover.jpeg')).toBe(true);
    expect(isAcceptedImageDeclaration('image/png', 'cover.png')).toBe(true);
    expect(isAcceptedImageDeclaration('image/webp', 'cover.webp')).toBe(true);
    expect(isAcceptedImageDeclaration('image/avif', 'cover.avif')).toBe(true);
    expect(isAcceptedImageDeclaration('image/png', 'cover.jpg')).toBe(false);
    expect(isAcceptedImageDeclaration('image/svg+xml', 'cover.svg')).toBe(false);
    expect(isAcceptedImageDeclaration('image/gif', 'cover.gif')).toBe(false);
    expect(isAcceptedImageDeclaration('image/png', 'cover.png.exe')).toBe(false);
    expect(isAcceptedImageDeclaration('toString', 'cover.png')).toBe(false);
    expect(isAcceptedImageDeclaration(undefined, undefined)).toBe(false);
  });
});

describe('verified image upload — content verification', () => {
  it('accepts real JPEG, PNG and WebP images', async () => {
    await expect(verifyImageBuffer(await jpeg(), 'image/jpeg')).resolves.toBeUndefined();
    await expect(verifyImageBuffer(await png(), 'image/png')).resolves.toBeUndefined();
    await expect(verifyImageBuffer(await webp(), 'image/webp')).resolves.toBeUndefined();
  });

  it('rejects bytes that do not match the declared type, corrupt images and extreme dimensions', async () => {
    await expect(verifyImageBuffer(await png(), 'image/jpeg')).rejects.toMatchObject({ statusCode: 415, code: 'IMAGE_CONTENT_MISMATCH' });
    await expect(verifyImageBuffer(Buffer.from('<?php echo 1; ?>'.padEnd(64)), 'image/png')).rejects.toMatchObject({ statusCode: 415 });
    const corrupt = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
    await expect(verifyImageBuffer(corrupt, 'image/png')).rejects.toMatchObject({ statusCode: 422, code: 'IMAGE_UNREADABLE' });
    await expect(verifyImageBuffer(await png(12_001, 2), 'image/png')).rejects.toMatchObject({ statusCode: 422, code: 'IMAGE_DIMENSIONS_TOO_LARGE' });
    await expect(verifyImageBuffer(await png(), 'image/gif')).rejects.toMatchObject({ statusCode: 415, code: 'UNSUPPORTED_MEDIA' });
  });
});

describe('verified image upload — HTTP behaviour and storage', () => {
  it('stores a valid image and returns the generated filename', async () => {
    const bytes = await png();
    const { status, body } = await upload(bytes, 'event-cover.png', 'image/png');
    expect(status).toBe(201);
    expect(body.filename).toMatch(/^\d+-[a-f0-9]{24}\.png$/);
    expect(newFiles()).toEqual([body.filename]);
    expect(fs.readFileSync(path.join(storageDir, body.filename!))).toEqual(bytes);
  });

  it('rejects disguised content without storing anything', async () => {
    const spoofed = await upload(Buffer.from('<script>alert(1)</script>'.padEnd(80)), 'cover.png', 'image/png');
    expect(spoofed.status).toBe(415);
    expect(spoofed.body.error?.code).toBe('IMAGE_CONTENT_MISMATCH');
    expect(newFiles()).toEqual([]);

    const pngAsJpeg = await upload(await png(), 'cover.jpg', 'image/jpeg');
    expect(pngAsJpeg.status).toBe(415);
    expect(newFiles()).toEqual([]);
  });

  it('rejects unsupported types and mismatched extensions before reading the body', async () => {
    const svg = await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'cover.svg', 'image/svg+xml');
    expect(svg.status).toBe(415);
    expect(svg.body.error?.code).toBe('UNSUPPORTED_MEDIA');

    const wrongExtension = await upload(await png(), 'cover.exe', 'image/png');
    expect(wrongExtension.status).toBe(415);
    expect(newFiles()).toEqual([]);
  });

  it('answers 413 for files over the size limit and keeps no partial file', async () => {
    const oversized = Buffer.concat([await png(), Buffer.alloc(MAX_VERIFIED_IMAGE_BYTES + 1)]);
    const { status, body } = await upload(oversized, 'huge.png', 'image/png');
    expect(status).toBe(413);
    expect(body.error?.code).toBe('UPLOAD_TOO_LARGE');
    expect(newFiles()).toEqual([]);
  });

  it('answers 422 for an image that cannot be decoded', async () => {
    const corrupt = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(256, 3)]);
    const { status, body } = await upload(corrupt, 'broken.jpg', 'image/jpeg');
    expect(status).toBe(422);
    expect(body.error?.code).toBe('IMAGE_UNREADABLE');
    expect(newFiles()).toEqual([]);
  });
});
