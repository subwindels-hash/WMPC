import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import {
  addGlobalSupportDependencies,
  auditSourceCoverage,
  buildProjectFiles,
  collectGlobalSupportClosure,
  collectLocalDependencyGraph,
  collectLocalJsonDependencies,
  expandedHeapMiBForFiles,
  groupComponents,
  planTypecheckProjects,
  safeHeapEnvironment,
  selectDependencyClosure,
  parseTypecheckArguments,
  stronglyConnectedComponents,
  topologicallyOrderComponents,
} from '../scripts/typecheck.mjs';

const temporaryRoots: string[] = [];

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function temporarySourceTree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-typecheck-graph-'));
  temporaryRoots.push(root);
  const src = path.join(root, 'src');
  fs.mkdirSync(src, { recursive: true });
  const files = new Map<string, string>([
    ['a.ts', [
      "import { b } from '@/b';",
      "export { c } from './c';",
      "export type D = typeof import('./d').d;",
      "export const lazy = () => import('./d');",
      "export const required = require('./e');",
      'export const value = b;',
    ].join('\n')],
    ['b.ts', "import { c } from './c'; export const b = c;"],
    ['c.ts', 'export const c = 2;'],
    ['d.ts', 'export const d = 3;'],
    ['e.ts', 'export const e = 4;'],
  ]);
  for (const [name, content] of files) fs.writeFileSync(path.join(src, name), `${content}\n`);
  const globalDeclaration = path.join(src, 'globals.d.ts');
  fs.writeFileSync(globalDeclaration, "import type { b } from './b';\ndeclare global { const testGlobal: typeof b; }\nexport {};\n");
  const sourceFiles = [...files.keys()].map((name) => path.join(src, name));
  const options: ts.CompilerOptions = {
    module: ts.ModuleKind.Node16,
    moduleResolution: ts.ModuleResolutionKind.Node16,
    baseUrl: root,
    paths: { '@/*': ['src/*'] },
    strict: true,
  };
  return { root, src, sourceFiles, globalDeclaration, options };
}

describe('dependency-aware TypeScript project graph', () => {
  it('resolves imports, re-exports, import types, dynamic imports, require, and path aliases', () => {
    const { root, src, sourceFiles, options } = temporarySourceTree();
    const graph = collectLocalDependencyGraph(sourceFiles, options, src);
    const a = path.join(src, 'a.ts');
    const dependencies = [...(graph.get(a) ?? [])].map((file) => path.relative(root, file).split(path.sep).join('/')).sort();

    expect(dependencies).toEqual([
      'src/b.ts',
      'src/c.ts',
      'src/d.ts',
      'src/e.ts',
    ]);
  });

  it('lists imported JSON assets in the owning composite project without adding graph vertices', () => {
    const { root, src, sourceFiles, options } = temporarySourceTree();
    const asset = path.join(src, 'catalog.json');
    const importer = path.join(src, 'a.ts');
    fs.writeFileSync(asset, '{"label":"catalogue"}');
    fs.appendFileSync(importer, [
      "import catalogue from './catalog.json';",
      'export const catalogueLabel = catalogue.label;',
    ].join('\n'));
    const compilerOptions = { ...options, resolveJsonModule: true };
    const jsonDependenciesByFile = collectLocalJsonDependencies(sourceFiles, compilerOptions, src);
    expect([...(jsonDependenciesByFile.get(importer) ?? [])]).toEqual([asset]);

    const graph = collectLocalDependencyGraph(sourceFiles, compilerOptions, src);
    expect(graph.get(importer)?.has(asset)).toBe(false);
    const plan = planTypecheckProjects({
      sourceFiles,
      globalDeclarations: [],
      graph,
      sourceRoot: src,
      maxSourceFiles: 1,
      maxSourceBytes: 1024,
    });
    const cacheRoot = path.join(root, '.cache', 'projects');
    fs.mkdirSync(cacheRoot, { recursive: true });
    const generated = buildProjectFiles({
      projectConfig: { compilerOptions: { baseUrl: root, rootDir: src } },
      projectRoot: root,
      cacheRoot,
      globalDeclarations: [],
      groups: plan.groups,
      components: plan.components,
      graph,
      rootDir: src,
      jsonDependenciesByFile,
    });

    expect(generated.projectSourceFiles.some((files) => files.includes(importer) && files.includes(asset))).toBe(true);
  });

  it('references shared global-support sources without compiling them into every project', () => {
    const { root, src, sourceFiles, globalDeclaration, options } = temporarySourceTree();
    const sourceGraph = collectLocalDependencyGraph(sourceFiles, options, src);
    const support = collectGlobalSupportClosure([globalDeclaration], sourceFiles, sourceGraph, options, src);
    expect(support.map((file) => path.relative(src, file))).toEqual(['b.ts', 'c.ts']);

    const graph = addGlobalSupportDependencies(sourceGraph, support);
    const plan = planTypecheckProjects({
      sourceFiles,
      globalDeclarations: [globalDeclaration],
      graph,
      sourceRoot: src,
      maxSourceFiles: 1,
      maxSourceBytes: 1024,
    });
    const cacheRoot = path.join(root, '.cache', 'projects');
    fs.mkdirSync(cacheRoot, { recursive: true });
    const generated = buildProjectFiles({
      projectConfig: { compilerOptions: { baseUrl: root, rootDir: src } },
      projectRoot: root,
      cacheRoot,
      globalDeclarations: [globalDeclaration],
      groups: plan.groups,
      components: plan.components,
      graph,
      rootDir: src,
    });

    const componentToProject = new Map<number, number>();
    plan.groups.forEach((group, projectId) => group.forEach((componentId) => componentToProject.set(componentId, projectId)));
    const componentByFile = new Map<string, number>();
    plan.components.forEach((component, componentId) => component.forEach((file) => componentByFile.set(file, componentId)));
    const supportProjects = new Set(support.map((file) => componentToProject.get(componentByFile.get(file)!)));
    const compiledSupportFiles = generated.projectSourceFiles
      .flat()
      .filter((file) => support.includes(file));
    expect(compiledSupportFiles).toHaveLength(support.length);
    generated.projectDependencies.forEach((dependencies, projectId) => {
      if (supportProjects.has(projectId)) return;
      for (const supportProjectId of supportProjects) expect(dependencies).toContain(supportProjectId);
    });
  });

  it('isolates high-memory roots and measured Prisma query compilation units into their own projects', () => {
    const src = path.join(os.tmpdir(), 'wmpc-typecheck-isolation', 'src');
    const files = [
      'queries/affiliateSettings/vendorProgram.query.ts',
      'queries/affiliateSettings/vendorProducts.query.ts',
      'queries/affiliateSettings/vendorReferrals.query.ts',
      'queue/queue.ts',
      'services/payouts/payoutProvider.types.ts',
      'services/vendorPayoutTriggers.ts',
      'services/payoutPolicy.service.ts',
      'services/vendorSettlement.service.ts',
      'services/other.service.ts',
    ].map((file) => path.join(src, file));
    const graph = new Map(files.map((file) => [file, new Set<string>()]));
    const components = stronglyConnectedComponents(graph);
    const { ordered } = topologicallyOrderComponents(components, graph);
    const groups = groupComponents(components, ordered, {
      sourceRoot: src,
      fileSize: () => 1,
    });

    for (const file of files.slice(0, 8)) {
      const containingGroups = groups.filter((group) => group.flatMap((id) => components[id]).includes(file));
      expect(containingGroups).toHaveLength(1);
      expect(containingGroups[0].flatMap((id) => components[id])).toEqual([file]);
    }
  });

  it('assigns measured heap tiers to Prisma-heavy projects without raising unrelated project limits', () => {
    const root = path.resolve('/tmp/typecheck-heap-tiers');
    const file = (name: string) => path.join(root, 'src', name);
    expect(expandedHeapMiBForFiles([
      file('services/order.service.ts'),
      file('services/paymentExecution.service.ts'),
      file('services/other.service.ts'),
    ], path.join(root, 'src'))).toBe(3072);
    expect(expandedHeapMiBForFiles([
      file('services/vendorSettlement.service.ts'),
      file('services/other.service.ts'),
    ], path.join(root, 'src'))).toBe(2560);
    expect(expandedHeapMiBForFiles([file('services/other.service.ts')], path.join(root, 'src'))).toBe(0);
  });

  it('never silently lowers a measured heavy-project heap on a smaller host', () => {
    const GiB = 1024 ** 3;
    expect(() => safeHeapEnvironment({
      expandedHeapMiB: 3072,
      env: {},
      totalMemory: 4 * GiB,
      constrainedMemory: 3 * GiB,
    })).toThrow(/3072 MiB[\s\S]*lower heap without an explicit operator override/);
    expect(safeHeapEnvironment({
      expandedHeapMiB: 3072,
      env: {},
      totalMemory: 4 * GiB,
      constrainedMemory: 3.5 * GiB,
    }).WMPC_TSC_HEAP_MB).toBe('3072');
    expect(safeHeapEnvironment({
      expandedHeapMiB: 3072,
      env: { WMPC_TSC_HEAP_MB: '4096' },
      totalMemory: 4 * GiB,
      constrainedMemory: 3 * GiB,
    }).WMPC_TSC_HEAP_MB).toBe('4096');
    expect(safeHeapEnvironment({
      expandedHeapMiB: 0,
      env: {},
      totalMemory: 4 * GiB,
      constrainedMemory: 3 * GiB,
    }).WMPC_TSC_HEAP_MB).toBe('2048');
    expect(safeHeapEnvironment({
      expandedHeapMiB: 3072,
      env: { WMPC_TSC_HEAP_MB: '' },
      totalMemory: 4 * GiB,
      constrainedMemory: 3.5 * GiB,
    }).WMPC_TSC_HEAP_MB).toBe('');
  });

  it('keeps cyclic modules together and orders projects before their dependencies', () => {
    const graph = new Map<string, Set<string>>([
      ['a.ts', new Set(['b.ts'])],
      ['b.ts', new Set(['a.ts', 'c.ts'])],
      ['c.ts', new Set(['d.ts'])],
      ['d.ts', new Set(['c.ts'])],
      ['e.ts', new Set()],
    ]);
    const components = stronglyConnectedComponents(graph);
    expect(components.map((component) => component.sort())).toEqual([
      ['a.ts', 'b.ts'],
      ['c.ts', 'd.ts'],
      ['e.ts'],
    ]);

    const { ordered, componentByFile } = topologicallyOrderComponents(components, graph);
    const position = new Map(ordered.map((componentId, index) => [componentId, index]));
    for (const [file, dependencies] of graph) {
      for (const dependency of dependencies) {
        const sourceComponent = componentByFile.get(file)!;
        const dependencyComponent = componentByFile.get(dependency)!;
        if (sourceComponent !== dependencyComponent) {
          expect(position.get(sourceComponent)).toBeLessThan(position.get(dependencyComponent)!);
        }
      }
    }

    const groups = groupComponents(components, ordered, {
      maxSourceFiles: 1,
      maxSourceBytes: 1024,
      sourceRoot: '.',
      isolatedEntrypoints: [],
      fileSize: () => 1,
    });
    expect(groups.map((group) => group.flatMap((id) => components[id]).sort())).toEqual([
      ['a.ts', 'b.ts'],
      ['c.ts', 'd.ts'],
      ['e.ts'],
    ]);
    expect(auditSourceCoverage([...graph.keys()], components)).toBe(5);
  });

  it('fails the coverage audit for missing or duplicated source roots', () => {
    expect(() => auditSourceCoverage(['a.ts', 'b.ts'], [['a.ts']])).toThrow('1 missing');
    expect(() => auditSourceCoverage(['a.ts'], [['a.ts'], ['a.ts']])).toThrow('1 duplicated');
  });
});


describe('explicitly scoped backend typechecks', () => {
  it('includes transitive dependencies, cycles and ambient support without unrelated sources', () => {
    const root = path.resolve('/tmp/typecheck-scope');
    const file = (name: string) => path.join(root, 'src', name);
    const graph = new Map([
      [file('agent.ts'), new Set([file('search.ts'), file('global-support.ts')])],
      [file('search.ts'), new Set([file('model.ts')])],
      [file('model.ts'), new Set([file('search.ts')])],
      [file('global-support.ts'), new Set<string>()],
      [file('unrelated.ts'), new Set<string>()],
    ]);
    const selected = selectDependencyClosure(graph, ['src/agent.ts'], root);
    expect([...selected.keys()]).toEqual([file('agent.ts'), file('search.ts'), file('model.ts'), file('global-support.ts')]);
    expect(selected.get(file('search.ts'))).toEqual(new Set([file('model.ts')]));
    expect(graph.size).toBe(5);
    expect(selectDependencyClosure(graph)).toBe(graph);
  });
  it('fails for unknown entries or incomplete dependency graphs instead of silently reducing coverage', () => {
    const root = path.resolve('/tmp/typecheck-scope');
    const graph = new Map([[path.join(root, 'src/agent.ts'), new Set([path.join(root, 'src/missing.ts')])]]);
    expect(() => selectDependencyClosure(graph, ['src/no-such-file.ts'], root)).toThrow('not a backend source file');
    expect(() => selectDependencyClosure(graph, ['../outside.ts'], root)).toThrow('not a backend source file');
    expect(() => selectDependencyClosure(graph, ['src/agent.ts'], root)).toThrow('missing from source graph');
  });
  it('keeps the default full check and requires explicit valid entry flags for scoped checks', () => {
    expect(parseTypecheckArguments([])).toEqual({ entrypoints: [] });
    expect(parseTypecheckArguments(['--entry', 'src/a.ts', '--entry=src/b.ts'])).toEqual({ entrypoints: ['src/a.ts', 'src/b.ts'] });
    for (const args of [['--entry'], ['--entry='], ['--entry', '--entry'], ['--skip-errors'], ['src/a.ts']]) {
      expect(() => parseTypecheckArguments(args)).toThrow('Expected --entry');
    }
  });
});
