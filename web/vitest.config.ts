import path from 'node:path';
import { defineConfig } from 'vitest/config';

const pkg = (name: string) => path.resolve(__dirname, `packages/${name}/src/index.ts`);

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@zippyra/types': pkg('types'),
      '@zippyra/api-client': pkg('api-client'),
      '@zippyra/ui': pkg('ui'),
      '@zippyra/auth': pkg('auth'),
      '@zippyra/hooks': pkg('hooks'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['{apps,packages}/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/.next/**', '**/e2e/**'],
  },
});
