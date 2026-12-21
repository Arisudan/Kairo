import { defineConfig } from 'astro/config';

// Served at https://arisudan.github.io/portfolio/ (GitHub Pages project site).
export default defineConfig({
  site: 'https://arisudan.github.io',
  base: '/portfolio',
  trailingSlash: 'ignore',
});
