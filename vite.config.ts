import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import checker from 'vite-plugin-checker';
import { archiveApi } from './server/api.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const api = archiveApi(process.env.API_FOOTBALL_KEY || env.API_FOOTBALL_KEY);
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
