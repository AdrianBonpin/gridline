/**
 * The built site, located once.
 *
 * A dozen contracts in this suite judge the artifact a visitor is served —
 * `www/dist`: the HTML, the emitted stylesheet and the shipped JavaScript —
 * rather than the source templates. Each of them used to carry its own copy of
 * "where is `dist`, is it there, and what does the skip say", at its own
 * relative depth, so a change to how the served artifact is found meant editing
 * every one of them and hoping none was missed.
 *
 * This module is that scaffold, once. It changes nothing about what those tests
 * assert: `builtPage()` is the same `existsSync`, `readBuiltPage()` the same
 * `readFileSync`, and `REQUIRE_BUILT_SITE` the same environment switch
 * (`GRIDLINE_REQUIRE_BUILT_SITE=1` turns a missing build into a failure instead
 * of a skip, which is what CI and the release flow set).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The `www/` package root, resolved from this module rather than from each test. */
export const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** Astro's output directory: the site as it is served. */
export const DIST = join(WWW_ROOT, "dist");

/** The landing page, the artifact most of these contracts read. */
export const BUILT_INDEX = join(DIST, "index.html");

/** `/roadmap`, which renders the repository's own `ROADMAP.md`. */
export const BUILT_ROADMAP = join(DIST, "roadmap", "index.html");

/** `/changelog`, which renders `src/data/changelog.ts`'s highlights as Markdown-sourced prose. */
export const BUILT_CHANGELOG = join(DIST, "changelog", "index.html");

/** The landing page's first-party script, which `public/landing.js` is emitted to. */
export const BUILT_LANDING_SCRIPT = join(DIST, "landing.js");

/** Why a built-HTML contract needs a build, in the words its failure uses. */
export const BUILD_HINT =
  "the built site is missing — run `bun run build:www` before the tests (these files judge the " +
  "served artifact — the built HTML, stylesheet and shipped JavaScript — not the source templates)";

/**
 * Whether a missing build is a failure. A local `bun run test:www` on a checkout
 * that has not built skips the built-artifact contracts; a flow that must judge
 * the served output (`ci.yml`, the release gate) sets this and then a missing
 * artifact fails.
 */
export const REQUIRE_BUILT_SITE = process.env.GRIDLINE_REQUIRE_BUILT_SITE === "1";

/** Whether the build emitted this page (the landing page by default). */
export function builtPage(file: string = BUILT_INDEX): boolean {
  return existsSync(file);
}

/** A built page's text, or `""` when the checkout has not built it. */
export function readBuiltPage(file: string = BUILT_INDEX): string {
  return builtPage(file) ? readFileSync(file, "utf8") : "";
}
