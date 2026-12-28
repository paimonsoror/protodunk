import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  server: { port: 5173 },
  // Build machines are slower than ours
  test: { testTimeout: 60_000 },
});
