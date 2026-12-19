# Portfolio

Personal portfolio of Arisudan TH.: <https://arisudan.github.io/portfolio/>

Static site built with [Astro](https://astro.build). All content is in `src/data/site.ts`.

```sh
npm install --ignore-scripts
npm run dev      # local dev server
npm run build    # static output in dist/
```

Deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.

3D: three.js (MIT). The soft studio reflections use three.js's RoomEnvironment, derived from model-viewer (Apache-2.0). All models are built in code; no external assets.

Fonts: Space Grotesk, JetBrains Mono and Pixelify Sans, SIL Open Font License 1.1, via Fontsource.
No trackers, cookies or third-party requests at runtime.
