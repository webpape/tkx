import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@tkx/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
      '@tkx/ast': path.resolve(__dirname, 'packages/ast/src/index.ts'),
      '@tkx/gen': path.resolve(__dirname, 'packages/gen/src/index.ts'),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 15000,
  },
});
