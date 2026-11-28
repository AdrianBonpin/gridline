import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chunkGraph, emittedChunks, readChunk, shippedScripts } from "../../../../lib/servedScripts";

/**
 * The visualizer's cost, judged on the shipped artifact.
 *
 * The ticket's real constraint is not "the panel renders a diagram" — that is
 * asserted in jsdom against the real library — but **what the page fetches, and
 * when**. Three things make that true or false, and none of them is visible from
 * a component test:
 *
 * 1. **Which chunks the page asks for.** The hero's first-party JavaScript is a
 *    budgeted number, so a static import of `@xyflow/react` from anything the
 *    island loads would break it. This file walks the built `index.html`'s real
 *    script graph (through `lib/servedScripts.ts`, which
 *    `lib/panel-payload.test.ts` uses too) and fails if the library is reachable
 *    from it.
 * 2. **That `dagre` is not in the browser at all.** The layout is computed at
 *    build time (`scripts/generate-schema-layout.ts`, ADR 0007) precisely because
 *    the panel's budget cannot hold React Flow *and* `dagre`. A `dagre` string
 *    reappearing anywhere in `dist` is the failure that would silently add ~26 KB.
 * 3. **What the deferred chunk costs**, against the panel's ceiling — **under both
 *    gzip engines**, because the suite runs under Node and Bun's zlib returns ~1%
 *    more on the same bytes. A margin measured under one engine is not a margin.
 *
 * The ceiling is the spec's **amended** 65 KB (66,560 B) for this panel: React
 * Flow ships as one pre-bundled module that does not tree-shake, so ~60 KB of the
 * panel is irreducible (removing the canvas's `<Controls>` saves 55 B). The
 * amendment, the per-engine measurements and the fact that the user approved it
 * are in the spec and in `docs/adr/0007`; a change that pushes past 66,560 B is a
 * defect again.
 *
 * The panel is also held to **one request**: the library chunk, the shell, and
 * nothing else. That is why the card's glyphs are raw SVG in `visualizer/Glyph.tsx`
 * — imported from `lucide-react` they fanned out into three more chunks.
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

/**
 * The spec's amended ceiling for this panel (65 KB), and the only panel exempt
 * from the 60 KB per-panel rule. See the amendment in the spec and ADR 0007.
 */
const VISUALIZER_PANEL_BUDGET_BYTES = 65 * 1024;

/**
 * A string only the diagram's module contains, used to find its chunk: the value
 * of the canvas's marker attribute. The panel shell carries a different one
 * (`data-schema-diagram-loading`), the placeholder shown while the chunk is in
 * flight.
 */
const DIAGRAM_MARKER = "gridline-demo-schema";
/** The rendering library, by a class name its output and its stylesheet both carry. */
const REACT_FLOW_MARKER = "react-flow";
/**
 * Strings `dagre` leaves in a minified bundle (property names survive, comments
 * do not). `network-simplex` is its ranker, `graphlib` the graph library it
 * depends on, `barycenter` one of its orderers; none appears in React Flow or in
 * the site's own code.
 */
const DAGRE_FINGERPRINTS = ["network-simplex", "graphlib", "barycenter"];

const servedIndex = built ? readFileSync(BUILT_INDEX, "utf8") : "";
const initial = built ? shippedScripts(DIST, servedIndex) : new Set<string>();
const emitted = built ? emittedChunks(DIST) : [];
const assets = existsSync(join(DIST, "_astro")) ? readdirSync(join(DIST, "_astro")) : [];
const emittedCss = assets.filter((name) => name.endsWith(".css")).map((name) => `/_astro/${name}`);

/** The one chunk that carries the diagram's module. */
function diagramChunk(): string {
  const matches = emitted.filter((url) => readChunk(DIST, url).includes(DIAGRAM_MARKER));
  expect(
    matches,
    `no built chunk carries the schema diagram, or more than one does (${matches.join(", ") || "none"})`,
  ).toHaveLength(1);
  return matches[0];
}

/** What displaying the panel fetches: the diagram's chunk and its on-demand children. */
function diagramGraph(entry: string): string[] {
  return [...chunkGraph(DIST, entry, true)].filter((url) => !initial.has(url)).sort();
}

/** The same gzip call the budget is quoted from, under a chosen engine. */
const ENGINE_SCRIPT = join(WWW_ROOT, "scripts", "gzip-sizes.mjs");

interface Payload {
  engine: string;
  byUrl: Map<string, number>;
  total: number;
}

/**
 * Gzip every URL under one engine, out of process.
 *
 * Out of process because the point is the *engine's* zlib: the suite runs under
 * Node, and `bun` is the one that disagrees. `process.execPath` is the engine the
 * tests already run on, so "node" is not a guess.
 */
function measureUnder(engine: "node" | "bun", urls: readonly string[]): Payload {
  const files = urls.map((url) => `dist/${url.replace(/^\//, "")}`);
  const command = engine === "bun" ? "bun" : process.execPath;
  let output: string;
  try {
    output = execFileSync(command, [ENGINE_SCRIPT], {
      cwd: WWW_ROOT,
      input: JSON.stringify(files),
      encoding: "utf8",
    });
  } catch (error) {
    throw new Error(
      `the panel could not be measured under ${engine}: ${String(error)}. Bun is the engine the site ` +
        "is built with (`.bun-version`) and the one that returns larger gzip sizes, so both engines " +
        "have to be measurable for this ceiling to mean anything.",
    );
  }

  const parsed = JSON.parse(output) as { engine: string; bytes: Record<string, number> };
  const byUrl = new Map<string, number>();
  let total = 0;
  for (const url of urls) {
    const bytes = parsed.bytes[`dist/${url.replace(/^\//, "")}`];
    expect(bytes, `no measurement was returned for ${url}`).toBeTypeOf("number");
    byUrl.set(url, bytes);
    total += bytes;
  }
  return { engine: parsed.engine, byUrl, total };
}

const describeLine = (payload: Payload, urls: readonly string[]) =>
  `${payload.engine}: ${payload.total} B (${(payload.total / 1024).toFixed(2)} KB) — ${urls
    .map((url) => `${url} ${payload.byUrl.get(url)} B`)
    .join(", ")}`;

describe.skipIf(!built && !required)("the diagram's code is deferred, not shipped with the hero", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("no chunk the page loads before an interaction carries React Flow or the diagram", () => {
    expect(initial.size, "no first-party script is reachable from the built page").toBeGreaterThan(0);

    for (const url of initial) {
      const source = readChunk(DIST, url);
      expect(
        source.includes(REACT_FLOW_MARKER),
        `${url} is loaded before any interaction and carries React Flow: the panel's library is in ` +
          "the hero's initial JavaScript, which has a budget of its own",
      ).toBe(false);
      expect(
        source.includes(DIAGRAM_MARKER),
        `${url} is loaded before any interaction and carries the diagram's own module`,
      ).toBe(false);
    }
  });

  it("ships no dagre anywhere: the layout is computed at build time", () => {
    // ADR 0007: dagre runs in `scripts/generate-schema-layout.ts`, not in the
    // browser. It would cost ~26 KB gzip — more than this panel's ceiling has
    // above React Flow — so its return to `dist` is a failure, in the initial
    // graph or the deferred one. `layout.test.ts` proves the committed positions
    // are still dagre's.
    for (const url of emitted) {
      const source = readChunk(DIST, url);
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

    // The panel fetches its own chunk and nothing else: a second request means part
    // of the diagram escaped into a chunk the panel has to ask for separately
    // (which is what importing lucide glyphs from "lucide-react" did — three icon
    // chunks, 726 B). React's runtime is shared with the island and already
    // downloaded, so it is not counted as a request of this panel's.
    expect(
      diagramGraph(entry),
      "displaying the panel fetches more than its own chunk",
    ).toEqual([entry]);
    expect(
      readChunk(DIST, entry).includes(REACT_FLOW_MARKER),
      "the diagram's chunk does not contain React Flow, so the panel is not drawing with the app's library",
    ).toBe(true);
  });

  it("ships React Flow's styles as a stylesheet, not inlined into the deferred JavaScript", () => {
    // A CSS-in-JS import would put the canvas's rules inside the JS chunk, where
    // they would count against the panel's ceiling. React Flow's stylesheet is its
    // own asset: the build extracts it, so the rules are CSS the browser caches
    // rather than bytes parsed as script.
    const stylesheet = emittedCss.find((url) =>
      readFileSync(join(DIST, url.replace(/^\//, "")), "utf8").includes(`.${REACT_FLOW_MARKER}__node`),
    );
    expect(stylesheet, "the build emitted no stylesheet carrying React Flow's canvas rules").toBeTruthy();

    // Astro links an island's stylesheets from the document, including the ones in
    // a lazily imported module — so this is ~2.6 KB of CSS every visitor downloads,
    // not something the panel defers. It is CSS, not script, and it is recorded
    // here so the number is not a surprise later.
    const css = measureUnder("bun", [stylesheet as string]).total;
    expect(css, `the canvas's stylesheet is ${css} B gzip, larger than the reference this ticket measured`).toBeLessThan(
      4 * 1024,
    );
  });

  it("does not ask the browser to preload the chunk from the page's markup", () => {
    // The panel is reached by walking the tour, not by the viewport: nothing in the
    // served HTML may point at the chunk (a `modulepreload` or `preload` would fetch
    // it for every visitor, which is the budget the hero cannot afford).
    const entry = diagramChunk();
    expect(
      servedIndex.includes(entry),
      `the served page names the diagram's chunk ${entry}, so it is fetched before the panel is shown`,
    ).toBe(false);
  });

  it("keeps the deferred chunk inside the amended panel ceiling, under both engines", () => {
    const urls = diagramGraph(diagramChunk());
    expect(urls.length, "the diagram adds no chunk of its own").toBeGreaterThan(0);

    const node = measureUnder("node", urls);
    const bun = measureUnder("bun", urls);
    expect([...node.byUrl.keys()].sort()).toEqual([...bun.byUrl.keys()].sort());

    for (const payload of [node, bun]) {
      expect(
        payload.total,
        `the diagram's chunk is ${payload.total} B gzip under ${payload.engine}, over the ` +
          `${VISUALIZER_PANEL_BUDGET_BYTES} B ceiling for this panel (the spec's amended 65 KB — ` +
          `see the amendment and ADR 0007): ${describeLine(payload, urls)}. React Flow is ~60 KB of ` +
          "it, so a new import here has nowhere to go: it belongs in an asset or another on-demand " +
          "chunk.",
      ).toBeLessThanOrEqual(VISUALIZER_PANEL_BUDGET_BYTES);
    }
  });
});
