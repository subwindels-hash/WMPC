import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const status = JSON.parse(read('docs/ops/production-status.json')) as {
  schemaVersion: number;
  asOf: string;
  releaseStatus: string;
  currentDirectivePhase: number;
  currentPhaseName: string;
  lastVerifiedCommit: string;
  sourceCommitUnderAssessment: string;
  hostedCi: {
    runId: number;
    url: string;
    workflowConclusion: string;
    billingAnnotation: string;
    runnerAssignedSubstantiveJobs: number;
    stepsExecutedInSubstantiveJobs: number;
    substantiveJobs: number;
    releaseGate: string;
    commit: string;
  };
  verifiedInventory: Record<string, number>;
  phases: Array<{ number: number; name: string; status: string }>;
  releaseBlockers: Array<{
    id: string;
    legacyId?: string;
    owner: string;
    status: string;
    action: string;
    requiredEvidence: string;
    evidence: string[];
    dependencies: string[];
    approvalRequirements: string[];
  }>;
  currentAssessment: {
    recommendation: string;
    readinessTiers: Record<string, string>;
    actions: { featureFreezeActive: boolean; capabilitiesActivated: string[] };
    githubActions: {
      visibleGitHubEnvironments: string[];
      stagingAndDrEnvironmentListed: boolean;
      assessmentPullRequest167: {
        number: number;
        url: string;
        state: string;
        isDraft: boolean;
        headCommitWithObservedRuns: string;
        merged: boolean;
        mergedAt: string;
        mergeCommit: string;
      };
      followUpAssessmentPullRequest168: {
        number: number;
        url: string;
        state: string;
        isDraft: boolean;
        headCommit: string;
        ciRun: {
          id: number;
          conclusion: string;
          substantiveJobs: number;
          runnerAssignedJobs: number;
          stepsExecuted: number;
          releaseGate: string;
          billingAnnotation: string;
          artifacts: unknown[];
        };
      };
      currentSourceCommitHostedChecks: {
        pullRequestHeadCommitWithObservedRuns: string;
        pullRequestState: string;
        hostedSubstantiveStepsExecuted: number;
        mergeTreeComparison: { sameTree: boolean; sourceTree: string; mergeTree: string };
        workflowRuns: Array<{ id: number; headSha: string; status: string; substantiveJobs?: number; stepsExecuted: number }>;
        latestWorkflowRuns: Array<{ id: number; headSha: string; status: string; substantiveJobs?: number; stepsExecuted: number }>;
        latestRunIds: number[];
      };
      environmentProtectionInventory: Array<{
        name: string;
        protectionRules: unknown[];
        canAdminsBypass: boolean;
        deploymentBranchPolicy: object | null;
      }>;
    };
  };
};

describe('current production documentation status', () => {
  it('is explicit that Phase 2 and NOT production-certified are the current state', () => {
    expect(status.schemaVersion).toBe(1);
    expect(status.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isFinite(Date.parse(status.asOf))).toBe(true);
    expect(status.releaseStatus).toBe('NOT_PRODUCTION_CERTIFIED');
    expect(status.currentDirectivePhase).toBe(2);
    expect(status.currentPhaseName).toMatch(/real staging infrastructure/i);
    expect(status.phases.map((phase) => phase.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(status.phases[0].status).toBe('BLOCKED_GITHUB_ACTIONS_BILLING');
    expect(status.phases[1].status).toBe('BLOCKED_AWS_ACCOUNT_AND_HOSTED_RUN');
    expect(status.currentAssessment.recommendation).toBe('NOT READY');
    expect(status.currentAssessment.readinessTiers.productionApproved).toBe('BLOCKED_NOT_APPROVED');
    expect(status.currentAssessment.actions.featureFreezeActive).toBe(true);
    expect(status.currentAssessment.actions.capabilitiesActivated).toEqual([]);
  });

  it('links the latest hosted attempt without treating it as a successful CI or staging certification', () => {
    expect(status.lastVerifiedCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(status.sourceCommitUnderAssessment).toBe('7e291d0094ce442eee5181338375b2337b73b53e');
    expect(status.hostedCi).toMatchObject({
      runId: 41951955661,
      workflowConclusion: 'FAILURE_BEFORE_RUNNER_ASSIGNMENT',
      runnerAssignedSubstantiveJobs: 0,
      stepsExecutedInSubstantiveJobs: 0,
      substantiveJobs: 7,
      releaseGate: 'SKIPPED',
      commit: '7e291d0094ce442eee5181338375b2337b73b53e',
    });
    expect(status.hostedCi.commit).toBe(status.sourceCommitUnderAssessment);
    expect(status.hostedCi.billingAnnotation).toMatch(/payments|spending limit/i);
    expect(status.hostedCi.url).toBe(`https://github.com/subwindels-hash/WMPC/actions/runs/${status.hostedCi.runId}`);
    expect(status.currentAssessment.githubActions.visibleGitHubEnvironments).toEqual(['provider-certification']);
    expect(status.currentAssessment.githubActions.stagingAndDrEnvironmentListed).toBe(false);
    expect(status.currentAssessment.githubActions.environmentProtectionInventory).toContainEqual(
      expect.objectContaining({
        name: 'provider-certification',
        protectionRules: [],
        canAdminsBypass: true,
        deploymentBranchPolicy: null,
      }),
    );
    expect(status.currentAssessment.githubActions.assessmentPullRequest167).toMatchObject({
      number: 167,
      state: 'MERGED',
      isDraft: false,
      headCommitWithObservedRuns: '91ad1a5ee35a2577fbec6d6d9dcd62d268f3f2b1',
      merged: true,
      mergedAt: '2026-11-05T01:57:18Z',
      mergeCommit: '7e291d0094ce442eee5181338375b2337b73b53e',
    });
    expect(status.currentAssessment.githubActions.followUpAssessmentPullRequest168).toMatchObject({
      number: 168,
      state: 'OPEN',
      isDraft: true,
      headCommit: 'c47f8d89bb87f915dac6b261b5938e08445ddbbc',
      ciRun: {
        id: 41954103259,
        conclusion: 'failure_before_runner_assignment',
        substantiveJobs: 7,
        runnerAssignedJobs: 0,
        stepsExecuted: 0,
        releaseGate: 'skipped',
        artifacts: [],
      },
    });
    expect(status.currentAssessment.githubActions.followUpAssessmentPullRequest168.ciRun.billingAnnotation).toMatch(/payments|spending limit/i);
    expect(status.lastRecordedHostedAttempt).toMatchObject({ runId: 41954103259, result: 'BLOCKED_ACCOUNT_BILLING' });
    expect(status.currentAssessment.githubActions.currentSourceCommitHostedChecks).toMatchObject({
      pullRequestHeadCommitWithObservedRuns: '91ad1a5ee35a2577fbec6d6d9dcd62d268f3f2b1',
      pullRequestState: 'MERGED',
      hostedSubstantiveStepsExecuted: 0,
      mergeTreeComparison: { sameTree: true, sourceTree: '563bb090c7202b649bd7b179d65d2c84b198f512', mergeTree: '563bb090c7202b649bd7b179d65d2c84b198f512' },
      latestRunIds: [41951955661, 41951966142, 41951974423],
      latestWorkflowRuns: [
        expect.objectContaining({ id: 41951955661, headSha: '7e291d0094ce442eee5181338375b2337b73b53e', substantiveJobs: 7, stepsExecuted: 0, releaseGate: 'SKIPPED' }),
        expect.objectContaining({ id: 41951966142, headSha: '7e291d0094ce442eee5181338375b2337b73b53e', status: 'SKIPPED', stepsExecuted: 0 }),
        expect.objectContaining({ id: 41951974423, headSha: '7e291d0094ce442eee5181338375b2337b73b53e', status: 'SKIPPED', stepsExecuted: 0 }),
      ],
    });
    const hostedEvidence = JSON.parse(read('docs/ops/evidence/github-pr-167-ci-2026-11-05.json')) as {
      hostedSubstantiveStepsExecuted: number;
      postMergeWorkflows: { status: string; mergeCommit: string; ciRunId: number; releaseArtifactsRunId: number; stagingRunId: number };
      rerunAttempts: Array<{ runId: number; result: string; httpStatus?: number }>;
      mergeTreeComparison: { sameTree: boolean; sourceTree: string; mergeTree: string };
      runs: Array<{ jobs: Array<{ stepsExecuted: number }> }>;
    };
    expect(hostedEvidence.hostedSubstantiveStepsExecuted).toBe(0);
    expect(hostedEvidence.postMergeWorkflows.status).toBe('POST_MERGE_CI_BILLING_BLOCKED_RELEASE_AND_STAGING_SKIPPED');
    expect(hostedEvidence.postMergeWorkflows).toMatchObject({ mergeCommit: status.sourceCommitUnderAssessment, ciRunId: 41951955661, releaseArtifactsRunId: 41951966142, stagingRunId: 41951974423 });
    expect(hostedEvidence.mergeTreeComparison).toMatchObject({ sameTree: true, sourceTree: '563bb090c7202b649bd7b179d65d2c84b198f512', mergeTree: '563bb090c7202b649bd7b179d65d2c84b198f512' });
    expect(hostedEvidence.rerunAttempts).toContainEqual(expect.objectContaining({ runId: 41951955661, result: 'BLOCKED_PERMISSION_403_NO_RERUN_CREATED', httpStatus: 403 }));
    expect(hostedEvidence.runs).toHaveLength(11);
    expect(hostedEvidence.runs.every((run) => run.jobs.every((job) => job.stepsExecuted === 0))).toBe(true);
    const followUpEvidence = JSON.parse(read('docs/ops/evidence/github-pr-168-ci-2026-11-05.json')) as {
      pullRequest: { number: number; state: string; isDraft: boolean; headCommit: string };
      run: {
        id: number;
        conclusion: string;
        jobs: Array<{ stepsExecuted: number; conclusion: string }>;
        billingAnnotation: string;
        artifacts: unknown[];
        logRetrieval: { result: string };
      };
    };
    expect(followUpEvidence.pullRequest).toMatchObject({
      number: 168, state: 'OPEN', isDraft: true, headCommit: 'c47f8d89bb87f915dac6b261b5938e08445ddbbc',
    });
    expect(followUpEvidence.run).toMatchObject({ id: 41954103259, conclusion: 'failure' });
    expect(followUpEvidence.run.jobs).toHaveLength(8);
    expect(followUpEvidence.run.jobs.filter((job) => job.conclusion === 'failure')).toHaveLength(7);
    expect(followUpEvidence.run.jobs.every((job) => job.stepsExecuted === 0)).toBe(true);
    expect(followUpEvidence.run.billingAnnotation).toMatch(/payments|spending limit/i);
    expect(followUpEvidence.run.artifacts).toEqual([]);
    expect(followUpEvidence.run.logRetrieval.result).toBe('FAILED_TO_DOWNLOAD_LOGS');
    const report = read('docs/ops/WMPC_PRODUCTION_CERTIFICATION_REPORT.md');
    expect(report).toContain('NOT READY');
    expect(report).toContain('NOT_PRODUCTION_CERTIFIED');
    expect(report).toContain(String(status.hostedCi.runId));
    expect(report).toContain('41948472178');
    expect(report).toContain('41951955661');
    expect(report).toContain('41954103259');
    expect(report).toContain('github-pr-168-ci-2026-11-05.json');
    expect(report).toContain('Resource not accessible by integration');
    expect(report).toMatch(/not passing or code-level CI results/i);
  });

  it('records current local typecheck, infrastructure outcomes, and each certification gate without promoting local evidence', () => {
    type Gate = {
      id: string;
      owner: string;
      status: string;
      implementationStatus: string;
      localVerification: string;
      sandboxVerification: string;
      stagingVerification: string;
      productionApproval: string;
      dependencies: string[];
      approvals: { required: string[]; obtained: string[]; status: string };
      evidence: string[];
    };
    type EvidenceStatus = {
      releaseStatus: string;
      currentAssessment: {
        localTests: {
          typescriptFullCheck: {
            status: string;
            sourceFiles: number;
            dependencyAwareProjects: number;
            exitCode: number;
            currentMergeCommitCoverage: { commit: string; status: string; reason: string };
            currentSourceCommitCoverage: { commit: string; status: string; reason: string };
            compiler: { strict: boolean; strictnessWeakened: boolean; diagnosticsSuppressed: boolean };
          };
          iacPolicyScan: {
            terraform: { resources: number; passedChecks: number; failedChecks: number; parserErrors: number };
            bootstrapCloudFormation: { resources: number; passedChecks: number; failedChecks: number; parserErrors: number };
          };
          terraformValidation: { status: string; planRun: boolean; init: { exitCode: number }; validate: { exitCode: number } };
          dependencyAudit: {
            status: string;
            after: {
              backend: { gate: string; high: number; critical: number };
              frontend: { gate: string; high: number; critical: number };
              mobile: { gate: string; high: number; critical: number; unregisteredHigh: number };
            };
            lockfileChanges: Array<{ workspace: string; package: string; before: string; after: string }>;
            packageManifestsChanged: boolean;
          };
        };
        certificationRequirements: Gate[];
      };
    };
    const evidence = JSON.parse(read('docs/ops/production-status.json')) as EvidenceStatus;
    const assessment = evidence.currentAssessment;
    expect(evidence.releaseStatus).toBe('NOT_PRODUCTION_CERTIFIED');
    expect(assessment.localTests.typescriptFullCheck).toMatchObject({
      status: 'PASS_CURRENT_BACKEND_SOURCE_LOCAL_ONLY',
      sourceFiles: 1040,
      dependencyAwareProjects: 252,
      exitCode: 0,
      currentMergeCommitCoverage: {
        commit: '7e291d0094ce442eee5181338375b2337b73b53e',
        status: 'PASS_BACKEND_SOURCE_LOCAL_ONLY',
        reason: expect.stringContaining('strict check completed with exit 0'),
      },
      currentSourceCommitCoverage: {
        commit: status.sourceCommitUnderAssessment,
        status: 'PASS_BACKEND_SOURCE_LOCAL_ONLY',
        reason: expect.stringContaining('backend/tsconfig.json changes'),
      },
      compiler: { strict: true, strictnessWeakened: false, diagnosticsSuppressed: false },
    });
    expect(assessment.localTests.iacPolicyScan.terraform).toMatchObject({
      resources: 134, passedChecks: 377, failedChecks: 4, parserErrors: 0,
    });
    expect(assessment.localTests.iacPolicyScan.bootstrapCloudFormation).toMatchObject({
      resources: 8, passedChecks: 39, failedChecks: 1, parserErrors: 0,
    });
    const checkovEvidence = JSON.parse(read('docs/ops/evidence/checkov-alb-https-remediation-2026-11-05.json')) as {
      currentWorkingTreeScan: {
        scanCommit: string;
        productionMergeCommit: string;
        infraSourceMatchesProductionMergeCommit: boolean;
        terraform: { passedChecks: number; failedChecks: number; failedFindings: Array<{ checkId: string; resource: string }> };
        cloudFormation: { passedChecks: number; failedChecks: number; failedFindings: Array<{ checkId: string; resource: string }> };
        noFindingsSuppressed: boolean;
        awsCallsOrDeployment: boolean;
      };
    };
    expect(checkovEvidence.currentWorkingTreeScan).toMatchObject({
      scanCommit: 'c47f8d89bb87f915dac6b261b5938e08445ddbbc',
      productionMergeCommit: '7e291d0094ce442eee5181338375b2337b73b53e',
      infraSourceMatchesProductionMergeCommit: true,
      terraform: { passedChecks: 377, failedChecks: 4 },
      cloudFormation: { passedChecks: 39, failedChecks: 1 },
      noFindingsSuppressed: true,
      awsCallsOrDeployment: false,
    });
    expect(checkovEvidence.currentWorkingTreeScan.terraform.failedFindings.map((finding) => finding.resource)).toEqual([
      'aws_lb_target_group.backend', 'aws_s3_bucket.uploads', 'aws_s3_bucket.audit_logs', 'aws_s3_bucket.audit_logs',
    ]);
    expect(checkovEvidence.currentWorkingTreeScan.cloudFormation.failedFindings).toEqual([
      expect.objectContaining({ checkId: 'CKV_AWS_18', resource: 'AWS::S3::Bucket.StateAccessLogBucket' }),
    ]);
    expect(assessment.localTests.terraformValidation).toMatchObject({
      status: 'BLOCKED_PROVIDER_INITIALIZATION', planRun: false,
      init: { exitCode: 1 }, validate: { exitCode: 1 },
    });
    expect(assessment.localTests.dependencyAudit).toMatchObject({
      status: 'PASS_WITH_ACTIVE_REGISTERED_MOBILE_EXCEPTION',
      after: {
        backend: { gate: 'PASS', high: 0, critical: 0 },
        frontend: { gate: 'PASS', high: 0, critical: 0 },
        mobile: { gate: 'PASS', high: 1, critical: 0, unregisteredHigh: 0 },
      },
      lockfileChanges: [
        { workspace: 'frontend', package: 'follow-redirects', before: '1.16.1', after: '1.16.2' },
        { workspace: 'mobile', package: 'joi', before: '17.13.8', after: '17.13.9' },
      ],
      packageManifestsChanged: false,
    });
    const npmAuditEvidence = JSON.parse(read('docs/ops/evidence/npm-audit-lockfile-remediation-2026-11-05.json')) as {
      after: { mobile: { registeredHighPackage: { expires: string; advisories: string[] } } };
    };
    expect(npmAuditEvidence.after.mobile.registeredHighPackage.expires).toBe('2026-11-30');
    expect(npmAuditEvidence.after.mobile.registeredHighPackage.advisories).toHaveLength(2);

    const requiredIds = [
      'strict-backend-typecheck', 'iac-security-findings', 'terraform-validation-plan', 'aws-staging',
      'provider-paystack', 'provider-flutterwave', 'provider-vtpass', 'provider-twilio',
      'provider-vonage', 'provider-airalo', 'provider-1global', 'hosted-rds-pitr',
      'marketplace-customer-vendor-journey', 'wallet-escrow-consistency', 'feature-freeze',
      'production-release-approval',
    ];
    expect(assessment.certificationRequirements.map((gate) => gate.id)).toEqual(requiredIds);
    for (const gate of assessment.certificationRequirements) {
      expect(gate.owner.length).toBeGreaterThan(2);
      expect(gate.status.length).toBeGreaterThan(2);
      expect(gate.dependencies).toBeInstanceOf(Array);
      expect(gate.approvals.required).toBeInstanceOf(Array);
      expect(gate.approvals.obtained).toBeInstanceOf(Array);
      expect(gate.evidence.length).toBeGreaterThan(0);
      expect(gate.productionApproval).not.toBe('APPROVED');
    }
    expect(assessment.certificationRequirements.filter((gate) => gate.id.startsWith('provider-')).every((gate) => gate.sandboxVerification !== 'PASS')).toBe(true);
  });

  it('records blocker IDs, current statuses, evidence, dependencies, and approvals', () => {
    const ids = status.releaseBlockers.map((blocker) => blocker.id);
    expect(ids).toContain('BL-05');
    expect(ids).toContain('BL-07');
    expect(ids).toContain('BL-10');
    expect(ids).toContain('github-actions-billing');
    for (const blocker of status.releaseBlockers) {
      expect(blocker.owner.length).toBeGreaterThan(3);
      expect(blocker.status.length).toBeGreaterThan(3);
      expect(blocker.action.length).toBeGreaterThan(20);
      expect(blocker.requiredEvidence.length).toBeGreaterThan(20);
      expect(blocker.evidence.length).toBeGreaterThan(0);
      expect(blocker.dependencies.length).toBeGreaterThan(0);
      expect(blocker.approvalRequirements.length).toBeGreaterThan(0);
    }
  });

  it('verifies the inventory against its sources instead of a copy of itself', () => {
    // This test used to assert `status.verifiedInventory` equalled a
    // hardcoded copy of the same nine numbers. That detects an edit; it
    // cannot detect a number being wrong, and two of them were:
    // frontendTestsPassed said 90 when the suite ran 120, and
    // frontendStaticPages said 304 when the build produced 310. Both guards
    // stayed green for two phases. The numbers are now computed from the
    // artifacts they describe.
    const output = execFileSync('node', [path.join(__dirname, '..', 'scripts', 'verify-inventory.mjs')], {
      encoding: 'utf8',
    });
    expect(output).toContain('verifiedInventory checked against source');
  });

  it('refuses to call a number verified when nothing measured it', () => {
    // The release gate runs --strict. Without run output for the three
    // measured values, presenting them as verified must fail.
    expect(() =>
      execFileSync('node', [path.join(__dirname, '..', 'scripts', 'verify-inventory.mjs'), '--strict'], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    ).toThrow();
  });

  it('every inventory key has a verification source', () => {
    // A key with no way to check it is a claim, not an inventory item.
    const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'verify-inventory.mjs'), 'utf8');
    for (const key of Object.keys(status.verifiedInventory)) {
      expect(script, `${key} must be derivable or measurable`).toContain(key);
    }
  });

});
