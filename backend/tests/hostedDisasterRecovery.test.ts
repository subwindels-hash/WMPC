import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

describe('hosted disaster recovery contract', () => {
  it('requires protected OIDC execution and explicit disruptive approval', () => {
    const workflow = read('.github/workflows/disaster-recovery.yml');
    expect(workflow).toContain('environment: disaster-recovery');
    expect(workflow).toContain('id-token: write');
    expect(workflow).toContain('aws-actions/configure-aws-credentials@v4');
    expect(workflow).toContain("test \"$CONFIRMATION\" = DRILL");
    expect(workflow).not.toMatch(/AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY/);
  });

  it('executes snapshot and point-in-time restore into an isolated database', () => {
    const workflow = read('.github/workflows/disaster-recovery.yml');
    expect(workflow).toContain('restore-db-instance-from-db-snapshot');
    expect(workflow).toContain('restore-db-instance-to-point-in-time');
    expect(workflow).toContain('--no-publicly-accessible');
    expect(workflow).toContain('dr-hosted-verify.mjs');
    expect(workflow).toContain('Cleanup isolated recovery resources');
  });

  it('covers controlled service, worker, Redis and database failures', () => {
    const workflow = read('.github/workflows/disaster-recovery.yml');
    for (const scenario of ['server-failure', 'worker-failure', 'redis-failure', 'database-failure']) {
      expect(workflow).toContain(scenario);
    }
    expect(workflow).toContain('aws ecs stop-task');
    expect(workflow).toContain('reboot-cache-cluster');
    expect(workflow).toContain('reboot-db-instance');
  });

  it('provisions retained cross-region RDS recovery points', () => {
    const terraform = read('infra/terraform/aws/disaster-recovery.tf');
    expect(terraform).toContain('resource "aws_backup_plan" "database"');
    expect(terraform).toContain('copy_action');
    expect(terraform).toContain('destination_vault_arn');
    expect(terraform).toContain('delete_after = 90');
  });

  it('ships the verifier in the runtime image and retains evidence', () => {
    const image = read('infra/docker/backend.Dockerfile');
    const verifier = read('backend/scripts/dr-hosted-verify.mjs');
    expect(image).toContain('dr-hosted-verify.mjs');
    expect(verifier).toContain('schemaChecksum');
    expect(verifier).toContain('migrationProblems');
    expect(verifier).toContain('ServerSideEncryption');
  });
});
