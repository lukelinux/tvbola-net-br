// @ts-check
import { defineConfig } from 'astro/config';

// Host canônico de produção (HTTPS, sem www). Trailing slash obrigatório em todas as rotas.
export default defineConfig({
  site: 'https://tvbola.net.br',
  trailingSlash: 'always',
  output: 'static',
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
  compressHTML: true,
  prefetch: false,
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1', port: 4321 },
  // Scripts sempre como arquivos externos: compat�vel com CSP script-src 'self' (sem inline).
  vite: { build: { assetsInlineLimit: 0 } },
});
