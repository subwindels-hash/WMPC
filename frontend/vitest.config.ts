import { defineConfig } from 'vitest/config';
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
  // the app build. Tests are compiled here instead, so the automatic runtime
  // has to be requested explicitly or JSX falls back to `React.createElement`
  // and fails on components that never import React.
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'react',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    // These suites assert on localStorage / sessionStorage contents and on
    // module-level state in the API client, so mocks must not leak between
    // tests.
    restoreMocks: true,
    clearMocks: true,
  },
});
