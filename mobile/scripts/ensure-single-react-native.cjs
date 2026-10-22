#!/usr/bin/env node
/**
 * npm sometimes installs a second react-native under
 * node_modules/react-native/node_modules/react-native to satisfy the peer
 * range of @react-native/virtualized-lists. That nested copy is a newer RN
 * release; Metro and Jest then resolve it for imports made from inside
 * react-native and fail on Flow/TypeScript syntax. Remove it after install so
 * exactly one React Native (the pinned 0.74.5) exists in the tree.
 */
const fs = require('node:fs');
const path = require('node:path');

const nested = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native',
  'node_modules',
  'react-native',
);

if (fs.existsSync(nested)) {
  fs.rmSync(nested, { recursive: true, force: true });
  console.log('[postinstall] removed duplicate nested react-native copy');
}
