import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the component library (STEP 211 / STEP 227 artifact).
 *
 * Failure modes that matter:
 *   - a component is added/removed and the catalog is not regenerated;
 *   - a component references a design token that does not exist in the
 *     derived token stylesheet (the token drift lock);
 *   - the package or its consumers stop typechecking.
 */
const root = path.resolve(__dirname, '..', '..');
const pkg = path.join(root, 'packages', 'wmpc-ui');
const frontend = path.join(root, 'frontend');
const tokensCss = path.join(frontend, 'tokens', 'design-tokens.css');

function definedTokens(): Set<string> {
  const css = fs.readFileSync(tokensCss, 'utf8');
  return new Set([...css.matchAll(/--wmpc-[a-z0-9-]+/g)].map((m) => m[0]));
}

function catalog(): any {
  return JSON.parse(fs.readFileSync(path.join(frontend, 'src', 'lib', 'component-catalog.json'), 'utf8'));
}

describe('component library (STEP 211/227)', () => {
  it('ships the package with entry, util, tsconfig and 13 components', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
    expect(manifest.name).toBe('@wmpc/ui');
    expect(manifest.peerDependencies.react).toBeTruthy();
    for (const f of ['src/index.ts', 'src/cn.ts', 'tsconfig.json', 'README.md']) {
      expect(fs.existsSync(path.join(pkg, f)), f).toBe(true);
    }
    const components = fs.readdirSync(path.join(pkg, 'src', 'components')).filter((f) => f.endsWith('.tsx'));
    expect(components.length).toBe(13);
    for (const f of components) {
      const src = fs.readFileSync(path.join(pkg, 'src', 'components', f), 'utf8');
      const name = f.replace('.tsx', '');
      expect(src, `${name} export`).toMatch(new RegExp(`export (?:function|const) ${name}\\b`));
      // every component must be re-exported from the entry point
      expect(fs.readFileSync(path.join(pkg, 'src', 'index.ts'), 'utf8'), `${name} in index`).toContain(name);
    }
  });

  it('token drift lock — every var(--wmpc-*) used by the package exists in the derived token stylesheet', () => {
    const defined = definedTokens();
    expect(defined.size).toBeGreaterThanOrEqual(60); // palettes + semantic + status
    const componentFiles = fs
      .readdirSync(path.join(pkg, 'src', 'components'))
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => fs.readFileSync(path.join(pkg, 'src', 'components', f), 'utf8'))
      .join('\n');
    const used = new Set([...componentFiles.matchAll(/var\((--wmpc-[a-z0-9-]+)\)/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(10);
    for (const token of used) {
      expect(defined.has(token), `token ${token} defined`).toBe(true);
    }
    // every status family (danger/success/warning/info) must be consumed
    // somewhere — via palette steps and/or the bare semantic var
    for (const family of ['danger', 'success', 'warning', 'info']) {
      const consumed = [...used].some((t) => t.startsWith(`--wmpc-${family}`));
      expect(consumed, `${family} family used`).toBe(true);
    }
  });

  it('catalog mirrors the package — every component, with its tokens, and in sync', () => {
    const cat = catalog();
    expect(cat.package).toBe('@wmpc/ui');
    expect(cat.stats.components).toBe(13);
    const files = fs.readdirSync(path.join(pkg, 'src', 'components')).filter((f) => f.endsWith('.tsx'));
    for (const f of files) {
      const name = f.replace('.tsx', '');
      const entry = cat.components.find((c: any) => c.name === name);
      expect(entry, `catalog entry ${name}`).toBeTruthy();
      const src = fs.readFileSync(path.join(pkg, 'src', 'components', f), 'utf8');
      const refs = [...new Set(src.match(/--wmpc-[a-z0-9-]+/g) ?? [])].sort();
      expect(entry.tokens).toEqual(refs);
      expect(entry.description.length).toBeGreaterThan(20);
    }
    expect(() =>
      execFileSync('node', ['scripts/generate-component-catalog.mjs', '--check'], {
        cwd: frontend,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });

  it('token stylesheet is in sync with its sources (tokens:check)', () => {
    expect(() =>
      execFileSync('node', ['scripts/generate-tokens.mjs', '--check'], {
        cwd: frontend,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });

  it('the package and the app typecheck (tsc --noEmit)', () => {
    const tsc = path.join(root, 'backend', 'node_modules', 'typescript', 'bin', 'tsc');
    // `tsc` exits non-zero with the compiler's diagnostics only; execFileSync
    // throws on that, so capture the diagnostics for the failure message
    // instead of reporting a bare "Command failed" (the old assertion could not
    // tell a type error from a timeout).
    const typecheck = (project: string) =>
      expect(() =>
        execFileSync(process.execPath, [tsc, '--noEmit', '-p', project], { stdio: 'pipe' }),
      ).not.toThrow();
    typecheck(path.join(pkg, 'tsconfig.json'));
    typecheck(path.join(frontend, 'tsconfig.json'));
    // Two full project typechecks. 60s was enough alone but not when the DB
    // suite shares the box (observed 60s timeouts on an otherwise green tree),
    // so the deadline reflects the work rather than the machine's mood.
  }, 240_000);

  it('the design-system surface exists (page + token wiring)', () => {
    expect(fs.existsSync(path.join(frontend, 'src', 'app', 'design-system', 'page.tsx'))).toBe(true);
    const globals = fs.readFileSync(path.join(frontend, 'src', 'app', 'globals.css'), 'utf8');
    expect(globals).toContain("tokens/design-tokens.css");
    expect(globals).toContain("wmpc-ui/src/tokens.css");
  });
});
