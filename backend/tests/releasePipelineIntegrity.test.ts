import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import YAML from 'yaml';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const releaseWorkflow = YAML.parse(read('.github/workflows/release.yml'));
const ciWorkflow = YAML.parse(read('.github/workflows/ci.yml'));
const releaseSteps = releaseWorkflow.jobs.publish.steps as Array<Record<string, unknown>>;
const stepNamed = (name: string) => releaseSteps.find((step) => step.name === name);

/**
 * Guards for the two release-pipeline defects fixed on 2026-09-27.
 *
 * Both were the same shape: a pipeline that reported a capability it did not
 * have. Every assertion here was confirmed to fail against the code as it
 * stood before the fix.
 */
describe('release artifact pipeline', () => {
  /**
   * CI run 36321715468 (`main`, push) was green in every job. The `Release
   * artifacts` run it triggered, 36322578515, failed on BOTH matrix legs at
   * `Create GitHub build provenance attestation`:
   *
   *   Failed to persist attestation: Feature not available for user-owned
   *   private repositories.
   *
   * The images had already been pushed, so the failure cost no artifact — it
   * cost the SBOM evidence upload and the release summary (skipped as
   * downstream steps) and the entire staging deployment, which requires a
   * successful release run and was skipped as 36322913085. Run 36305685627
   * had failed identically five hours earlier, so this was not a one-off.
   */
  it('does not attempt a GitHub attestation the repository cannot be issued', () => {
    const attest = stepNamed('Create GitHub build provenance attestation');
    expect(attest, 'attestation step missing').toBeTruthy();
    expect(String(attest!.uses)).toMatch(/^actions\/attest-build-provenance@/);

    // Conditional on visibility alone. Attestation for a non-public
    // repository is an entitlement rather than a universal feature, so an
    // organisation-owned private repository without it fails exactly the same
    // way; a narrower `private && owner is a User` test would read as
    // precision and still break those releases. Written as a positive test
    // for `public` so an unexpected payload skips rather than fails.
    expect(String(attest!.if)).toContain("github.event.repository.visibility == 'public'");

    // A skipped step in a green run says nothing on its own.
    const notice = stepNamed('Note that GitHub-hosted provenance was not issued');
    expect(notice, 'the skipped path must announce itself').toBeTruthy();
    expect(String(notice!.run)).toContain('::notice');

    // Exact complements: the run always does one or the other, never both and
    // never neither.
    expect(String(notice!.if)).toContain("github.event.repository.visibility != 'public'");
  });

  it('still produces provenance on the path that works for this repository', () => {
    // Skipping the GitHub attestation must not mean shipping without
    // provenance. cosign keyless attestation reaches GHCR regardless of
    // repository visibility — it already carries the SPDX SBOM here — so the
    // SLSA predicate goes the same way, unconditionally.
    const build = stepNamed('Build SLSA provenance predicate');
    const attest = stepNamed('Attest SLSA provenance on immutable image digest');
    expect(build, 'SLSA predicate is never built').toBeTruthy();
    expect(attest, 'SLSA provenance is never attested').toBeTruthy();
    expect(build!.if, 'provenance must not be conditional').toBeUndefined();
    expect(attest!.if, 'provenance must not be conditional').toBeUndefined();
    expect(String(attest!.run)).toContain('--type slsaprovenance');
    expect(String(attest!.run)).toContain('$IMAGE@$DIGEST');
  });

  it('verifies the attestations it claims instead of asserting them in a summary', () => {
    // `ci-cd-runbook.md` tells operators to "verify both the signature and
    // attestations before promotion" and to treat missing provenance as
    // non-releasable. Nothing ran that verification; the workflow printed
    // "carries SPDX + GitHub provenance attestations" into the job summary
    // during the exact runs where the GitHub attestation had just failed.
    const verify = stepNamed('Verify the published digest carries its signature and attestations');
    expect(verify, 'nothing verifies the published digest').toBeTruthy();
    const script = String(verify!.run);
    expect(script).toContain('cosign verify \\');
    expect(script).toContain('cosign verify-attestation --type spdxjson');
    expect(script).toContain('cosign verify-attestation --type slsaprovenance');
    expect(script).toContain('--certificate-oidc-issuer');
    // Retry the registry read, never the verdict.
    expect(script).toContain('set -euo pipefail');
  });

  it('retains release evidence on every successful build', () => {
    const upload = stepNamed('Upload SBOM and provenance release evidence');
    expect(upload, 'SBOM/provenance evidence is never uploaded').toBeTruthy();
    expect(String((upload!.with as Record<string, string>).path)).toContain('.spdx.json');
    expect(String((upload!.with as Record<string, string>).path)).toContain('.provenance.json');
    expect((upload!.with as Record<string, string>)['retention-days']).toBe(90);

    // The upload and the summary must not sit downstream of a step that
    // cannot succeed for this repository — that is how 90-day SBOM retention
    // became a documented promise that produced nothing twice.
    const order = releaseSteps.map((step) => step.name);
    const unconditional = releaseSteps
      .filter((step) => step.if === undefined)
      .map((step) => step.name);
    expect(unconditional).toContain('Upload SBOM and provenance release evidence');
    expect(unconditional).toContain('Publish release summary');
    expect(order.indexOf('Verify the published digest carries its signature and attestations')).toBeLessThan(
      order.indexOf('Upload SBOM and provenance release evidence'),
    );
  });
});

describe('SLSA provenance predicate generator', () => {
  const script = path.join(root, 'scripts', 'ci', 'build-provenance-predicate.mjs');
  const complete = {
    GITHUB_SERVER_URL: 'https://github.com',
    GITHUB_REPOSITORY: 'subwindels-hash/WMPC',
    GITHUB_WORKFLOW_REF: 'subwindels-hash/WMPC/.github/workflows/release.yml@refs/heads/main',
    GITHUB_RUN_ID: '36322578515',
    GITHUB_RUN_ATTEMPT: '1',
    SOURCE_SHA: 'd215a094a1e55892c011c9e10519a2691ebcf826',
    IMAGE: 'ghcr.io/subwindels-hash/wmpc-backend',
    DIGEST: `sha256:${'a'.repeat(64)}`,
    COMPONENT: 'backend',
    DOCKERFILE: 'infra/docker/backend.Dockerfile',
    BUILD_STARTED_ON: '2026-09-27T13:29:38Z',
  };

  const run = (env: Record<string, string>, out: string) =>
    execFileSync('node', [script, '--out', out], {
      encoding: 'utf8',
      stdio: 'pipe',
      env: { PATH: process.env.PATH ?? '', ...env },
    });

  it('emits a SLSA v0.2 predicate bound to the built digest and source commit', () => {
    const out = path.join(root, 'backend', 'node_modules', '.cache-provenance-test.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    run(complete, out);
    const predicate = JSON.parse(fs.readFileSync(out, 'utf8'));

    expect(predicate.builder.id).toBe(`https://github.com/${complete.GITHUB_WORKFLOW_REF}`);
    expect(predicate.invocation.configSource.digest.sha1).toBe(complete.SOURCE_SHA);
    expect(predicate.invocation.configSource.entryPoint).toBe('.github/workflows/release.yml');
    expect(predicate.materials[0].digest.sha1).toBe(complete.SOURCE_SHA);
    expect(predicate.metadata.buildStartedOn).toBe(complete.BUILD_STARTED_ON);

    // The build reaches the network and is not bit-reproducible. Saying so is
    // the difference between provenance and a signed advertisement.
    expect(predicate.metadata.reproducible).toBe(false);
    expect(predicate.metadata.completeness).toEqual({ parameters: true, environment: false, materials: false });
    fs.rmSync(out, { force: true });
  });

  it('refuses to sign a predicate assembled from placeholders', () => {
    const out = path.join(root, 'backend', 'node_modules', '.cache-provenance-missing.json');
    for (const key of ['SOURCE_SHA', 'DIGEST', 'IMAGE', 'BUILD_STARTED_ON']) {
      const env = { ...complete } as Record<string, string>;
      delete env[key];
      expect(() => run(env, out), `${key} must be required`).toThrow();
    }
    expect(() => run({ ...complete, DIGEST: 'latest' }, out), 'a mutable tag is not a subject').toThrow();
    expect(() => run({ ...complete, SOURCE_SHA: 'd215a09' }, out), 'an abbreviated sha is not a material').toThrow();
    expect(fs.existsSync(out)).toBe(false);
  });
});

describe('release gate inventory strictness', () => {
  const gate = read('scripts/release-gate.mjs');

  /**
   * The script's own usage text, `documentation-governance-runbook.md` and a
   * test named "refuses to call a number verified when nothing measured it"
   * all stated that the release gate runs `--strict`. Criterion 14 built the
   * evidence flags and never passed it, so a failed artifact download
   * degraded silently to checking the eight derived values while still
   * printing "inventory N values confirmed".
   */
  it('passes --strict so an unmeasured number cannot be reported as verified', () => {
    const invocation = /verify-inventory\.mjs([^`]*)`/.exec(gate);
    expect(invocation, 'criterion 14 no longer invokes verify-inventory.mjs').toBeTruthy();
    expect(invocation![1]).toContain('--strict');
  });

  it('supplies all three measured values from a real run', () => {
    for (const flag of ['--backend-tests', '--frontend-tests', '--build-log']) {
      expect(gate, `${flag} evidence is not supplied`).toContain(flag);
    }
    // Criterion 4 already runs the backend suite and criterion 5 already runs
    // next build. Retaining their output is what lets --strict hold outside
    // CI without executing anything twice.
    expect(gate).toContain('stage.backendTests');
    expect(gate).toContain('stage.frontendBuild');
  });

  it('captures stderr from the commands it grades', () => {
    // sh() returned stdout only on success. vitest and Next.js report their
    // summaries on stderr, so a passing criterion 4 could never read its own
    // test count and always rendered "(? tests)".
    expect(gate).toContain('execSync(`${cmd} 2>&1`');
  });

  it('fails the CI job when the measured evidence never arrived', () => {
    // actions/download-artifact does not fail on a pattern that matches
    // nothing; it warns and succeeds.
    const steps = ciWorkflow.jobs['release-gate'].steps as Array<Record<string, unknown>>;
    const assertion = steps.find((step) => step.name === 'Assert the measured evidence actually arrived');
    expect(assertion, 'a silently empty artifact download must not reach the gate').toBeTruthy();
    for (const file of ['backend-tests.log', 'frontend-tests.log', 'frontend-build.log']) {
      expect(String(assertion!.run)).toContain(file);
    }
    const order = steps.map((step) => step.name);
    expect(order.indexOf('Download inventory evidence')).toBeLessThan(
      order.indexOf('Assert the measured evidence actually arrived'),
    );
    expect(order.indexOf('Assert the measured evidence actually arrived')).toBeLessThan(order.indexOf('Release gate'));
  });
});
