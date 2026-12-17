import { defineConfig } from 'vite';

// base './' so the built site works from any folder (GitHub Pages, a file server, …)
export default defineConfig({
  base: './',
  test: { environment: 'jsdom' }
});
