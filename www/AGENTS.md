## Where things live

- **`DESIGN.md` is the design authority** — every type, spacing, radius, colour,
  elevation and motion value on the site is declared there, and
  `src/lib/designScale.test.ts` fails on a value that is not (`bun run test:www`).
  A value the site genuinely needs is added to that document first.
- **The landing page is composed, not written in one file.** `src/pages/index.astro`
  holds the release-version statement and the structured data, then renders one
  module per section from `src/components/sections/`, in the approved order:
  `HeroSection` → `BuildOfferSection` → `FeatureSection` → `TimelineSection` →
  `OpenSourceSection` → `FaqSection`. Change a section by editing its own module; a
  section's markup does not belong in the page, and `src/lib/page-shell.test.ts`
  asserts that.
- **The feature timeline reuses the tour's panels, and its steps are data.**
  `src/data/timeline.ts` names Guided Tour stops rather than panels or captions, so
  the served steps cannot drift from the tour. `src/components/timeline/` renders
  those panels once at build time (no browser JavaScript), and the steps are a
  two-column grid of cards (one column below `md`) with nothing pinned: no sticky
  stage, no viewport-height step, no script hook, so reduced motion and a blocked
  script are the same page. `src/lib/feature-timeline.test.ts` asserts the grid.
- **Shared chrome lives in `src/components/chrome/`** (`SiteNav`, `SiteFooter`),
  rendered by `src/layouts/Layout.astro` on every page. Nav and footer link only
  to routes the site serves.
- **The product claim has one source: `src/data/product.json`.** The layout's
  default description, the OpenGraph/Twitter tags built from it, the structured
  data's descriptions and the social preview image
  (`scripts/generate-og.mjs` → `scripts/og-card.mjs`) all read it. Do not restate
  the sentence anywhere; `src/lib/product-claim.test.ts` fails if a second copy
  appears.
- **The theme is applied before the first paint** by a classic inline script in
  `Layout.astro`'s `<head>` (it reads the same `gridline-theme` key and sets the
  same `light` class that `public/landing.js` toggles). A deferred script cannot
  do this job — it paints the wrong theme first.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
