import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/**
 * The visualizer's cost, judged on the shipped artifact.
 *
 * The ticket's real constraint is not "the panel renders a diagram" — that is
 * asserted in jsdom against the real libraries — but **what the page fetches, and
 * when**. Three things make that true or false, and none can be seen from a
 * component test:
 *
 * 1. **Which chunks the page asks for.** The hero's first-party JavaScript is
 *    within ~1 KB of its budget, so a static import of `@xyflow/react` from
 *    anything the island loads would break it. This file walks the built
 *    `index.html`'s real script graph (the way
 *    `src/lib/background-field-contract.test.ts` does) and fails if the library
 *    is reachable from it.
 * 2. **That `dagre` is not in the browser at all.** The layout is computed at
 *    build time (`scripts/generate-schema-layout.ts`, ADR 0007) precisely because
 *    the panel budget cannot hold React Flow *and* `dagre`. A dependency on
 *    `dagre` reappearing anywhere in `dist` is the failure that would silently
 *    blow the panel budget by ~26 KB.
 * 3. **What the deferred chunk costs**, against the spec's 60 KB budget for a
 *    lazily loaded panel.
 *
 * Measured today: initial 91,444 B of 92,160 B; the diagram's chunk 61,331 B of
 * 61,440 B.
 * The panel budget's headroom is **109 bytes** — React Flow is a single
 * pre-bundled entry point, so no import can be trimmed (removing `<Controls>`
 * saves 39 B and `<Background>` 7 B; both stay, for parity with the app). That is
 * why this test names the exact bytes in its failure message: the next import
 * added to that chunk will break the budget, and it should break it here rather
 * than in production.
 *
 * What this cannot see is whether a browser actually deferred the fetch — that is
 * what the missing `<link rel="modulepreload">`, the absent CSS reference and the
 * chunk's absence from the initial graph establish together.
 *
 * Skips itself on a checkout that has not built; `GRIDLINE_REQUIRE_BUILT_SITE=1`
 * makes a missing build a failure instead.
 */
const required = process.env.GRIDLINE_REQUIRE_BUILT_SITE === "1";

const WWW_ROOT = fileURLToPath(new URL("../../../../..", import.meta.url));
const DIST = join(WWW_ROOT, "dist");
const BUILT_INDEX = join(DIST, "index.html");
const built = existsSync(BUILT_INDEX);

const BUILD_HINT =
  "the built site is missing — run `bun run build:www` before the tests (this file judges the " +
  "shipped JavaScript, not the source)";

/** The spec's budget for any single lazily loaded panel. */
const LAZY_PANEL_BUDGET_BYTES = 60 * 1024;
/** The page's own budget before any interaction, which the diagram must not touch. */
const FIRST_PARTY_BUDGET_BYTES = 90 * 1024;

/**
 * A string only the diagram's module contains, used to find its chunk: the value
 * of the canvas's own marker attribute. The panel shell carries a different one
 * (`data-schema-diagram-loading`), which is the placeholder the visitor sees while
 * the chunk is in flight.
 */
const DIAGRAM_MARKER = "gridline-demo-schema";
/** The rendering library, by a class name its output and its stylesheet both carry. */
const REACT_FLOW_MARKER = "react-flow";
/**
 * Strings `dagre` leaves in a minified bundle (property names survive, comments
 * do not). `network-simplex` is its ranker, `graphlib` the graph library it
 * depends on; neither string appears in React Flow or in the site's own code.
 */
const DAGRE_FINGERPRINTS = ["network-simplex", "graphlib", "barycenter"];

const servedIndex = built ? readFileSync(BUILT_INDEX, "utf8") : "";

const fileOf = (url: string) => join(DIST, url.replace(/^\//, ""));
const gzipBytes = (url: string) => gzipSync(readFileSync(fileOf(url))).length;
const readChunk = (url: string) => readFileSync(fileOf(url), "utf8");

/** The ES module imports a built chunk names, as served URLs. */
function importsOf(url: string): string[] {
  if (!existsSync(fileOf(url))) return [];
  return [...readChunk(url).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+\.js)["']/g)].map(
    (match) => posix.resolve(posix.dirname(url), match[1]),
  );
}

/**
 * Every first-party script `/` loads before an interaction: the `<script src>`
 * tags, the island's own `component-url` / `renderer-url` module graph, and
 * anything those modules import statically. A chunk reached only by a dynamic
 * `import()` is not in this set.
 */
function initialScripts(html: string): Set<string> {
  const roots = new Set<string>();
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
    if (match[1].startsWith("/")) roots.add(match[1]);
  }
  for (const match of html.matchAll(/\b(?:component|renderer|opts)-url=["']([^"']+)["']/gi)) {
    if (match[1].startsWith("/")) roots.add(match[1]);
  }

  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const url = queue.pop() as string;
    if (seen.has(url) || !url.endsWith(".js")) continue;
    seen.add(url);
    queue.push(...importsOf(url));
  }
  return seen;
}

const initial = built ? initialScripts(servedIndex) : new Set<string>();

const assets = existsSync(join(DIST, "_astro")) ? readdirSync(join(DIST, "_astro")) : [];
const emitted = assets.filter((name) => name.endsWith(".js")).map((name) => `/_astro/${name}`);
const emittedCss = assets.filter((name) => name.endsWith(".css")).map((name) => `/_astro/${name}`);

/** The one chunk that carries the diagram's module. */
function diagramChunk(): string {
  const matches = emitted.filter((url) => readChunk(url).includes(DIAGRAM_MARKER));
  expect(
    matches,
    `no built chunk carries the schema diagram, or more than one does (${matches.join(", ")})`,
  ).toHaveLength(1);
  return matches[0];
}

/** The diagram's chunk and everything it statically imports. */
function lazyGraph(entry: string): Set<string> {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const url = queue.pop() as string;
    if (seen.has(url) || !url.endsWith(".js")) continue;
    seen.add(url);
    queue.push(...importsOf(url));
  }
  return seen;
}

describe.skipIf(!built && !required)("the diagram's code is deferred, not shipped with the hero", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("no chunk the page loads before an interaction carries React Flow or the diagram", () => {
    expect(initial.size, "no first-party script is reachable from the built page").toBeGreaterThan(0);

    for (const url of initial) {
      const source = readChunk(url);
      expect(
        source.includes(REACT_FLOW_MARKER),
        `${url} is loaded before any interaction and carries React Flow: the panel's library is in ` +
          "the hero's initial JavaScript, which is already within a kilobyte of its budget",
      ).toBe(false);
      expect(
        source.includes(DIAGRAM_MARKER),
        `${url} is loaded before any interaction and carries the diagram's own module`,
      ).toBe(false);
    }
  });

  it("ships no dagre anywhere: the layout is computed at build time", () => {
    // ADR 0007: dagre runs in `scripts/generate-schema-layout.ts`, not in the
    // browser. It would cost ~26 KB gzip — more than the panel budget has left —
    // so its return to `dist` is a failure, in the initial graph or the deferred
    // one. `layout.test.ts` proves the committed positions are still dagre's.
    for (const url of emitted) {
      const source = readChunk(url);
      for (const fingerprint of DAGRE_FINGERPRINTS) {
        expect(
          source.includes(fingerprint),
          `${url} carries "${fingerprint}", so dagre is in the browser graph: the diagram's layout ` +
            "must stay a build-time computation (see docs/adr/0007-visualizer-panel-budget.md)",
        ).toBe(false);
      }
    }
  });

  it("serves the diagram as one deferred chunk, reachable only by the panel's dynamic import", () => {
    const entry = diagramChunk();
    expect(
      initial.has(entry),
      `${entry} is part of the page's initial script graph, so the browser fetches it before the ` +
        "visitor reaches the visualizer stop",
    ).toBe(false);

    // The panel adds exactly one request. Everything else it imports is React's
    // runtime, which the island already loaded — sharing it is the point of a
    // bundler, and re-fetching it would be the defect.
    const graph = lazyGraph(entry);
    const added = [...graph].filter((url) => !initial.has(url));
    expect(
      added,
      `the panel fetches more than its own chunk: ${added.join(", ")}. A second deferred request means ` +
        "part of the diagram escaped into a chunk the panel has to ask for separately",
    ).toEqual([entry]);
    for (const url of graph) {
      expect(url.startsWith("/_astro/"), `the diagram imports ${url}, which is not a build chunk`).toBe(true);
    }
    expect(
      [...graph].some((url) => readChunk(url).includes(REACT_FLOW_MARKER)),
      "the diagram's chunk graph does not contain React Flow, so the panel is not drawing with the app's library",
    ).toBe(true);
  });

  it("ships React Flow's styles as a stylesheet, not inlined into the deferred JavaScript", () => {
    // A CSS-in-JS import would put the canvas's rules inside the JS chunk, where
    // they would count against the panel budget. React Flow's stylesheet is its
    // own asset: the build extracts it, so the rules are CSS the browser caches
    // rather than bytes parsed as script.
    const stylesheet = emittedCss.find((url) =>
      readFileSync(fileOf(url), "utf8").includes(`.${REACT_FLOW_MARKER}__node`),
    );
    expect(stylesheet, "the build emitted no stylesheet carrying React Flow's canvas rules").toBeTruthy();

    // Astro links an island's stylesheets from the document, including the ones
    // in a lazily imported module — so this is a 2.6 KB stylesheet every visitor
    // downloads, not something the panel defers. It is CSS, not script, and it is
    // recorded here so the number is not a surprise later.
    const css = gzipBytes(stylesheet as string);
    expect(css, `the canvas's stylesheet is ${css} B gzip, larger than the reference this ticket measured`).toBeLessThan(
      4 * 1024,
    );
    expect(
      readChunk(diagramChunk()).includes("react-flow__node\n"),
      "the canvas's CSS is inlined into the deferred JavaScript chunk",
    ).toBe(false);
  });

  it("does not ask the browser to preload the chunk from the page's markup", () => {
    // The panel is reached by a click, not by the viewport: nothing in the served
    // HTML may point at the chunk (a `modulepreload` or `preload` would fetch it
    // for every visitor, which is exactly the budget the hero cannot afford).
    const entry = diagramChunk();
    expect(
      servedIndex.includes(entry),
      `the served page names the diagram's chunk ${entry}, so it is fetched before the panel is shown`,
    ).toBe(false);
  });

  it("keeps the deferred chunk inside the lazily-loaded-panel budget", () => {
    // The bytes this panel costs: everything it imports that the page had not
    // already fetched. React's runtime is shared with the hero, so counting it
    // again would be double-counting the same download.
    const graph = [...lazyGraph(diagramChunk())].filter((url) => !initial.has(url)).sort();
    const measured = graph.map((url) => ({ url, bytes: gzipBytes(url) }));
    const total = measured.reduce((sum, chunk) => sum + chunk.bytes, 0);

    expect(
      total,
      `the diagram's chunk graph is ${total} B gzip (${(total / 1024).toFixed(2)} KB), and the ` +
        `budget for a lazily loaded panel is ${LAZY_PANEL_BUDGET_BYTES} B. It is a pre-bundled entry ` +
        `point, so nothing can be tree-shaken out of it: React Flow is ~59.6 KB of it and the rest is ` +
        `this panel's own code. A new import here has nowhere to go — move it into an asset or a ` +
        `second lazily loaded chunk. Measured: ${measured
          .map((chunk) => `${chunk.url} ${chunk.bytes} B`)
          .join(", ")}`,
    ).toBeLessThanOrEqual(LAZY_PANEL_BUDGET_BYTES);
  });

  it("leaves the hero's own JavaScript inside its budget", () => {
    const measured = [...initial].sort().map((url) => ({ url, bytes: gzipBytes(url) }));
    const total = measured.reduce((sum, chunk) => sum + chunk.bytes, 0);

    expect(
      total,
      `first-party JavaScript on / is ${total} B gzip (${(total / 1024).toFixed(2)} KB), over the ` +
        `${FIRST_PARTY_BUDGET_BYTES} B budget: ${measured
          .map((chunk) => `${chunk.url} ${chunk.bytes} B`)
          .join(", ")}`,
    ).toBeLessThanOrEqual(FIRST_PARTY_BUDGET_BYTES);
  });
});
