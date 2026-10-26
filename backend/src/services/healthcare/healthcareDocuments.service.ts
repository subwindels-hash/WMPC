// ============================================================
// WMPC — Encrypted healthcare document storage
//
// Prescription scans, pharmacy permits and professional licences are NOT
// uploaded to the public uploads directory (`/uploads` is served statically).
// They are encrypted client-side (AES-256-GCM, see healthcareCrypto) and
// written to a private location:
//
//   • local / self-hosted: HEALTHCARE_DOCUMENT_DIR, created with mode 0700,
//     never statically mounted;
//   • object storage: the same encrypted envelope is PUT to the private bucket
//     with SSE enabled as defence in depth.
//
// The returned reference is opaque (`HDOC-<random>`), carries no patient or
// provider identity, and is resolvable only through an authorised endpoint
// that writes a healthcare_access_logs row.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../../config/env.js';
import { createError } from '../../middleware/errorHandler.js';
import {
  healthDocumentRef,
  healthDigest,
  openHealthDocument,
  sealHealthDocument,
} from './healthcareCrypto.service.js';

const REF_PATTERN = /^HDOC-[A-F0-9]{32}$/;

let s3Client: S3Client | null = null;
function s3(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.AWS_REGION,
      ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true' } : {}),
    });
  }
  return s3Client;
}

function documentDir(): string {
  const dir = path.resolve(env.HEALTHCARE_DOCUMENT_DIR);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function objectKey(ref: string): string {
  const prefix = env.S3_PREFIX.replace(/^\/+|\/+$/g, '');
  return prefix ? `${prefix}/healthcare/${ref}.bin` : `healthcare/${ref}.bin`;
}

function assertRef(ref: string): void {
  if (!REF_PATTERN.test(ref)) {
    // A malformed reference is treated exactly like a missing document: no
    // confirmation that anything exists behind a guessed path.
    throw createError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }
}

export interface StoredHealthcareDocument {
  ref: string;
  sha256: string;
  size: number;
  mime: string;
}

/** Encrypt and store one document. The plaintext never touches disk. */
export async function storeHealthcareDocument(input: {
  buffer: Buffer;
  mime: string;
  maxBytes?: number;
}): Promise<StoredHealthcareDocument> {
  const max = input.maxBytes ?? 10 * 1024 * 1024;
  if (!input.buffer?.length) throw createError(400, 'DOCUMENT_EMPTY', 'The uploaded document is empty');
  if (input.buffer.length > max) {
    throw createError(413, 'DOCUMENT_TOO_LARGE', `Documents must be ${Math.floor(max / (1024 * 1024))} MB or smaller`);
  }
  const allowed = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif)|text\/plain)$/i;
  if (!allowed.test(input.mime)) {
    throw createError(415, 'DOCUMENT_TYPE_NOT_ALLOWED', 'Only PDF, JPEG, PNG, WEBP, HEIC and plain-text documents are accepted');
  }
  const ref = healthDocumentRef();
  const { envelope, sha256 } = sealHealthDocument(input.buffer);
  if (env.STORAGE_PROVIDER === 's3') {
    await s3().send(new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey(ref),
      Body: envelope,
      ContentType: 'application/octet-stream',
      ServerSideEncryption: env.S3_SERVER_SIDE_ENCRYPTION === 'none' ? undefined : 'AES256',
      Metadata: { kind: 'healthcare-encrypted', sha256 },
    }));
  } else {
    const file = path.join(documentDir(), `${ref}.bin`);
    await fs.promises.writeFile(file, envelope, { mode: 0o600 });
  }
  return { ref, sha256, size: input.buffer.length, mime: input.mime };
}

/** Read and decrypt one document. Callers MUST authorise and audit the read. */
export async function readHealthcareDocument(ref: string): Promise<{ buffer: Buffer; size: number }> {
  assertRef(ref);
  let envelope: Buffer;
  try {
    if (env.STORAGE_PROVIDER === 's3') {
      const object = await s3().send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey(ref) }));
      const body = object.Body as { transformToByteArray?: () => Promise<Uint8Array> } | undefined;
      if (!body?.transformToByteArray) throw new Error('empty body');
      envelope = Buffer.from(await body.transformToByteArray());
    } else {
      envelope = await fs.promises.readFile(path.join(documentDir(), `${ref}.bin`));
    }
  } catch {
    throw createError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  }
  const buffer = openHealthDocument(envelope);
  return { buffer, size: buffer.length };
}

/** Remove a document (retention expiry or consent withdrawal). */
export async function deleteHealthcareDocument(ref: string): Promise<void> {
  assertRef(ref);
  if (env.STORAGE_PROVIDER === 's3') {
    await s3().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey(ref) }));
    return;
  }
  await fs.promises.rm(path.join(documentDir(), `${ref}.bin`), { force: true });
}

/** Integrity check without disclosing content: digest of the decrypted bytes. */
export async function verifyHealthcareDocument(ref: string, expectedSha256: string): Promise<boolean> {
  const { buffer } = await readHealthcareDocument(ref);
  return healthDigest(buffer) === expectedSha256;
}
