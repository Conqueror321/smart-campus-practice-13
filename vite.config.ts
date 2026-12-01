import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { createExplanationRoute, explanationMode } from './server/route';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'practice11-explanation',
      configureServer(server) {
        server.middlewares.use(createExplanationRoute(explanationMode(process.env.EXPLANATION_MODE)));
      },
      configurePreviewServer(server) {
        server.middlewares.use(createExplanationRoute(explanationMode(process.env.EXPLANATION_MODE)));
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
