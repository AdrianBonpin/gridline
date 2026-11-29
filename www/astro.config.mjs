// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';

// https://astro.build/config
export default defineConfig({
  site: 'https://getgridline.app',
  compressHTML: true,
  trailingSlash: 'ignore',
  integrations: [
    sitemap(),
    react(),
  ],
  vite: {
    plugins: [tailwindcss()],
    build: {
      /**
       * Keep the Background Field's script an external chunk.
       *
       * Astro inlines any component `<script>` whose emitted chunk is under
       * Vite's `assetsInlineLimit` (4 KB) and imports nothing (`plugin-scripts` →
       * `shouldInlineScriptChunk`). The field's runtime was always just over that
       * line; simplifying it to a particle field (no connecting lines) brought it
       * under, and the decoration silently moved into `index.html` — where no
       * budget measures it, no hash caches it separately from the document, and
       * it costs bytes on the critical document rather than on a deferred
       * request nobody waits for. `background-field-contract.test.ts` fails when
       * the field is not its own chunk, so this is the config that keeps that
       * guard meaningful.
       *
       * The override is named: every other asset keeps Vite's default answer
       * (`undefined` falls back to the 4 KB rule), so nothing else on the site
       * changes inlining behaviour because of it.
       */
      assetsInlineLimit: (filePath) =>
        /BackgroundField\.astro/.test(filePath) ? false : undefined,
    },
  },
});
