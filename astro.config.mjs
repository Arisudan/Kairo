import { defineConfig } from 'astro/config';

// Served at https://arisudan.github.io/Kairo/ (GitHub Pages project site).
export default defineConfig({
  site: 'https://arisudan.github.io',
  base: '/Kairo',
  trailingSlash: 'ignore',
});
