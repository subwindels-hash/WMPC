import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { env } from '../config/env.js';

// ---- File uploads (dev: local disk; S3/R2 adapter in production) ----
// Serves uploaded chat attachments / delivery proofs / avatars from
// {FILE_STORAGE_DIR}, exposed at /uploads via the API.
// NOTE: storage dir is resolved lazily (env must be loaded first — ESM
// hoists imports above dotenv.config()).

export function getStorageDir(): string {
  const dir = path.resolve(env.FILE_STORAGE_DIR);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, getStorageDir()),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).slice(0, 10);
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: 4 },
  fileFilter: (_req, file, cb) => {
    // Block executable/script payloads; allow common documents, images, audio, video
    const allowed = /^(image\/|application\/pdf|text\/plain|application\/json|audio\/|video\/)/;
    if (allowed.test(file.mimetype)) cb(null, true);
    else cb(new Error('File type not allowed'));
  },
});

export const storageDir = getStorageDir;
