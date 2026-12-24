import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import checker from 'vite-plugin-checker';
import { archiveApi } from './server/api.mjs';

export default defineConfig(() => {
  const api = archiveApi();
  return {
    plugins: [
      react(),
      checker({ typescript: true, eslint: { lintCommand: 'eslint .', useFlatConfig: true } }),
      {
        name: 'archive-local-api',
        configureServer(server) { server.middlewares.use(api); },
        configurePreviewServer(server) { server.middlewares.use(api); },
      },
    ],
  };
});
