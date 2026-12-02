import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/** API used by the dev server; API_PROXY points it elsewhere (e.g. the production stack at http://localhost:8090). */
const apiTarget = process.env.API_PROXY ?? 'http://localhost:5080'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: {
    port: 5173,
    // In development the SPA calls /api on its own origin and Vite forwards it to the API.
    proxy: {
      '/api': apiTarget,
      '/health': apiTarget,
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    // Form tests type into many fields; the default 5 s is too tight on a loaded machine.
    testTimeout: 45_000,
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], exclude: ['src/components/ui/**', 'src/test/**'] },
  },
})
