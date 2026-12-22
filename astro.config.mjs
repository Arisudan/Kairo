import { defineConfig } from 'astro/config';

// Served at https://arisudan.github.io/kairo/ (GitHub Pages project site).
export default defineConfig({
  site: 'https://arisudan.github.io',
  base: '/kairo',
  trailingSlash: 'ignore',
});
