import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// ============================================================
// WMPC — Frontend test runner.
//
// Mirrors the module resolution in tsconfig.json (`@/*` -> src/*,
// `@wmpc/ui` -> the component library source) so tests import modules by the
// same specifiers the application does.
//
// Deliberately no @vitejs/plugin-react: its only contribution here would be
// Fast Refresh, which tests do not use, and it pulls a second major version of
// Vite into the tree that conflicts with vitest's own. esbuild handles the JSX
// transform below.
// ============================================================
export default defineConfig({
  resolve: {
    alias: {
      '@wmpc/ui': path.resolve(__dirname, '../packages/wmpc-ui/src/index.ts'),
      '@': path.resolve(__dirname, 'src'),
    },
    // @wmpc/ui is compiled from source and declares react/react-dom as peers,
    // so its imports must resolve to the frontend's copy rather than a second
    // React instance, which would break hooks in rendered components.
    dedupe: ['react', 'react-dom'],
  },
  // tsconfig.json sets `jsx: preserve` because Next.js owns that transform in
  // the app build. Tests are compiled here instead, so JSX needs an explicit
  // transform. Vitest 5 runs on Vite 7, where the old `esbuild.jsx` option is
  // no longer accepted by the config type (and no longer transforms `.tsx`
  // under Rolldown), so the React plugin owns the JSX transform now.
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    // The full suite mounts more than 200 jsdom files in parallel; source
    // inventory and accessibility checks can exceed Vitest's 5s default
    // under that load even though they pass when run on their own.
    testTimeout: 15_000,
    // These suites assert on localStorage / sessionStorage contents and on
    // module-level state in the API client, so mocks must not leak between
    // tests.
    restoreMocks: true,
    clearMocks: true,
  },
});
