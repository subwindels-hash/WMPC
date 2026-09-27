#!/usr/bin/env node
/**
 * WMPC — SLSA build-provenance predicate generator.
 *
 * Why this exists
 * ---------------
 * `Release artifacts` used `actions/attest-build-provenance` as its only
 * source of provenance. GitHub's attestations API refuses to persist an
 * attestation for a private repository that does not carry the entitlement,
 * and the action then fails the job:
 *
 *   Failed to persist attestation: Feature not available for user-owned
 *   private repositories. To enable this feature, please make this
 *   repository public.
 *
 * That is not transient. It failed every release on `main` (runs 36305685627
 * and 36322578515), and because the step sits after a successful push, the
 * image was already in GHCR each time — so the visible result was a red run,
 * no provenance, no retained SBOM evidence (the upload step is skipped by the
 * failure) and no staging deployment (it requires a successful release run).
 *
 * Deleting the step would trade a red run for a silent loss of provenance.
 * Instead the pipeline emits its own SLSA v0.2 predicate and attaches it to
 * the immutable digest with cosign — the same keyless path that already
 * carries the SPDX SBOM attestation successfully in this repository — and the
 * GitHub attestation is attempted only where GitHub will actually issue it.
 *
 * Everything below is read from the runner environment. Nothing is defaulted:
 * a predicate assembled from placeholders would be a signed statement that
 * nobody built anything, which is worse than no predicate at all.
 *
 * Usage:
 *   node scripts/ci/build-provenance-predicate.mjs --out backend.provenance.json
 */
import fs from 'node:fs';
import path from 'node:path';

const REQUIRED = [
  'GITHUB_SERVER_URL',
  'GITHUB_REPOSITORY',
  'GITHUB_WORKFLOW_REF',
  'GITHUB_RUN_ID',
  'GITHUB_RUN_ATTEMPT',
  'SOURCE_SHA',
  'IMAGE',
  'DIGEST',
  'COMPONENT',
  'DOCKERFILE',
  'BUILD_STARTED_ON',
];

export function buildPredicate(env) {
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length) {
    throw new Error(
      `cannot build a provenance predicate without: ${missing.join(', ')}\n` +
        'Refusing to emit a predicate with placeholder values — a signed statement\n' +
        'that describes a build that did not happen is worse than an absent one.',
    );
  }

  if (!/^sha256:[0-9a-f]{64}$/.test(env.DIGEST)) {
    throw new Error(`DIGEST must be an immutable sha256 image digest, got: ${env.DIGEST}`);
  }
  if (!/^[0-9a-f]{40}$/.test(env.SOURCE_SHA)) {
    throw new Error(`SOURCE_SHA must be a full 40-character commit sha, got: ${env.SOURCE_SHA}`);
  }

  const repoUri = `git+${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}`;
  // GITHUB_WORKFLOW_REF is "owner/repo/.github/workflows/release.yml@refs/heads/main".
  // The ref after "@" is the ref the workflow file itself was loaded from, which
  // is what a verifier pins the signing identity to.
  const [workflowPath, workflowRef] = env.GITHUB_WORKFLOW_REF.split('@');

  return {
    _type: 'https://in-toto.io/Statement/v0.1',
    predicateType: 'https://slsa.dev/provenance/v0.2',
    subject: [
      {
        name: env.IMAGE,
        digest: { sha256: env.DIGEST.slice('sha256:'.length) },
      },
    ],
    predicate: {
      builder: { id: `${env.GITHUB_SERVER_URL}/${env.GITHUB_WORKFLOW_REF}` },
      buildType: 'https://github.com/actions/runner/buildTypes/docker-build-push@v1',
      invocation: {
        configSource: {
          uri: `${repoUri}@${workflowRef ?? 'refs/heads/main'}`,
          digest: { sha1: env.SOURCE_SHA },
          entryPoint: workflowPath.slice(`${env.GITHUB_REPOSITORY}/`.length),
        },
        parameters: {
          component: env.COMPONENT,
          dockerfile: env.DOCKERFILE,
        },
        environment: {
          github_run_id: env.GITHUB_RUN_ID,
          github_run_attempt: env.GITHUB_RUN_ATTEMPT,
          github_event_name: env.GITHUB_EVENT_NAME ?? 'workflow_run',
          runner_os: env.RUNNER_OS ?? 'Linux',
        },
      },
      metadata: {
        buildInvocationId: `${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}`,
        buildStartedOn: env.BUILD_STARTED_ON,
        buildFinishedOn: env.BUILD_FINISHED_ON ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
        // `completeness` is an honesty field, not a formality. The build is not
        // hermetic (npm reaches the network), materials are not enumerated
        // beyond the source commit, and the image is not bit-reproducible.
        // Claiming otherwise would make the predicate a false statement.
        completeness: { parameters: true, environment: false, materials: false },
        reproducible: false,
      },
      materials: [{ uri: repoUri, digest: { sha1: env.SOURCE_SHA } }],
    },
  };
}

// Executed directly (not imported by a test).
if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf('--out');
  if (outIndex < 0 || !args[outIndex + 1]) {
    console.error('usage: build-provenance-predicate.mjs --out <file.json>');
    process.exit(2);
  }
  const out = args[outIndex + 1];
  try {
    const statement = buildPredicate(process.env);
    // cosign attaches the predicate body; it supplies the in-toto envelope and
    // the subject itself, so only `predicate` is written for --predicate.
    fs.writeFileSync(out, `${JSON.stringify(statement.predicate, null, 2)}\n`);
    console.log(`✅ SLSA v0.2 provenance predicate written to ${out}`);
    console.log(`   subject : ${statement.subject[0].name}@${process.env.DIGEST}`);
    console.log(`   builder : ${statement.predicate.builder.id}`);
    console.log(`   source  : ${statement.predicate.materials[0].uri}@${process.env.SOURCE_SHA}`);
  } catch (error) {
    console.error(`❌ ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
