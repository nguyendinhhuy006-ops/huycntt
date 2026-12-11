import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';
import { apiProxyPath, defaultBackendUrl } from './api.config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxy = {
      [`^${apiProxyPath}(?:/|$)`]: {
      target:
        process.env.API_PROXY_TARGET ||
        env.API_PROXY_TARGET ||
        defaultBackendUrl,
      changeOrigin: false,
    },
  };

  return {
    plugins: [tailwindcss()],
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 5173, strictPort: true, proxy },
  };
});
