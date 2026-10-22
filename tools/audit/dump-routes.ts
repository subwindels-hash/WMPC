/**
 * Dumps every route the Express app actually serves under /api/v1 as
 * `METHOD /path` lines. Used by api-contract-audit.mjs so the audit compares
 * client calls against the mounted router, not against source text.
 */
import { router } from '../../backend/src/routes/index.js';

type Layer = any;

function mountPath(layer: Layer): string {
  const source: string = layer.regexp?.source ?? '';
  const match = /^\^\\\/(.*?)\\\/\?\(\?=\\\/\|\$\)/.exec(source);
  if (!match) return '';
  return '/' + match[1].replace(/\\\//g, '/');
}

function walk(stack: Layer[], prefix: string, out: string[]): void {
  for (const layer of stack) {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods ?? {}).filter((m) => layer.route.methods[m]);
      for (const method of methods) {
        if (method === '_all') continue;
        out.push(`${method.toUpperCase()} ${prefix}${layer.route.path}`);
      }
      continue;
    }
    if (layer.name === 'router' && layer.handle?.stack) {
      walk(layer.handle.stack, prefix + mountPath(layer), out);
    }
  }
}

const routes: string[] = [];
walk(router.stack as Layer[], '', routes);
process.stdout.write(routes.join('\n'));
