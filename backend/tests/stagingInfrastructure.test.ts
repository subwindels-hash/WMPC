import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

describe('hosted staging contract', () => {
  it('deploys only through OIDC, remote state and immutable SHA images', () => {
    const workflow = read('.github/workflows/staging.yml');
    expect(workflow).toContain('aws-actions/configure-aws-credentials@v4');
    expect(workflow).toContain('id-token: write');
    expect(workflow).toContain('STAGING_TF_STATE_BUCKET');
    expect(workflow).toContain('sha-${SOURCE_SHA}');
    expect(workflow).toContain('Run migrations and seed staging tenant');
    expect(workflow).toContain('scripts/staging-smoke.sh');
    expect(workflow).not.toMatch(/AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY/);
  });

  it('limits ALB ingress to application ports and keeps database/cache sources private', () => {
    const network = read('infra/terraform/aws/network.tf');
    expect(network).toContain('description     = "Backend API from the ALB"');
    expect(network).toContain('from_port       = 5000');
    expect(network).toContain('description     = "Frontend from the ALB"');
    expect(network).toContain('from_port       = 3000');
    expect(network).toContain('description              = "PostgreSQL from ECS tasks"');
    expect(network).toContain('from_port                = 5432');
    expect(network).toContain('description              = "Redis from ECS tasks"');
    expect(network).toContain('from_port                = 6379');
    expect(network).toContain('egress = []');
    expect(network).toContain('resource "aws_security_group_rule" "alb_backend_egress"');
    expect(network).toContain('resource "aws_security_group_rule" "alb_frontend_egress"');
    expect(network).toContain('resource "aws_flow_log" "main"');
    expect(network).toContain('resource "aws_default_security_group" "main"');
    expect(network).toContain('map_public_ip_on_launch = false');
    expect(network).not.toContain('from_port       = 0\n    to_port         = 65535\n    protocol        = "tcp"\n    security_groups = [aws_security_group.alb.id]');
  });

  it('provisions private object storage and separate API/worker tasks', () => {
    const storage = read('infra/terraform/aws/storage.tf');
    const app = read('infra/terraform/aws/app.tf');
    expect(storage).toContain('block_public_acls       = true');
    expect(storage).toContain('sse_algorithm     = "aws:kms"');
    expect(storage).toContain('aws:SecureTransport');
    expect(storage).toContain('resource "aws_s3_bucket_logging" "uploads"');
    expect(storage).toContain('versioning_configuration { status = "Enabled" }');
    expect(app).toContain('drop_invalid_header_fields = true');
    expect(app).toContain('ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"');
    expect(app).toContain('resource "aws_wafv2_web_acl_association" "main"');
    expect(app).toContain('readonlyRootFilesystem = true');
    expect(app).toContain('resource "aws_ecs_task_definition" "worker"');
    expect(app).toContain('command                = ["node", "dist/worker.js"]');
    expect(app).toContain('resource "aws_ecs_task_definition" "migration"');
    expect(app).toContain('{ name = "PROCESS_ROLE", value = "api" }');
    expect(app).toContain('image                  = "clamav/clamav:1.4.3"');
    expect(app).toContain('condition = "HEALTHY"');
    expect(app).toContain('http://127.0.0.1:5001/ready');

    const helmApi = read('infra/helm/wmpc/templates/backend-deployment.yaml');
    const helmWorker = read('infra/helm/wmpc/templates/worker-deployment.yaml');
    expect(helmApi).toContain('value: api');
    expect(helmWorker).toContain('value: worker');
    expect(helmWorker).toContain('path: /ready');
  });

  it('validates migration checksums and ships migration/seed scripts', () => {
    const migration = read('backend/scripts/apply-migrations.mjs');
    const image = read('infra/docker/backend.Dockerfile');
    expect(migration).toContain("createHash('sha256')");
    expect(migration).toContain('Migration checksum mismatch');
    expect(image).toContain('scripts/apply-migrations.mjs');
    expect(image).toContain('scripts/seed-staging.mjs');
  });

  it('uses S3 in hosted environments without making the bucket public', () => {
    const upload = read('backend/src/middleware/upload.middleware.ts');
    expect(upload).toContain('PutObjectCommand');
    expect(upload).toContain('GetObjectCommand');
    expect(upload).toContain("env.STORAGE_PROVIDER === 's3'");
    expect(upload).not.toContain('ACL:');
  });
});
