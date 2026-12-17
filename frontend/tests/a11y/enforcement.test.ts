/**
 * WMPC — accessibility enforcement guards.
 *
 * The checks in this project are only worth anything while they are switched
 * on. Turning off a lint plugin is a one-line change that no test would
 * otherwise notice, and the plugin is what covers the 200+ pages the runtime
 * tests do not reach.
 *
 * These tests also guard the *honesty* of the exceptions: every
 * `eslint-disable` for an accessibility rule must carry a written reason, so
 * silencing a rule stays a deliberate, reviewable act.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const frontendDir = path.join(__dirname, '..', '..');

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (['node_modules', '.next', 'coverage'].includes(entry)) continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(tsx|ts)$/.test(entry)) files.push(full);
  }
  return files;
}

describe('accessibility linting stays enabled', () => {
  const config = JSON.parse(readFileSync(path.join(frontendDir, '.eslintrc.json'), 'utf8'));

  it('extends the jsx-a11y recommended ruleset', () => {
    expect(config.extends).toContain('plugin:jsx-a11y/recommended');
  });

  it('does not switch any jsx-a11y rule off globally', () => {
    const disabled = Object.entries(config.rules ?? {})
      .filter(([rule, level]) => rule.startsWith('jsx-a11y/') && (level === 'off' || level === 0))
      .map(([rule]) => rule);
    // Exceptions belong at the call site with a reason, not blanket-applied
    // to an entire application from a config file.
    expect(disabled).toEqual([]);
  });

  it('runs lint over the source tree', () => {
    const pkg = JSON.parse(readFileSync(path.join(frontendDir, 'package.json'), 'utf8'));
    expect(pkg.scripts.lint).toContain('src/');
    expect(pkg.devDependencies['eslint-plugin-jsx-a11y']).toBeTruthy();
    expect(pkg.devDependencies['axe-core']).toBeTruthy();
  });
});

describe('accessibility exceptions are justified', () => {
  const sources = walk(path.join(frontendDir, 'src'));

  it('gives every jsx-a11y disable a written reason', () => {
    const unjustified: string[] = [];
    for (const file of sources) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        if (!/eslint-disable(-next-line)?\s+jsx-a11y\//.test(line)) return;
        // `--` is the ESLint convention for a directive description.
        if (!line.includes('--')) {
          unjustified.push(`${path.relative(frontendDir, file)}:${index + 1}`);
        }
      });
    }
    expect(unjustified).toEqual([]);
  });

  it('keeps the number of exceptions small enough to review', () => {
    const count = sources.reduce(
      (total, file) =>
        total + (readFileSync(file, 'utf8').match(/eslint-disable(-next-line)?\s+jsx-a11y\//g) ?? []).length,
      0,
    );
    // Not a budget to spend: a tripwire. If this rises, the runbook's
    // "Accepted exceptions" table must explain why.
    // 9 since 2026-12-16: licensing/Reports needs a scoped tabindex scroll
    // container (rowed table); documented in docs/ops/accessibility-runbook.md.
    expect(count).toBeLessThanOrEqual(9);
  });
});

describe('the accessible primitives are the ones the app uses', () => {
  it('generates an id in the application Input rather than trusting the caller', () => {
    const source = readFileSync(path.join(frontendDir, 'src/components/ui/Input.tsx'), 'utf8');
    expect(source).toContain('useId');
    expect(source).toContain('htmlFor={inputId}');
    expect(source).toContain('aria-describedby');
  });

  it('keeps focus management in the shared Modal', () => {
    const source = readFileSync(
      path.join(frontendDir, '..', 'packages/wmpc-ui/src/components/Modal.tsx'),
      'utf8',
    );
    expect(source).toContain('aria-labelledby');
    expect(source).toContain('previouslyFocused');
    // The focus trap must not depend on layout, which does not exist in jsdom
    // and would silently disable it under test. Matched as code (a property
    // access) so the comment explaining this cannot satisfy the assertion.
    expect(source).not.toMatch(/\.offsetParent/);
  });
});
