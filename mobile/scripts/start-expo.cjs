#!/usr/bin/env node
/**
 * Expo dev-server launcher that works with or without internet access.
 *
 * `expo start` performs an optional metadata fetch against api.expo.dev during
 * boot. In an air-gapped CI box, a corporate proxy or a sandboxed preview that
 * request fails and the CLI exits with a FetchError before Metro ever serves a
 * bundle — the app "can't start" even though nothing is wrong with the project.
 *
 * This wrapper probes that endpoint once (short timeout) and, when it is
 * unreachable, starts Expo with EXPO_OFFLINE=1 so Metro still serves the app.
 * Everything else (extra CLI flags, signals, exit code) is passed through, so
 * `npm start -- --port 8082` keeps working unchanged.
 */
'use strict';

const { spawn } = require('node:child_process');
const https = require('node:https');
const path = require('node:path');

const PROBE_HOST = 'api.expo.dev';
const PROBE_PATH = '/v2/sdks/51.0.0/native-modules';
const PROBE_TIMEOUT_MS = 2000;

function probeExpoApi() {
  return new Promise((resolve) => {
    let settled = false;
    const done = (reachable) => {
      if (settled) return;
      settled = true;
      resolve(reachable);
    };
    const request = https.get(
      { host: PROBE_HOST, path: PROBE_PATH, method: 'HEAD', timeout: PROBE_TIMEOUT_MS },
      (response) => {
        response.resume();
        done(true);
      },
    );
    request.on('timeout', () => {
      request.destroy();
      done(false);
    });
    request.on('error', () => done(false));
  });
}

function runExpo(extraEnv) {
  const cli = path.join(__dirname, '..', 'node_modules', 'expo', 'bin', 'cli');
  const child = spawn(process.execPath, [cli, 'start', ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => child.kill(signal));
  }
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    process.exit(code ?? 0);
  });
}

async function main() {
  // An explicit choice always wins (EXPO_OFFLINE=1/false or EXPO_NO_PROBE).
  if (process.env.EXPO_OFFLINE || process.env.EXPO_NO_PROBE) {
    runExpo({});
    return;
  }
  const reachable = await probeExpoApi();
  if (!reachable) {
    console.warn(
      '[wmpc] api.expo.dev is unreachable — starting Expo in offline mode ' +
        '(Metro and the dev server still work; only remote metadata is skipped).',
    );
  }
  runExpo(reachable ? {} : { EXPO_OFFLINE: '1' });
}

void main();
