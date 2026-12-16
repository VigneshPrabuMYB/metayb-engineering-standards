// Vite for apps/web. The web app calls the API on its own origin (VITE_API_URL); the API allows
// this origin through CORS_ORIGINS (decided 2026-12-14: separate origins locally).

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  // Never publish source maps (security area 06). false is Vite's default; kept explicit on purpose.
  build: { sourcemap: false },
});
