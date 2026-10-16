import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'middleware' }),
  site: 'https://www.vetas.com',
  compressHTML: true,
  // 'ignore': /ferias y /ferias/ responden igual. Hace falta porque Apache redirige /ferias a /ferias/
  // mientras exista una carpeta con ese nombre en public_html; la URL canónica sigue sin barra.
  trailingSlash: 'ignore',
  // Los assets (/_astro/*) se sirven bajo /web, el punto de montaje de la Node App en cPanel
  build: { assetsPrefix: '/web' },
  server: { port: 4321 },
  security: { checkOrigin: false },
});
