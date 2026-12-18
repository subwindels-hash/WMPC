#!/usr/bin/env node
/**
 * Complete strict backend typecheck using dependency-aware TypeScript projects.
 *
 * The former byte-balanced root-file shards still loaded large overlapping
 * transitive source graphs (including the generated Prisma client), so each
 * process repeatedly rebuilt almost the same program. This runner discovers
 * local import edges, groups only acyclic strongly-connected components, and
 * uses TypeScript project references so downstream checks consume generated
 * declarations instead of re-checking dependency implementations.
 *
 * Every TypeScript source selected by backend/tsconfig.json is assigned to one
 * project. Project builds retain the original compiler options, including
 * strictness and skipLibCheck; only declaration-only emit and the project
 * reference metadata required by tsc -b are added. Temporary configs and
 * declarations are removed after the run unless WMPC_TSC_KEEP_CACHE=true is
 * set for iterative diagnostics.
 * With repeated --entry src/path.ts arguments, checks the complete dependency
 * closure of those entries (including ambient support), not the whole backend.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(backendRoot, 'tsconfig.json');
const srcRoot = path.join(backendRoot, 'src');
const runTypescriptPath = path.join(backendRoot, 'scripts/run-typescript.mjs');
const MiB = 1024 ** 2;
const GiB = 1024 ** 3;
// Measured compiler-heap tiers for Prisma-heavy dependency projects. The
// payment execution SCC also contains order/invoice/auction services and OOMed
// at 2048/2560 MiB; it passed at 3072 MiB with V8 size optimization enabled.
const expandedHeapEntrypoints = new Map([
  ['services/vendorSettlement.service.ts', 2560],
  ['services/order.service.ts', 2560],
  ['services/paymentExecution.service.ts', 3072],
]);

export function expandedHeapMiBForFiles(projectSourceFiles, sourceRoot = srcRoot) {
  return projectSourceFiles.reduce((highestTier, file) => {
    const relative = path.relative(sourceRoot, file).split(path.sep).join('/');
    return Math.max(highestTier, expandedHeapEntrypoints.get(relative) ?? 0);
  }, 0);
}

function canonical(file) {
  return path.resolve(file);
}

function isDeclarationFile(file) {
  return /\.d\.(?:ts|mts|cts)$/i.test(file);
}

function isTypescriptFile(file) {
  return /\.(?:ts|tsx|mts|cts)$/i.test(file);
}

function stringModuleSpecifier(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return undefined;
}

function localModuleSpecifiers(sourceFile) {
  const specifiers = new Set();
  const add = (node) => {
    if (!node) return;
    const value = stringModuleSpecifier(node);
    if (value !== undefined) specifiers.add(value);
  };

  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      add(node.moduleSpecifier);
    }

    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.argument.literal);
    }

    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node.moduleReference.expression);
    }

    if (ts.isCallExpression(node) && node.arguments.length > 0) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if (isDynamicImport || isRequire) add(node.arguments[0]);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return specifiers;
}

/**
 * Build the in-repository source dependency graph using the same module
 * resolution options as the backend project. Declaration files are included
 * in every generated project, so graph vertices are non-declaration roots.
 */
export function collectLocalDependencyGraph(sourceFiles, compilerOptions, sourceRoot = srcRoot, resolvableFiles = sourceFiles) {
  const normalizedFiles = sourceFiles.map(canonical).sort();
  const fileSet = new Set(resolvableFiles.map(canonical));
  const sourceRootPath = canonical(sourceRoot);
  const isInsideSourceRoot = (file) => {
    const relative = path.relative(sourceRootPath, file);
    return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
  };
  const graph = new Map(normalizedFiles.map((file) => [file, new Set()]));
  const resolutionCache = ts.createModuleResolutionCache(
    backendRoot,
    (file) => canonical(file),
    compilerOptions,
  );

  for (const file of normalizedFiles) {
    const source = fs.readFileSync(file, 'utf8');
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    if (sourceFile.parseDiagnostics.length > 0) {
      const diagnostic = sourceFile.parseDiagnostics[0];
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
      throw new Error(`[typecheck] Cannot build dependency graph: ${path.relative(backendRoot, file)}: ${message}`);
    }

    const dependencies = graph.get(file);
    for (const specifier of localModuleSpecifiers(sourceFile)) {
      const resolved = ts.resolveModuleName(
        specifier,
        file,
        compilerOptions,
        ts.sys,
        resolutionCache,
      ).resolvedModule?.resolvedFileName;
      if (!resolved) continue;
      const resolvedPath = canonical(resolved);
      if (fileSet.has(resolvedPath) && isInsideSourceRoot(resolvedPath)) dependencies.add(resolvedPath);
    }

    // Preserve explicit triple-slash path edges. Global .d.ts files are
    // supplied to every project, so only non-declaration roots enter graph.
    for (const reference of sourceFile.referencedFiles) {
      const resolved = canonical(path.resolve(path.dirname(file), reference.fileName));
      if (fileSet.has(resolved) && isInsideSourceRoot(resolved)) dependencies.add(resolved);
    }
  }

  // Keep the returned shape JSON/test friendly and deterministic.
  for (const [file, dependencies] of graph) {
    graph.set(file, new Set([...dependencies].sort()));
  }
  return graph;
}

/**
 * Resolve local JSON imports separately from the TypeScript source graph.
 * Composite projects must list imported JSON modules in `files`, but JSON
 * assets do not need their own declaration project or SCC vertex.
 */
export function collectLocalJsonDependencies(sourceFiles, compilerOptions, sourceRoot = srcRoot) {
  const sourceRootPath = canonical(sourceRoot);
  const isInsideSourceRoot = (file) => {
    const relative = path.relative(sourceRootPath, file);
    return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
  };
  const resolutionCache = ts.createModuleResolutionCache(
    backendRoot,
    (file) => canonical(file),
    compilerOptions,
  );
  const jsonDependencies = new Map();

  for (const file of sourceFiles.map(canonical).sort()) {
    const source = fs.readFileSync(file, 'utf8');
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    if (sourceFile.parseDiagnostics.length > 0) {
      const diagnostic = sourceFile.parseDiagnostics[0];
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\\n');
      throw new Error(`[typecheck] Cannot resolve JSON dependencies: ${path.relative(backendRoot, file)}: ${message}`);
    }

    const dependencies = new Set();
    for (const specifier of localModuleSpecifiers(sourceFile)) {
      const resolved = ts.resolveModuleName(
        specifier,
        file,
        compilerOptions,
        ts.sys,
        resolutionCache,
      ).resolvedModule?.resolvedFileName;
      if (!resolved) continue;
      const resolvedPath = canonical(resolved);
      if (path.extname(resolvedPath).toLowerCase() === '.json' && isInsideSourceRoot(resolvedPath)) {
        dependencies.add(resolvedPath);
      }
    }

    if (dependencies.size > 0) jsonDependencies.set(file, new Set([...dependencies].sort()));
  }

  return jsonDependencies;
}

/**
 * Global declarations are added to every project to preserve ambient
 * augmentations. Any local source imports reachable from those declarations
 * need project references in every project; returning that small closure lets
 * the runner expose their declarations without compiling their implementations
 * repeatedly (for example express.d.ts -> token.ts -> env.ts).
 */
export function collectGlobalSupportClosure(globalDeclarations, sourceFiles, sourceGraph, compilerOptions, sourceRoot = srcRoot) {
  if (globalDeclarations.length === 0) return [];
  const declarationGraph = collectLocalDependencyGraph(
    globalDeclarations,
    compilerOptions,
    sourceRoot,
    sourceFiles,
  );
  const closure = new Set([...declarationGraph.values()].flatMap((dependencies) => [...dependencies]));
  const pending = [...closure];
  while (pending.length > 0) {
    const file = pending.pop();
    for (const dependency of sourceGraph.get(file) ?? []) {
      if (!closure.has(dependency)) {
        closure.add(dependency);
        pending.push(dependency);
      }
    }
  }
  return [...closure].sort();
}

/**
 * Ambient declarations are included in every project, so their local source
 * dependencies must be project dependencies of every non-support source. This
 * synthetic graph edge ensures they compile once in their owning project and
 * are emitted before every consumer.
 */
export function addGlobalSupportDependencies(sourceGraph, globalSupportSourceFiles) {
  const graph = new Map([...sourceGraph].map(([file, dependencies]) => [file, new Set(dependencies)]));
  const supportFiles = globalSupportSourceFiles
    .map(canonical)
    .filter((file) => graph.has(file))
    .sort();
  const supportSet = new Set(supportFiles);
  for (const [file, dependencies] of graph) {
    if (supportSet.has(file)) continue;
    for (const supportFile of supportFiles) dependencies.add(supportFile);
  }
  return graph;
}

/** A scoped check is closed over every local dependency, including cycles and ambient support. */
export function selectDependencyClosure(graph, entries = [], projectRoot = backendRoot) {
  if (!entries.length) return graph;
  const selected = new Set();
  const pending = entries.map(entry => {
    if (typeof entry !== 'string' || !entry.trim()) throw new Error('[typecheck] --entry requires a source file');
    const file = canonical(path.resolve(projectRoot, entry));
    if (!graph.has(file)) throw new Error(`[typecheck] Entry is not a backend source file: ${entry}`);
    return file;
  });
  while (pending.length) {
    const file = pending.pop();
    if (selected.has(file)) continue;
    if (!graph.has(file)) throw new Error(`[typecheck] Dependency is missing from source graph: ${file}`);
    selected.add(file);
    pending.push(...graph.get(file));
  }
  return new Map([...graph].filter(([file]) => selected.has(file)).map(([file, dependencies]) => [file, new Set(dependencies)]));
}

export function parseTypecheckArguments(args = []) {
  const entrypoints = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const entry = argument === '--entry' ? args[++index] : argument.startsWith('--entry=') ? argument.slice('--entry='.length) : undefined;
    if (!entry || entry.startsWith('-')) throw new Error(`[typecheck] Expected --entry src/path.ts, received ${argument}`);
    entrypoints.push(entry);
  }
  return { entrypoints };
}

/** Return deterministic strongly connected components for a directed graph. */
export function stronglyConnectedComponents(graph) {
  let nextIndex = 0;
  const indexes = new Map();
  const lowLinks = new Map();
  const stack = [];
  const onStack = new Set();
  const components = [];

  function connect(file) {
    indexes.set(file, nextIndex);
    lowLinks.set(file, nextIndex);
    nextIndex += 1;
    stack.push(file);
    onStack.add(file);

    for (const dependency of graph.get(file) ?? []) {
      if (!indexes.has(dependency)) {
        connect(dependency);
        lowLinks.set(file, Math.min(lowLinks.get(file), lowLinks.get(dependency)));
      } else if (onStack.has(dependency)) {
        lowLinks.set(file, Math.min(lowLinks.get(file), indexes.get(dependency)));
      }
    }

    if (lowLinks.get(file) === indexes.get(file)) {
      const component = [];
      let member;
      do {
        member = stack.pop();
        onStack.delete(member);
        component.push(member);
      } while (member !== file);
      components.push(component.sort());
    }
  }

  for (const file of [...graph.keys()].sort()) {
    if (!indexes.has(file)) connect(file);
  }

  return components.sort((a, b) => a[0].localeCompare(b[0]));
}

/**
 * Return SCC ids in an order where every importer precedes its dependencies.
 * Project references then point only forward in this order.
 */
export function topologicallyOrderComponents(components, graph) {
  const componentByFile = new Map();
  components.forEach((component, componentId) => {
    for (const file of component) componentByFile.set(file, componentId);
  });

  const dependencies = components.map(() => new Set());
  const incoming = components.map(() => 0);
  for (const [file, edges] of graph) {
    const from = componentByFile.get(file);
    for (const dependency of edges) {
      const to = componentByFile.get(dependency);
      if (to === undefined || to === from || dependencies[from].has(to)) continue;
      dependencies[from].add(to);
      incoming[to] += 1;
    }
  }

  const compare = (a, b) => components[a][0].localeCompare(components[b][0]);
  const ready = incoming
    .map((count, componentId) => (count === 0 ? componentId : -1))
    .filter((componentId) => componentId >= 0)
    .sort(compare);
  const ordered = [];

  while (ready.length > 0) {
    const current = ready.shift();
    ordered.push(current);
    for (const dependency of [...dependencies[current]].sort(compare)) {
      incoming[dependency] -= 1;
      if (incoming[dependency] === 0) {
        ready.push(dependency);
        ready.sort(compare);
      }
    }
  }

  if (ordered.length !== components.length) {
    throw new Error('[typecheck] Internal error: SCC condensation graph is not acyclic');
  }

  return { ordered, componentByFile, dependencies };
}

/**
 * Group contiguous SCCs in dependency order. Components are never split;
 * high-fan-out entrypoints and measured expensive units get their own project
 * so they cannot inflate neighboring implementations. The 8-source / 128 KiB
 * ceiling limits memory when services instantiate large generated Prisma types.
 */
export function groupComponents(components, orderedComponentIds, {
  maxSourceFiles = 8,
  maxSourceBytes = 128 * 1024,
  sourceRoot = srcRoot,
  isolatedEntrypoints = [
    'index.ts',
    'routes/index.ts',
    // The worker-registration aggregator has many dynamic imports and stays
    // separate from service implementations that consume queue producers.
    'queue/queue.ts',
    // These Prisma query modules are isolated because the same projections
    // inside affiliate.service.ts exceeded the measured 2 GiB TypeScript heap.
    'queries/affiliateSettings/vendorProgram.query.ts',
    'queries/affiliateSettings/vendorProducts.query.ts',
    'queries/affiliateSettings/vendorReferrals.query.ts',
    // These payout/settlement roots shared a 2 GiB project that OOMed; keep
    // their Prisma-heavy implementations in separate compiler processes.
    'services/payouts/payoutProvider.types.ts',
    'services/vendorPayoutTriggers.ts',
    'services/payoutPolicy.service.ts',
    'services/vendorSettlement.service.ts',
  ],
  fileSize = (file) => fs.statSync(file).size,
} = {}) {
  if (!Number.isInteger(maxSourceFiles) || maxSourceFiles < 1) {
    throw new Error('maxSourceFiles must be a positive integer');
  }
  if (!Number.isInteger(maxSourceBytes) || maxSourceBytes < 1) {
    throw new Error('maxSourceBytes must be a positive integer');
  }

  const isolated = new Set(isolatedEntrypoints.map((entry) => entry.split(path.sep).join('/')));
  const groups = [];
  let current = [];
  let currentFiles = 0;
  let currentBytes = 0;
  const flush = () => {
    if (current.length > 0) groups.push(current);
    current = [];
    currentFiles = 0;
    currentBytes = 0;
  };

  for (const componentId of orderedComponentIds) {
    const component = components[componentId];
    const componentBytes = component.reduce((sum, file) => sum + fileSize(file), 0);
    const isEntrypoint = component.some((file) => isolated.has(
      path.relative(sourceRoot, file).split(path.sep).join('/'),
    ));
    const exceedsGroup = current.length > 0 && (
      currentFiles + component.length > maxSourceFiles
      || currentBytes + componentBytes > maxSourceBytes
    );

    if (isEntrypoint || exceedsGroup || component.length > maxSourceFiles || componentBytes > maxSourceBytes) {
      flush();
      groups.push([componentId]);
      continue;
    }

    current.push(componentId);
    currentFiles += component.length;
    currentBytes += componentBytes;
  }
  flush();
  return groups;
}

export function auditSourceCoverage(sourceFiles, components) {
  const expected = new Set(sourceFiles.map(canonical));
  const actual = components.flatMap((component) => component).map(canonical);
  const duplicates = actual.filter((file, index) => actual.indexOf(file) !== index);
  const unexpected = actual.filter((file) => !expected.has(file));
  const missing = [...expected].filter((file) => !actual.includes(file));
  if (duplicates.length || unexpected.length || missing.length) {
    throw new Error(
      `[typecheck] Source coverage audit failed: ${missing.length} missing, ${duplicates.length} duplicated, ${unexpected.length} unexpected source files`,
    );
  }
  return expected.size;
}

function projectConfigOptions(baseOptions, { cacheRoot, projectId, rootDir, backendRoot: projectRoot }) {
  return {
    ...baseOptions,
    // Declaration-only reference projects typecheck the implementation while
    // bounding each TypeScript Program. Semantic compiler options remain the
    // project's original settings.
    baseUrl: projectRoot,
    rootDir,
    outDir: path.join(cacheRoot, 'out', `p${projectId}`),
    tsBuildInfoFile: path.join(cacheRoot, 'build', `p${projectId}.tsbuildinfo`),
    composite: true,
    incremental: true,
    declaration: true,
    declarationMap: false,
    emitDeclarationOnly: true,
    noEmit: false,
    noEmitOnError: true,
  };
}

export function buildProjectFiles({ projectConfig, projectRoot, cacheRoot, globalDeclarations, groups, components, graph, rootDir, jsonDependenciesByFile = new Map(), globalJsonDependencies = [] }) {
  const componentToProject = new Map();
  groups.forEach((group, projectId) => {
    for (const componentId of group) componentToProject.set(componentId, projectId);
  });

  const componentsByFile = new Map();
  components.forEach((component, componentId) => {
    for (const file of component) componentsByFile.set(file, componentId);
  });

  const projectPaths = groups.map((_, projectId) => path.join(cacheRoot, `project-${String(projectId).padStart(3, '0')}.json`));
  const projectDependencies = groups.map(() => new Set());
  for (const [file, dependencies] of graph) {
    const componentId = componentsByFile.get(file);
    const projectId = componentToProject.get(componentId);
    for (const dependency of dependencies) {
      const dependencyComponent = componentsByFile.get(dependency);
      const dependencyProject = componentToProject.get(dependencyComponent);
      if (projectId !== dependencyProject) projectDependencies[projectId].add(dependencyProject);
    }
  }

  for (let projectId = 0; projectId < projectDependencies.length; projectId += 1) {
    for (const dependencyProject of projectDependencies[projectId]) {
      if (dependencyProject <= projectId) {
        throw new Error(`[typecheck] Project dependency order is invalid: p${projectId} -> p${dependencyProject}`);
      }
    }
  }

  const baseOptions = projectConfig.compilerOptions;
  const projectSourceFiles = groups.map((group) => {
    const assigned = group.flatMap((componentId) => components[componentId]);
    const projectJsonDependencies = assigned.flatMap((file) => [
      ...(jsonDependenciesByFile.get(canonical(file)) ?? []),
    ]);
    return [...new Set([
      ...assigned,
      ...globalJsonDependencies,
      ...projectJsonDependencies,
    ])].sort();
  });
  projectPaths.forEach((configFile, projectId) => {
    const references = [...projectDependencies[projectId]]
      .sort((a, b) => a - b)
      .map((dependencyProject) => ({
        path: path.relative(cacheRoot, projectPaths[dependencyProject]).split(path.sep).join('/'),
      }));
    const options = projectConfigOptions(baseOptions, {
      cacheRoot,
      projectId: String(projectId).padStart(3, '0'),
      rootDir,
      backendRoot: projectRoot,
    });
    const config = {
      ...projectConfig,
      compilerOptions: options,
      include: [],
      files: [...projectSourceFiles[projectId], ...globalDeclarations],
      references,
    };
    fs.writeFileSync(configFile, `${JSON.stringify(config, null, 2)}\n`);
  });

  return { projectPaths, projectDependencies, projectSourceFiles };
}

function readProjectInputs() {
  const read = ts.readConfigFile(configPath, ts.sys.readFile);
  if (read.error) {
    throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, '\n'));
  }
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, backendRoot, undefined, configPath);
  if (parsed.errors.length > 0) {
    throw new Error(parsed.errors.map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')).join('\n'));
  }
  const sourceFiles = parsed.fileNames.map(canonical).filter((file) => isTypescriptFile(file) && !isDeclarationFile(file)).sort();
  const globalDeclarations = parsed.fileNames.map(canonical).filter(isDeclarationFile).sort();
  if (sourceFiles.length === 0) throw new Error('[typecheck] No TypeScript source files found in tsconfig.json');
  return { readConfig: read.config, compilerOptions: parsed.options, sourceFiles, globalDeclarations };
}

export function safeHeapEnvironment({
  expandedHeapMiB = 0,
  env: baseEnvironment = process.env,
  totalMemory = os.totalmem(),
  constrainedMemory = process.constrainedMemory?.() ?? 0,
} = {}) {
  const env = { ...baseEnvironment };
  if (env.WMPC_TSC_HEAP_MB === undefined) {
    const limit = constrainedMemory > 0 ? Math.min(totalMemory, constrainedMemory) : totalMemory;
    // Most project Programs stay at 2 GiB to leave native-memory headroom in
    // the 4 GiB runner. Measured vendor/order tiers need 2.5 GiB and the
    // checkout/payment SCC needs 3 GiB; use those tiers only when the runner
    // has the previously established 3.5 GiB capacity headroom. Never silently
    // downgrade a measured heavy project to the generic 2048 MiB fallback.
    // An explicit operator heap override remains available for other environments.
    if (limit > 0 && limit <= 4 * GiB) {
      if (expandedHeapMiB > 0 && limit < 3.5 * GiB) {
        throw new Error(
          `[typecheck] This project requires its measured ${expandedHeapMiB} MiB compiler heap, `
          + `but the detected memory limit is ${Math.floor(limit / MiB)} MiB. `
          + 'Automatic heavy-project tiers require at least 3584 MiB of detected memory capacity; '
          + 'set WMPC_TSC_HEAP_MB explicitly for an intentional override; '
          + 'refusing to substitute a lower heap without an explicit operator override.',
        );
      }
      env.WMPC_TSC_HEAP_MB = String(expandedHeapMiB > 0 ? expandedHeapMiB : 2048);
    }
  }
  return env;
}

function runTsc(args, label, heapOptions = {}) {
  console.log(`[typecheck] ${label}`);
  const result = spawnSync(
    process.execPath,
    [runTypescriptPath, ...args],
    { cwd: backendRoot, env: safeHeapEnvironment(heapOptions), stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  if (result.signal) console.error(`[typecheck] Compiler terminated by ${result.signal}`);
  return result.status ?? 1;
}

export function planTypecheckProjects({ sourceFiles, globalDeclarations, graph, sourceRoot = srcRoot, maxSourceFiles = 8, maxSourceBytes = 128 * 1024 }) {
  const components = stronglyConnectedComponents(graph);
  const { ordered, dependencies } = topologicallyOrderComponents(components, graph);
  const groups = groupComponents(components, ordered, { maxSourceFiles, maxSourceBytes, sourceRoot });
  const coveredFiles = auditSourceCoverage(sourceFiles, components);
  return { components, ordered, dependencies, groups, coveredFiles };
}

export function runProjectTypecheck({ projectRoot = backendRoot, cacheRoot, maxSourceFiles, maxSourceBytes, entrypoints = [] } = {}) {
  const inputs = readProjectInputs();
  const sourceGraph = collectLocalDependencyGraph(inputs.sourceFiles, inputs.compilerOptions, srcRoot);
  const globalSupportSourceFiles = collectGlobalSupportClosure(
    inputs.globalDeclarations,
    inputs.sourceFiles,
    sourceGraph,
    inputs.compilerOptions,
    srcRoot,
  );
  const graph = selectDependencyClosure(addGlobalSupportDependencies(sourceGraph, globalSupportSourceFiles), entrypoints, projectRoot);
  const selectedSourceFiles = [...graph.keys()];
  if (entrypoints.length) console.log(`[typecheck] SCOPED dependency check for ${entrypoints.join(", ")} — not a full backend check`);
  const jsonDependenciesByFile = collectLocalJsonDependencies(inputs.sourceFiles, inputs.compilerOptions, srcRoot);
  const globalJsonDependencies = [...new Set(
    [...collectLocalJsonDependencies(inputs.globalDeclarations, inputs.compilerOptions, srcRoot).values()].flatMap((dependencies) => [...dependencies]),
  )].sort();
  const plan = planTypecheckProjects({
    sourceFiles: selectedSourceFiles,
    globalDeclarations: inputs.globalDeclarations,
    graph,
    sourceRoot: srcRoot,
    maxSourceFiles: maxSourceFiles ?? (entrypoints.length ? 16 : undefined),
    maxSourceBytes,
  });

  const retainCache = process.env.WMPC_TSC_KEEP_CACHE === 'true';
  const actualCacheRoot = cacheRoot ?? path.join(
    projectRoot,
    '.cache',
    retainCache ? 'typecheck-projects-retained' : `typecheck-projects-${process.pid}-${Date.now()}`,
  );
  fs.mkdirSync(actualCacheRoot, { recursive: true });

  try {
    const generated = buildProjectFiles({
      projectConfig: inputs.readConfig,
      projectRoot,
      cacheRoot: actualCacheRoot,
      globalDeclarations: inputs.globalDeclarations,
      groups: plan.groups,
      components: plan.components,
      graph,
      rootDir: path.resolve(projectRoot, inputs.readConfig.compilerOptions.rootDir ?? 'src'),
      jsonDependenciesByFile,
      globalJsonDependencies,
    });
    const largestProjectSourceFiles = Math.max(
      ...plan.groups.map((group) => group.reduce((sum, componentId) => sum + plan.components[componentId].length, 0)),
    );
    console.log(
      `[typecheck] ${plan.coveredFiles} source files, ${inputs.globalDeclarations.length} global declaration file(s), `
      + `${globalSupportSourceFiles.length} shared global-support source(s), ${plan.components.length} dependency components, `
      + `${plan.groups.length} projects; largest project has ${largestProjectSourceFiles} assigned source files`,
    );

    // Compile projects in reverse topological order, one compiler process at a
    // time. This lets OS memory be reclaimed between projects instead of the
    // build-mode process retaining every Program until the whole graph ends.
    for (let projectId = generated.projectPaths.length - 1; projectId >= 0; projectId -= 1) {
      const projectSourceFiles = plan.groups[projectId].flatMap((componentId) => plan.components[componentId]);
      const assignedSourceFiles = projectSourceFiles.length;
      const expandedHeapMiB = expandedHeapMiBForFiles(projectSourceFiles);
      const status = runTsc(
        ['--project', generated.projectPaths[projectId], '--pretty', 'false'],
        `project ${generated.projectPaths.length - projectId}/${generated.projectPaths.length} — ${assignedSourceFiles} assigned source file(s)`,
        { expandedHeapMiB },
      );
      if (status !== 0) {
        console.error(
          `[typecheck] Stopped at project p${String(projectId).padStart(3, '0')}; `
          + 'downstream projects were not run because their declarations may be incomplete.',
        );
        return status;
      }
    }
    console.log(
      `[typecheck] OK — ${entrypoints.length ? "selected dependency closure:" : "all backend sources:"} ${plan.coveredFiles} source files checked across ${generated.projectPaths.length} `
      + `projects; ${retainCache ? `diagnostic cache retained at ${path.relative(projectRoot, actualCacheRoot)}` : 'temporary declarations removed'}`,
    );
    return 0;
  } finally {
    if (!retainCache) fs.rmSync(actualCacheRoot, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = runProjectTypecheck(parseTypecheckArguments(process.argv.slice(2)));
  } catch (error) {
    console.error(`[typecheck] ${error.stack ?? error.message}`);
    process.exitCode = 1;
  }
}
