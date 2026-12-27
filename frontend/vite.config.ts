import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Port 5173 belongs to the prototype. The backend allows only http://localhost:3000
  // (CORS_ORIGINS), so Vite must not silently switch to another port.
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: false,
    testTimeout: 20_000,
  },
});
