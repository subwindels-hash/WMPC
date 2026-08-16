#!/usr/bin/env node
/**
 * WMPC — SBOM artifact signing (STEP 209 / STEP 231).
 *
 * Signs docs/sbom/wmpc-sbom.json with an organization private key and
 * writes a detached signature next to it:
 *
 *   docs/sbom/wmpc-sbom.json.sig      base64 PKCS#1/PKCS#8 signature (RSA)
 *                                     or raw signature (Ed25519)
 *   docs/sbom/wmpc-sbom.json.sha256   hex digest of the signed bytes
 *                                     (deterministic content anchor)
 *
 * Key sources (first match wins):
 *   --key-file <path>                 PEM private key file
 *   WMPC_SBOM_SIGNING_KEY             PEM private key (env)
 *
 * The signature covers the EXACT file bytes (sha256 pre-hash for RSA),
 * so any regeneration of the SBOM invalidates the signature until the
 * artifact is re-signed — the desired drift property.
 *
 * Usage:
 *   WMPC_SBOM_SIGNING_KEY="$(cat key.pem)" node scripts/sign-sbom.mjs
 *   node scripts/sign-sbom.mjs --key-file key.pem
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash, sign } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(__dirname, '..');
const BOM = path.join(BACKEND, 'docs', 'sbom', 'wmpc-sbom.json');
const OUT_SIG = `${BOM}.sig`;
const OUT_SHA = `${BOM}.sha256`;

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function main() {
  const keyFile = argValue('--key-file');
  const keyPem = keyFile ? readFileSync(keyFile, 'utf8') : process.env.WMPC_SBOM_SIGNING_KEY;
  if (!keyPem) {
    console.error('❌ No signing key: pass --key-file <pem> or set WMPC_SBOM_SIGNING_KEY');
    process.exit(1);
  }
  if (!existsSync(BOM)) {
    console.error(`❌ ${BOM} not found — run sbom:generate first`);
    process.exit(1);
  }

  const data = readFileSync(BOM);
  const sha256 = createHash('sha256').update(data).digest('hex');

  // Auto-detect algorithm from the PEM header; RSA signs the sha256 digest
  // (standard RSASSA-PKCS1-v1_5), Ed25519 signs the raw bytes.
  const alg = /-----BEGIN (?:RSA |EC |)PRIVATE KEY-----/.test(keyPem)
    ? keyPem.includes('BEGIN RSA PRIVATE KEY') || keyPem.includes('BEGIN PRIVATE KEY')
      ? (() => {
          const header = keyPem.match(/-----BEGIN ([A-Z ]+) PRIVATE KEY-----/)?.[1] ?? '';
          return /RSA/.test(header) ? 'rsa' : 'ec';
        })()
      : 'rsa'
    : 'ed25519';

  let signature;
  if (alg === 'ed25519') {
    signature = sign(null, data, keyPem).toString('base64');
  } else if (alg === 'rsa') {
    signature = sign('sha256', data, keyPem).toString('base64');
  } else {
    // EC keys: sign the sha256 digest with ECDSA-SHA256
    signature = sign('sha256', data, keyPem).toString('base64');
  }

  const meta = {
    artifact: 'docs/sbom/wmpc-sbom.json',
    algorithm: alg === 'ed25519' ? 'Ed25519' : alg === 'rsa' ? 'RSASSA-PKCS1-v1_5' : 'ECDSA-SHA256',
    digest: { algorithm: 'SHA-256', value: sha256 },
    signedAt: new Date().toISOString(),
    verifier: 'node scripts/verify-sbom-signature.mjs',
  };

  writeFileSync(OUT_SIG, signature + '\n');
  writeFileSync(OUT_SHA, sha256 + '\n');
  writeFileSync(`${OUT_SIG}.meta.json`, JSON.stringify(meta, null, 2) + '\n');

  console.log(`✅ Signed ${path.relative(BACKEND, BOM)}`);
  console.log(`   algorithm : ${meta.algorithm}`);
  console.log(`   sha256    : ${sha256.slice(0, 16)}…`);
  console.log(`   signature : ${path.relative(BACKEND, OUT_SIG)}`);
  console.log(`   meta      : ${path.relative(BACKEND, `${OUT_SIG}.meta.json`)}`);
}

main();
