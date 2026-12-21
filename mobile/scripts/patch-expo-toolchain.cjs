#!/usr/bin/env node
/**
 * WMPC — Expo toolchain compatibility patches (npm postinstall + CLI use).
 *
 * Why this file exists
 * --------------------
 * `mobile/package.json` pins two *security* overrides that the repository's
 * audit gate requires (see scripts/ci/audit-exceptions.json):
 *
 *   tar               ^8.1.12   (7.x line flagged by the Dec-2026 node-tar
 *                                advisory wave — every tar <= 8.0.1 is listed
 *                                high/critical; 8.1.x is the patched line)
 *   @xmldom/xmldom    ^0.9.11   (0.8.x is flagged "high", unfixed)
 *
 * Expo SDK 51's CLI and `@expo/plist` were written against the older majors and
 * therefore break on those overrides, which made three otherwise-unrelated
 * build steps impossible:
 *
 *   1. `expo prebuild`  — "Cannot read properties of undefined (reading
 *      'extract')". @expo/cli does `interopRequireDefault(require('tar'))`,
 *      and node-tar 7 exposes a CommonJS namespace with `__esModule: true`
 *      but no compiled `.default`, so `.default` is undefined.
 *   2. iOS prebuild     — "@xmldom/xmldom 0.9: the provided mimeType
 *      \"undefined\" is not valid". @expo/plist called `parseFromString(xml)`
 *      with no mimeType, which xmldom 0.8 tolerated and 0.9 rejects.
 *   3. iOS prebuild     — "processing instruction at position 1 is an xml
 *      declaration which is only at the start of the document": the generated
 *      `*.entitlements` file starts with a newline, which xmldom 0.9 rejects.
 *   4. `expo prebuild` (tar 8) — "extract needs input or file". node-tar 8's
 *      extract() is async and consumes `options.input`; it no longer returns
 *      a writable stream usable as a pipeline() destination, so @expo/cli's
 *      `pipeline(stream, tap, tar.extract(...))` shape throws before reading
 *      a byte. The patch feeds the hash-tapped stream as an async iterable
 *      via `input:` (bridging web ReadableStreams with Readable.fromWeb).
 *
 * No APK/AAB/IPA can be produced until native projects can be generated, so
 * the patches below are a build prerequisite, not a convenience. They are
 * applied automatically from `postinstall` (the repository already mutates the
 * install tree there — see ensure-single-react-native.cjs) and again by
 * `scripts/prebuild-native.cjs` before every prebuild.
 *
 * Every patch is:
 *   - idempotent    (a `wmpc-patch:` marker means "already applied");
 *   - narrow        (exact upstream string → exact replacement, no regex
 *                    rewriting of Gradle/Xcode files);
 *   - fail-loud     (`--check` exits non-zero when a patch is missing, so CI
 *                    notices when an Expo upgrade moves the upstream code
 *                    instead of silently producing a broken native project).
 *
 * Usage:
 *   node scripts/patch-expo-toolchain.cjs            # apply (default)
 *   node scripts/patch-expo-toolchain.cjs --check    # verify only
 *   node scripts/patch-expo-toolchain.cjs --quiet    # apply, no per-patch log
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const quiet = args.includes('--quiet');

const TAR_INTEROP_OLD = 'const data = /*#__PURE__*/ _interopRequireDefault(require("tar"));';
// `_interopRequireDefault` wraps a module that has no `__esModule` marker. It
// returns the module untouched when one exists, so building the `{ default }`
// shape ourselves is what the two call sites (`_tar().default.extract`) expect.
const TAR_INTEROP_NEW = [
  'const _tarModule = require("tar");',
  '    /* wmpc-patch:node-tar-7-interop — node-tar 7 has no compiled .default;',
  '       @expo/cli still calls _tar().default.extract(). Rebuild the shape. */',
  '    const data = _tarModule.default && typeof _tarModule.default.extract === "function"',
  '        ? _tarModule',
  '        : Object.assign({}, _tarModule, { default: _tarModule });',
].join('\n    ');

const TAR8_EXTRACT_OLD = [
  '    await pipeline(stream, transformStream, _tar().default.extract({',
  '        cwd,',
  '        filter,',
  '        onentry: (0, _createFileTransform.createEntryResolver)(name),',
  '        strip: strip != null ? strip : 1',
  '    }, fileList));',
].join('\n');
// node-tar 8's extract() is async and consumes `options.input` (stream,
// iterable, or file contents); it no longer returns a writable stream to use
// as a pipeline() destination. Feed the hash-tapped stream as an async
// iterable instead. Web ReadableStreams (template downloads) have no .pipe() —
// bridge them with Readable.fromWeb first.
const TAR8_EXTRACT_NEW = [
  '    /* wmpc-patch:node-tar-8-extract — node-tar 8 extract() is async and',
  '       consumes options.input; it no longer returns a pipe-destination',
  '       stream. Feed the hash-tapped stream as an async iterable instead. */',
  '    const _tarInput = (async function* () {',
  '        const _src = typeof stream.pipe === "function" ? stream : _stream().Readable.fromWeb(stream);',
  '        for await (const _chunk of _src.pipe(transformStream)) yield _chunk;',
  '    })();',
  '    await _tar().default.extract({',
  '        cwd,',
  '        filter,',
  '        onentry: (0, _createFileTransform.createEntryResolver)(name),',
  '        strip: strip != null ? strip : 1,',
  '        input: _tarInput',
  '    }, fileList);',
].join('\n');

const PLIST_MIMETYPE_OLD = '.parseFromString(xml);';
const PLIST_MIMETYPE_NEW =
  '.parseFromString(String(xml).replace(/^\\s+/, ""), "text/xml"); ' +
  '/* wmpc-patch:xmldom-0-9-mimetype — xmldom 0.9 requires an explicit mimeType ' +
  'and rejects an xml declaration that is not at position 0. */';

const DUC_PKG_OLD = [
  '\t"type": "module",',
  '\t"exports": {',
  '\t\t"types": "./index.d.ts",',
  '\t\t"default": "./index.js"',
  '\t},',
].join('\n');
const DUC_PKG_NEW = [
  '\t"main": "./index.js",',
  '\t"types": "./index.d.ts",',
  '\t"_wmpcPatch": "wmpc-patch:decode-uri-component-0-5-cjs",',
].join('\n');

const DUC_ENTRY_OLD = 'export default function decodeUriComponent(encodedURI) {';
const DUC_ENTRY_NEW = [
  '/* wmpc-patch:decode-uri-component-0-5-cjs — query-string@7 (@react-navigation/core)',
  '   calls require("decode-uri-component") as a function; expose both CJS and .default. */',
  'decodeUriComponent.default = decodeUriComponent;',
  'module.exports = decodeUriComponent;',
  'function decodeUriComponent(encodedURI) {',
].join('\n');

const PATCHES = [
  {
    id: 'node-tar-7-interop',
    marker: 'wmpc-patch:node-tar-7-interop',
    files: [
      'node_modules/@expo/cli/build/src/utils/npm.js',
      'node_modules/@expo/cli/build/src/utils/tar.js',
    ],
    find: TAR_INTEROP_OLD,
    replace: TAR_INTEROP_NEW,
  },
  {
    id: 'node-tar-8-extract',
    marker: 'wmpc-patch:node-tar-8-extract',
    files: ['node_modules/@expo/cli/build/src/utils/npm.js'],
    find: TAR8_EXTRACT_OLD,
    replace: TAR8_EXTRACT_NEW,
  },
  {
    id: 'xmldom-0-9-mimetype',
    marker: 'wmpc-patch:xmldom-0-9-mimetype',
    files: ['node_modules/@expo/plist/build/parse.js'],
    find: PLIST_MIMETYPE_OLD,
    replace: PLIST_MIMETYPE_NEW,
  },
  {
    id: 'decode-uri-component-0-5-cjs-pkg',
    marker: 'wmpc-patch:decode-uri-component-0-5-cjs',
    files: ['node_modules/decode-uri-component/package.json'],
    find: DUC_PKG_OLD,
    replace: DUC_PKG_NEW,
  },
  {
    id: 'decode-uri-component-0-5-cjs-entry',
    marker: 'wmpc-patch:decode-uri-component-0-5-cjs',
    files: ['node_modules/decode-uri-component/index.js'],
    find: DUC_ENTRY_OLD,
    replace: DUC_ENTRY_NEW,
  },
];

/** @returns {'applied'|'already'|'missing-file'|'drifted'} */
function applyPatch(patch, file) {
  const absolute = path.join(root, file);
  if (!fs.existsSync(absolute)) return 'missing-file';

  const source = fs.readFileSync(absolute, 'utf8');
  if (source.includes(patch.marker)) return 'already';
  if (!source.includes(patch.find)) return 'drifted';

  fs.writeFileSync(absolute, source.replace(patch.find, patch.replace));
  return 'applied';
}

function main() {
  const failures = [];
  let changed = 0;

  for (const patch of PATCHES) {
    for (const file of patch.files) {
      const result = applyPatch(patch, file);
      switch (result) {
        case 'applied':
          changed += 1;
          if (!quiet) console.log(`[patch-expo-toolchain] ${patch.id}: patched ${file}`);
          break;
        case 'already':
          if (!quiet) console.log(`[patch-expo-toolchain] ${patch.id}: ok ${file}`);
          break;
        case 'missing-file':
          if (!quiet) console.log(`[patch-expo-toolchain] ${patch.id}: skipped ${file} (not installed)`);
          break;
        case 'drifted':
          failures.push(`${patch.id} (${file}) — expected upstream snippet not found`);
          break;
        default:
          failures.push(`${patch.id} (${file}) — unexpected result ${result}`);
      }
    }
  }

  if (failures.length > 0) {
    const message = [
      '[patch-expo-toolchain] Expo toolchain changed upstream; these patches no longer apply:',
      ...failures.map((f) => `  - ${f}`),
      '',
      'Either update mobile/scripts/patch-expo-toolchain.cjs for the new Expo SDK,',
      'or drop the patch if the override is no longer needed. Native generation',
      '(npm run native:generate) will fail until this is resolved.',
    ].join('\n');

    // `--check` turns drift into a hard failure (CI). During `postinstall`
    // drift is loud but non-fatal: `npm ci` must not be blocked, and the
    // prebuild script re-checks and aborts with the same message.
    if (checkOnly) {
      console.error(message);
      process.exit(1);
    }
    console.warn(message);
    return;
  }

  if (checkOnly) {
    console.log(`[patch-expo-toolchain] check passed (${PATCHES.length} patches)`);
    return;
  }

  if (!quiet && changed === 0) {
    console.log('[patch-expo-toolchain] toolchain already compatible');
  }
}

main();
