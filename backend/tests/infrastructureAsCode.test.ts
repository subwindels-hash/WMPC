import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the IaC artifact (STEP 206 / STEP 226).
 *
 * The sandbox cannot run `terraform validate` / `helm template` /
 * `docker build`, so the contract enforced here is structural: required
 * files exist, YAML/Helm/Docker/Terraform structure is valid. The same
 * checks run in CI (`infra:check`) and the release gate (criterion #13).
 */
const root = path.resolve(__dirname, '..', '..');
const infra = path.join(root, 'infra');

describe('infrastructure as code (STEP 206/226)', () => {
  it('ships Dockerfiles with non-root runtime users and the right ports', () => {
    for (const [file, port] of [
      ['docker/backend.Dockerfile', '5000'],
      ['docker/frontend.Dockerfile', '3000'],
    ] as const) {
      const p = path.join(infra, file);
      expect(fs.existsSync(p), file).toBe(true);
      const d = fs.readFileSync(p, 'utf8');
      expect(d, `${file} FROM`).toMatch(/^FROM\s+/m);
      expect(d, `${file} non-root USER`).toMatch(/^USER\s+(?!root\b)\w+/m);
      expect(d, `${file} EXPOSE ${port}`).toContain(`EXPOSE ${port}`);
    }
    const backend = fs.readFileSync(path.join(infra, 'docker/backend.Dockerfile'), 'utf8');
    expect(backend, 'backend HEALTHCHECK').toMatch(/^HEALTHCHECK\s/m);
  });

  it('ships the Terraform layout with the core AWS resources', () => {
    const files = [
      'terraform/aws/versions.tf',
      'terraform/aws/variables.tf',
      'terraform/aws/main.tf',
      'terraform/aws/network.tf',
      'terraform/aws/database.tf',
      'terraform/aws/cache.tf',
      'terraform/aws/secrets.tf',
      'terraform/aws/storage.tf',
      'terraform/aws/app.tf',
      'terraform/aws/outputs.tf',
    ];
    for (const f of files) expect(fs.existsSync(path.join(infra, f)), f).toBe(true);
    const versions = fs.readFileSync(path.join(infra, 'terraform/aws/versions.tf'), 'utf8');
    expect(versions).toContain('required_providers');
    expect(versions).toContain('hashicorp/aws');
    const app = fs.readFileSync(path.join(infra, 'terraform/aws/app.tf'), 'utf8');
    for (const block of ['aws_ecs_cluster', 'aws_ecs_task_definition', 'aws_ecs_service', 'aws_lb', 'aws_lb_listener']) {
      expect(app, `resource ${block}`).toContain(`resource "${block}"`);
    }
    // balanced braces across every .tf file
    for (const f of files) {
      const t = fs.readFileSync(path.join(infra, f), 'utf8');
      const opens = (t.match(/\{/g) ?? []).length;
      const closes = (t.match(/\}/g) ?? []).length;
      expect(opens, `${f} brace balance`).toBe(closes);
    }
  });

  it('keeps the public ALB HTTPS-only with no port-80 ingress or HTTP listener', () => {
    const network = fs.readFileSync(path.join(infra, 'terraform/aws/network.tf'), 'utf8');
    const alb = network.match(/resource "aws_security_group" "alb" \{([\s\S]*?)\n\}/)?.[1];
    expect(alb, 'ALB security group source').toBeDefined();
    expect(alb).not.toMatch(/from_port\s*=\s*80\b/);
    expect(alb).toMatch(/from_port\s*=\s*443\b/);

    const app = fs.readFileSync(path.join(infra, 'terraform/aws/app.tf'), 'utf8');
    expect(app).not.toMatch(/resource\s+"aws_lb_listener"\s+"http"/);
    expect(app).toMatch(/resource\s+"aws_lb_listener"\s+"https"\s*\{[\s\S]*?port\s*=\s*443[\s\S]*?protocol\s*=\s*"HTTPS"/);
  });

  it('scopes runtime SSM reads to the current account and staging parameter path', () => {
    const secrets = fs.readFileSync(path.join(infra, 'terraform/aws/secrets.tf'), 'utf8');
    expect(secrets).toContain('data.aws_caller_identity.current.account_id');
    expect(secrets).toContain('alltrue([');
    expect(secrets).toContain('values(var.provider_secret_parameter_arns)');
    expect(secrets).toContain('parameter/${local.name_prefix}/');
    expect(secrets).toContain('aws_iam_role_policy_attachment" "ecs_execution_secrets"');
    expect(secrets).not.toMatch(/arn:aws:ssm:\$\{var\.region\}:\*:parameter/);
    const app = fs.readFileSync(path.join(infra, 'terraform/aws/app.tf'), 'utf8');
    expect(app).not.toContain('aws_iam_role_policy_attachment" "ecs_task_secrets"');
  });

  it('ships the Helm chart with backend/frontend deployments, migrate hook and ingress', () => {
    expect(fs.existsSync(path.join(infra, 'helm/wmpc/Chart.yaml'))).toBe(true);
    expect(fs.existsSync(path.join(infra, 'helm/wmpc/values.yaml'))).toBe(true);
    const templates = fs.readdirSync(path.join(infra, 'helm/wmpc/templates'));
    for (const t of [
      'backend-deployment.yaml',
      'frontend-deployment.yaml',
      'migrate-job.yaml',
      'services.yaml',
      'ingress.yaml',
      'hpa.yaml',
    ]) {
      expect(templates, `template ${t}`).toContain(t);
    }
    const values = fs.readFileSync(path.join(infra, 'helm/wmpc/values.yaml'), 'utf8');
    expect(values).toContain('secrets:');
    expect(values).toContain('JWT_ACCESS_SECRET');
  });

  it('keeps the dev docker-compose stack (postgres + redis)', () => {
    const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
    expect(compose).toContain('postgres:');
    expect(compose).toContain('redis:');
  });

  it('passes the structural validator (infra:check)', () => {
    expect(() =>
      execFileSync('node', ['scripts/validate-infra.mjs'], {
        cwd: path.join(root, 'backend'),
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });
});
