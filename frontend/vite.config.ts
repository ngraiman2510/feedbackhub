import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // The single .env lives in the project root. Only VITE_ variables reach the browser.
  envDir: fileURLToPath(new URL('..', import.meta.url)),
  envPrefix: 'VITE_',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/__tests__/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    // Full-page tests with Chakra are slow under coverage instrumentation.
    testTimeout: 15000,
    // Fixed here so tests never depend on the root .env. It matches jsdom's own address,
    // because jsdom enforces CORS on mocked requests too.
    env: { VITE_API_URL: 'http://localhost:3000' },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/__tests__/**', 'src/main.tsx', 'src/**/*.d.ts'],
    },
  },
});
