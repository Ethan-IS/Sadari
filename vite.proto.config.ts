// Local prototype only: the game screen against an in-memory backend.
// Not part of the Devvit build (see vite.config.ts for that).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  root: 'src/client',
  plugins: [react(), tailwind()],
  server: { host: true, port: 5180, strictPort: true },
  build: {
    outDir: '../../dist/proto',
    emptyOutDir: true,
    rollupOptions: { input: 'src/client/proto.html' },
  },
});
