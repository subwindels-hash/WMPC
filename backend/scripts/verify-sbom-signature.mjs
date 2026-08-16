#!/usr/bin/env node
/**
 * WMPC — SBOM signature verification (STEP 209 / STEP 231).
 *
 * Verifies docs/sbom/wmpc-sbom.json against docs/sbom/wmpc-sbom.json.sig
 * using a public key. Exit 0 = signature valid for the exact current
 * bytes; exit 1 = invalid/missing/mismatched.
 *
 * Key sources (first match wins):
 *   --key-file <path>                 PEM public key file
 *   WMPC_SBOM_PUBLIC_KEY              PEM public key (env)
 *   WMPC_SBOM_SIGNING_KEY             PEM private key (derives public — dev)
 *
 * Usage:
 *   WMPC_SBOM_PUBLIC_KEY="$(cat pub.pem)" node scripts/verify-sbom-signature.mjs
 *   node scripts/verify-sbom-signature.mjs --key-file pub.pem
 */
import { readFileSync, existsSync } from 'node:fs';
import { createHash, verify } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(__dirname, '..');
const BOM = path.join(BACKEND, 'docs', 'sbom', 'wmpc-sbom.json');
const SIG = `${BOM}.sig`;
const SHA = `${BOM}.sha256`;
const META = `${SIG}.meta.json`;

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function main() {
  const keyFile = argValue('--key-file');
  let key = keyFile ? readFileSync(keyFile, 'utf8') : process.env.WMPC_SBOM_PUBLIC_KEY ?? process.env.WMPC_SBOM_SIGNING_KEY;
  if (!key) {
    console.error('❌ No verification key: pass --key-file <pem> or set WMPC_SBOM_PUBLIC_KEY');
    process.exit(1);
  }
  for (const f of [BOM, SIG, SHA]) {
    if (!existsSync(f)) {
      console.error(`❌ ${path.relative(BACKEND, f)} missing — run sbom:sign first`);
      process.exit(1);
    }
  }

  const data = readFileSync(BOM);
  const sha256 = createHash('sha256').update(data).digest('hex');
  const recordedSha = readFileSync(SHA, 'utf8').trim();
  if (sha256 !== recordedSha) {
    console.error(`❌ Digest mismatch — the SBOM changed since signing (${recordedSha.slice(0, 12)}… != ${sha256.slice(0, 12)}…). Re-run sbom:sign.`);
    process.exit(1);
  }

  const signature = readFileSync(SIG, 'utf8').trim();
  let algorithm = 'sha256'; // default: RSA/EC
  if (existsSync(META)) {
    try {
      algorithm = JSON.parse(readFileSync(META, 'utf8')).algorithm === 'Ed25519' ? null : 'sha256';
    } catch {
      // ignore malformed meta; fall back to sha256
    }
  }

  let ok;
  try {
    if (algorithm === null) {
      // Ed25519: verify raw bytes
      ok = verify(null, data, key, Buffer.from(signature, 'base64'));
    } else {
      ok = verify('sha256', data, key, Buffer.from(signature, 'base64'));
    }
  } catch (err) {
    console.error(`❌ Verification failed: ${err.message}`);
    process.exit(1);
  }

  if (!ok) {
    console.error('❌ SIGNATURE INVALID — the SBOM bytes do not match the signature.');
    process.exit(1);
  }
  console.log(`✅ SBOM signature valid (sha256 ${sha256.slice(0, 16)}…)`);
}

main();
