import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      '@simple-account-kit/core': path.resolve(rootDir, 'packages/core/src/index.ts'),
      '@simple-account-kit/sqlite': path.resolve(rootDir, 'packages/sqlite/src/index.ts'),
      '@simple-account-kit/react-headless': path.resolve(rootDir, 'packages/react-headless/src/index.ts'),
      '@simple-account-kit/react-ui': path.resolve(rootDir, 'packages/react-ui/src/index.ts'),
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}', 'packages/*/tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    testTimeout: 30000,
  },
});
