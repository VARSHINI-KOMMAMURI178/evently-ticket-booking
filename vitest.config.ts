import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    coverage: { provider: 'v8', include: ['server/**/*.ts', 'src/lib/**/*.ts'], exclude: ['**/*.test.ts'], reporter: ['text'] },
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
});


