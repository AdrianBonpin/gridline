import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFERRED_PANEL_IDS, EAGER_PANEL_IDS, PANELS } from "../components/hero/panels";
import { TOUR_STOPS } from "../components/tour/stops";
import { TIMELINE_STEPS } from "../data/timeline";
import type { PanelId } from "../components/tour/types";
import { chunkGraph, emittedChunks, readChunk, shippedScripts } from "./servedScripts";
import { BUILT_INDEX, BUILD_HINT, DIST, REQUIRE_BUILT_SITE, WWW_ROOT, builtPage } from "./builtSite";

/**
 * The hero's payload, judged on the shipped artifact — under **both** gzip
 * engines.
 *
 * The spec sets three budgets: the page's first-party JavaScript before any
 * interaction is ≤ 90 KB gzip, any single lazily loaded panel is ≤ 60 KB gzip,
 * and the total for a visitor who walks the entire tour is ≤ 200 KB gzip. All
 * three are asserted here, so a regression cannot hide in the sum — six panels
 * each inside their own ceiling can still add up to a page nobody would have
 * chosen. A budget overrun is a defect rather than a trade-off to note — with one
 * recorded amendment: the schema-visualizer panel is held to 65 KB, because React Flow's
 * rendering bundle is irreducible (it ships pre-bundled and does not tree-shake)
 * and the panel cannot be built without it (the amendment is in the spec, the
 * measurements are in ADR 0007, and the limit is a decision the user took rather
 * than a number this file chose). Three things make that true or false, and none
 * of them is visible from a component test:
 *
 * 1. **Which modules the page asks for.** Only the first painted stop's panel may
 *    be in the island's chunk (it has to be: its markup is the served HTML, see
 *    `tour/first-paint.test.ts`). Every other panel is a separate chunk the
 *    browser fetches when its stop is first shown, and this file fails if one of
 *    them is reachable from the initial graph — statically, through a shared part,
 *    or by the markup preloading it.
 * 2. **What each deferred panel then costs**, against the per-panel budget.
 * 3. **Which engine measured it.** This is the failure that hid for a while: the
 *    suite runs under Node's zlib (Vitest forks Node even when invoked as
 *    `bun run test:www`), and Bun's returns ~1% more on the same bytes — 91,406 B
 *    vs 92,304 B at the previous tip, which is inside the budget under one engine
 *    and over it under the other. So both are measured here, through
 *    `scripts/gzip-sizes.mjs`, and both must be inside the budget.
 *
 * Skips itself on a checkout that has not built; `GRIDLINE_REQUIRE_BUILT_SITE=1`
 * makes a missing build a failure instead.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();

/** The spec's budget: first-party JavaScript on `/` before any interaction. */
const FIRST_PARTY_BUDGET_BYTES = 90 * 1024;
/** The spec's budget: any single lazily loaded panel. */
const LAZY_PANEL_BUDGET_BYTES = 60 * 1024;
/**
 * The spec's budget for a visitor who walked the entire tour: every panel the
 * tour can show, plus the page's own graph, counted once each. It is measured
 * because the per-panel ceilings do not bound a sum — six panels each inside
 * their own budget can still add up to a page nobody would have chosen.
 */
const WHOLE_TOUR_BUDGET_BYTES = 200 * 1024;
/**
 * The spec's **amended** ceiling for the schema-visualizer panel, and the only
 * panel exempt from the 60 KB rule.
 *
 * It is an amendment, not a renegotiation by whoever needed room: `@xyflow/react`
 * ships as one pre-bundled module that does not tree-shake, so React Flow alone is
 * ~60 KB gzip and the panel's own shell, cards, edges and generated layout sit on
 * top of it. Measured on `www/dist` after the replica's port of the app's chrome:
 * 63,219 B under Node, 63,932 B under Bun (the shell plus the diagram chunk). The
 * decision and its numbers are recorded in the spec's amendment and in ADR 0007;
 * a change that pushes past 66,560 B is a defect again.
 */
const VISUALIZER_PANEL_BUDGET_BYTES = 65 * 1024;

/** The ceiling that applies to one panel. */
const budgetFor = (id: PanelId): number =>
  id === "visualizer" ? VISUALIZER_PANEL_BUDGET_BYTES : LAZY_PANEL_BUDGET_BYTES;

/**
 * What the page's budget must have left over. The page is not a finished thing,
 * and a payload that fits by 300 bytes only fits until the next commit. A change
 * that eats this reserve has to say so here.
 *
 * Re-baselined from 4 KB to 2,500 B with the visualizer's amendment. The feature
 * timeline (ticket 14) has since landed: its panels are server-rendered static
 * markup and it now lays them out as a grid with no pinning, so it costs the
 * browser no JavaScript at all (the pinning block that used to live in
 * `landing.js` is gone, and its removal is measured below).
 *
 * **Re-baselined to 64 B when the Demo Replica was rebuilt from the application's
 * own components — the reserve, spent deliberately and on the record.** The 2,500 B
 * floor was *suspended*, not re-baselined into a new budget: the spec's 90 KB
 * ceiling above is untouched and still asserts, and so does every other ceiling in
 * this file.
 *
 * - The replica's Home screen is the page's one *eager* panel — its markup is the
 *   HTML a visitor receives before any script runs (`tour/first-paint.test.ts`) —
 *   so its weight is charged to this budget and cannot be moved to a deferred
 *   chunk without serving a blank hero.
 * - Rendering the app's real `HomeScreen`, `ActionRow`, `SearchBar`,
 *   `RecentConnectionsStrip` and `ConnectionGrid`/`ConnectionCard` instead of the
 *   approximation that stood in for them is what spent it: the eager chunk went
 *   from ~4.6 KB to ~7.1 KB gzip. That is the maintainer's revision (“explicit 1:1
 *   with the actual design”), and the alternative on offer was a cheaper screen
 *   that does not show the product.
 * - Measured on the tree the replica landed on: **90,701 B under Node, 91,518 B under
 *   Bun** against 92,160 B, i.e. 1,459 B and 642 B free. Both engines are asserted, so
 *   the smaller number is the one that exists. The replica's visualizer, objects and
 *   tools ports added to those panels' *deferred* graphs only, but they cost the eager
 *   graph 283 B anyway: lucide ships one module per icon, so a deferred panel importing
 *   an icon the Home screen also draws (`search`, `tag`, `upload`, `chevron-down`) split
 *   it into a chunk the initial graph pays a separate gzip stream for. Rendering those
 *   four inline (`panels/panelGlyphs.tsx`, the same move `visualizer/Glyph.tsx` records)
 *   gave 851 B of chunks back for 637 B net, so the tree lands 309 B *under* the
 *   pre-port baseline rather than over it.
 * - The committed remainder is 64 B rather than the measured 642 B because the floor
 *   has to survive gzip variance — between the two engines here, and between the
 *   Node on a laptop and the Node in CI — while staying nonzero so a page that
 *   reaches the ceiling still fails. It is a margin, not a claim about the slack.
 * - **This is a temporary thin reserve, and it is funded.** One of the two queued
 *   items has landed: the feature timeline is a 2-column grid now, so the pinning
 *   block left `landing.js` and the initial graph fell from 90,701 B to **90,467 B**
 *   under Node and from 91,518 B to **91,288 B** under Bun — **234 B / 230 B freed**,
 *   i.e. 1,693 B and 872 B free against the 92,160 B ceiling. The themes/accents
 *   showcase is still queued and is CSS-only for the same reason. The floor below
 *   stays at 64 B: that is the number the tour chrome's own item has to fit under,
 *   and it is not raised here to claim slack that has already been promised away.
 *   Until that lands, a change that needs room has two honest moves — shed weight
 *   from the eager graph (the replica's Home and `demoData` are the only things in
 *   it this project owns), or take a decision to raise the spec's budget in the
 *   open. It is not to lower this floor without saying so, and it is not to buy
 *   bytes back by dropping the app fidelity the replica exists to show.
 * - **The download section's re-layout cost this graph 336 B Node / 338 B Bun**,
 *   and it is charged here rather than waved through: the promotion is a DOM move
 *   in `landing.js` (the file went from 3,395 / 3,392 B to 3,731 / 3,730 B), not a
 *   new dependency, and the section's markup and stylesheet are served HTML and
 *   CSS, which this budget does not count. Measured after it landed: **90,074 B
 *   under Node and 90,882 B under Bun** against 92,160 B — 2,086 B and 1,278 B
 *   free, so the 64 B floor still holds with room, and the visualizer amendment
 *   above is untouched.
 */
const REQUIRED_HEADROOM_BYTES = 64;

const servedIndex = built ? readFileSync(BUILT_INDEX, "utf8") : "";
const initial = built ? shippedScripts(DIST, servedIndex) : new Set<string>();
const emitted = built ? emittedChunks(DIST) : [];

/** The stop that shows a panel, so its label is the panel's accessible name. */
function stopOfPanel(panel: PanelId) {
  const stop = TOUR_STOPS.find((candidate) => candidate.panel === panel);
  if (!stop) throw new Error(`no tour stop shows the "${panel}" panel`);
  return stop;
}

/**
 * A string only that panel's module contains: the accessible name of the region
 * it renders. Derived from the stop data rather than hand-written, so a renamed
 * stop cannot silently stop being measured.
 */
const markerOf = (panel: PanelId) => `${stopOfPanel(panel).label} panel`;

/** The one built chunk that carries a panel's module. */
function chunkOf(panel: PanelId): string {
  const marker = markerOf(panel);
  const chunks = emitted.filter((url) => readChunk(DIST, url).includes(marker));
  expect(
    chunks,
    `no built chunk carries the "${panel}" panel, or more than one does (${chunks.join(", ") || "none"})`,
  ).toHaveLength(1);
  return chunks[0];
}

/** What a panel adds to the download when it is displayed. */
function panelGraph(panel: PanelId): Set<string> {
  return new Set([...chunkGraph(DIST, chunkOf(panel), true)].filter((url) => !initial.has(url)));
}

/** The measurement script: the same gzip call, run under a chosen engine. */
const ENGINE_SCRIPT = join(WWW_ROOT, "scripts", "gzip-sizes.mjs");

interface Payload {
  engine: string;
  /** Gzip bytes per served URL. */
  byUrl: Map<string, number>;
  total: number;
}

/**
 * Gzip every URL under one engine, out of process.
 *
 * Out of process because the point is the *engine's* zlib: the suite runs under
 * Node, and `bun` is the one that disagrees. `process.execPath` is the engine the
 * tests are already running on, so "node" is not a guess either.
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
      `the payload could not be measured under ${engine}: ${String(error)}. Bun is the engine the ` +
        "site is built with (`.bun-version`) and the one that returns larger gzip sizes, so both " +
        "engines have to be measurable for this budget to mean anything.",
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
  `${payload.engine}: ${payload.total} B (${(payload.total / 1024).toFixed(2)} KB) — ${[...urls]
    .sort()
    .map((url) => `${url} ${payload.byUrl.get(url)} B`)
    .join(", ")}`;

describe.skipIf(!built && !required)("only the first painted stop's panel is in the page", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("keeps exactly one panel eager, and it is the stop the tour opens on", () => {
    // The eager panel is the one in the served HTML. If a second panel becomes
    // eager it ships to every visitor again; if the first one stops being eager
    // the hero is blank until a script runs.
    expect(EAGER_PANEL_IDS).toEqual([TOUR_STOPS[0].panel]);
    expect(DEFERRED_PANEL_IDS).toHaveLength(Object.keys(PANELS).length - 1);
    for (const stop of TOUR_STOPS) {
      expect(
        [...EAGER_PANEL_IDS, ...DEFERRED_PANEL_IDS],
        `the tour shows the "${stop.panel}" panel but the registry does not list it`,
      ).toContain(stop.panel);
    }
  });

  it("serves the first panel's markup and the timeline's, with no loading placeholder", () => {
    // The timeline's steps are *static markup*, not deferred chunks: a step's
    // panel is rendered once at build time (components/timeline/staticPanels.ts)
    // and costs no browser JavaScript. So a panel the timeline shows is expected
    // in the served HTML — what must stay true is that its module is not in the
    // initial script graph, which the assertions below measure on the build.
    const servedByTimeline = new Set(TIMELINE_STEPS.map((step) => step.panel));

    for (const id of EAGER_PANEL_IDS) {
      expect(
        servedIndex,
        `the served HTML does not contain the "${id}" panel, so the hero is blank before a script runs`,
      ).toContain(markerOf(id));
    }
    for (const id of DEFERRED_PANEL_IDS) {
      if (servedByTimeline.has(id)) {
        expect(
          servedIndex,
          `the timeline's "${id}" step is not in the served HTML, so the step has no panel until a script runs`,
        ).toContain(markerOf(id));
        continue;
      }
      expect(
        servedIndex.includes(markerOf(id)),
        `the served HTML already contains the "${id}" panel, so a visitor downloads and parses a ` +
          "panel the tour opens on another stop",
      ).toBe(false);
    }
    // The first paint is the panel, not a placeholder for it: the pending state
    // exists for stops the visitor walks to, never for the one the page opens on.
    expect(servedIndex, "the served HTML carries a panel loading placeholder").not.toContain(
      "data-panel-pending",
    );
  });
});

describe.skipIf(!built && !required)("no deferred panel is in the initial script graph", () => {
  it("reaches every deferred panel only through its own chunk", () => {
    expect(initial.size, "no first-party script is reachable from the built page").toBeGreaterThan(0);

    for (const id of DEFERRED_PANEL_IDS) {
      const entry = chunkOf(id);
      expect(
        initial.has(entry),
        `${entry} is part of the page's initial script graph, so every visitor fetches the "${id}" ` +
          "panel before reaching its stop",
      ).toBe(false);
    }
  });

  it("leaks no panel's module into a chunk the page loads before an interaction", () => {
    // The subtle half: a panel can be a separate chunk *and* still be shipped,
    // because a shared module it uses is statically imported by something eager.
    for (const id of DEFERRED_PANEL_IDS) {
      const marker = markerOf(id);
      for (const url of initial) {
        expect(
          readChunk(DIST, url).includes(marker),
          `${url} is loaded before any interaction and carries the "${id}" panel`,
        ).toBe(false);
      }
    }
  });

  it("keeps the demo content only a deferred panel reads out of the initial graph", () => {
    // The demo's payload is split by *who reads it*, not by taste: the Home panel
    // draws the saved connections and the tour's workspace hook draws the demo rows
    // and the query catalogue, so that content is genuinely eager and stays in
    // `hero/demoData.ts`. The object definitions (`hero/demoObjects.ts`) and the
    // Queries panel's Saved list (`hero/demoSavedQueries.ts`) are read only by
    // deferred panels, so they belong to those panels' chunks. Re-merging either one
    // back into `demoData` would put it in this budget again while every other
    // assertion here still passed — hence a marker from each module.
    for (const [module, marker] of [
      ["demoObjects", "get_user_orders"],
      ["demoSavedQueries", "sq-admins"],
    ] as const) {
      const carriers = emitted.filter((url) => readChunk(DIST, url).includes(marker));
      expect(carriers, `no built chunk carries the demo's ${module} payload`).toHaveLength(1);
      expect(
        initial.has(carriers[0]),
        `${carriers[0]} is loaded before any interaction and carries the demo's ${module} payload, ` +
          "so a deferred-only module has been pulled back into the page's initial graph",
      ).toBe(false);
    }
  });

  it("keeps the eager panel in the island, so the served markup has a script behind it", () => {
    const marker = markerOf(EAGER_PANEL_IDS[0]);
    expect(
      [...initial].some((url) => readChunk(DIST, url).includes(marker)),
      `the "${EAGER_PANEL_IDS[0]}" panel is in the served HTML but no shipped chunk carries it, so ` +
        "the served hero would never become interactive",
    ).toBe(true);
  });

  it("does not ask the browser to fetch a deferred panel from the served markup", () => {
    // A `modulepreload`, a `preload` or a `fetchpriority` hint in the HTML would
    // fetch the chunk for every visitor, which is the budget the page cannot
    // afford — the panel is reached by walking the tour, not by the viewport.
    for (const id of DEFERRED_PANEL_IDS) {
      const entry = chunkOf(id);
      expect(
        servedIndex.includes(entry),
        `the served HTML names ${entry} (the "${id}" panel), so it is fetched before the visit`,
      ).toBe(false);
    }
  });
});

describe.skipIf(!built && !required)("the payload is measured under both gzip engines", () => {
  it("keeps the page's initial JavaScript inside its budget under Node and under Bun", () => {
    const urls = [...initial].sort();
    const node = measureUnder("node", urls);
    const bun = measureUnder("bun", urls);

    // Both engines have to have seen the same files, or the two totals are not
    // about the same page.
    expect([...node.byUrl.keys()].sort()).toEqual([...bun.byUrl.keys()].sort());

    for (const payload of [node, bun]) {
      expect(
        payload.total,
        `first-party JavaScript on / is ${(payload.total / 1024).toFixed(2)} KB gzip under ` +
          `${payload.engine}, over the ${FIRST_PARTY_BUDGET_BYTES / 1024} KB budget: ` +
          describeLine(payload, urls),
      ).toBeLessThanOrEqual(FIRST_PARTY_BUDGET_BYTES);
    }

    // The reserve the next tickets spend, asserted on the larger of the two
    // engines so an engine change cannot quietly consume it.
    const worst = node.total >= bun.total ? node : bun;
    expect(
      FIRST_PARTY_BUDGET_BYTES - worst.total,
      `the page has ${FIRST_PARTY_BUDGET_BYTES - worst.total} B of headroom under ${worst.engine} ` +
        `(${describeLine(worst, urls)}); this budget keeps ${REQUIRED_HEADROOM_BYTES} B free for the ` +
        "tour chrome still landing on top of it, so a change that needs more has to say so here",
    ).toBeGreaterThanOrEqual(REQUIRED_HEADROOM_BYTES);
  });

  it("keeps the whole tour inside its 200 KB budget under both engines", () => {
    // A visitor who walks every stop downloads the page's initial graph and then
    // each stop's panel, once each: the set below is the whole tour's cost. The
    // spec makes this a budget, not an observation — six panels inside their own
    // ceilings can still sum past it, and no per-panel assertion would notice.
    const urls = [
      ...new Set([...initial, ...DEFERRED_PANEL_IDS.flatMap((id) => [...panelGraph(id)])]),
    ].sort();
    expect(
      urls.length,
      "the tour's whole payload is smaller than the page's own graph, so nothing was measured",
    ).toBeGreaterThan(initial.size);

    const node = measureUnder("node", urls);
    const bun = measureUnder("bun", urls);
    expect([...node.byUrl.keys()].sort()).toEqual([...bun.byUrl.keys()].sort());

    for (const payload of [node, bun]) {
      expect(
        payload.total,
        `the whole Guided Tour costs ${payload.total} B gzip (${(payload.total / 1024).toFixed(2)} KB) ` +
          `under ${payload.engine}, over the ${WHOLE_TOUR_BUDGET_BYTES} B (200 KB) budget the spec ` +
          `sets for a visitor who walks every stop: ${describeLine(payload, urls)}`,
      ).toBeLessThanOrEqual(WHOLE_TOUR_BUDGET_BYTES);
    }
  });

  it("keeps every lazily loaded panel inside its own budget under both engines", () => {
    for (const id of DEFERRED_PANEL_IDS) {
      const urls = [...panelGraph(id)].sort();
      expect(urls.length, `the "${id}" panel adds no chunk of its own`).toBeGreaterThan(0);
      const budget = budgetFor(id);

      const node = measureUnder("node", urls);
      const bun = measureUnder("bun", urls);
      for (const payload of [node, bun]) {
        expect(
          payload.total,
          `the "${id}" panel costs ${payload.total} B gzip under ${payload.engine}, over the ` +
            `${budget} B budget for it (${budget === LAZY_PANEL_BUDGET_BYTES ? "the spec's 60 KB per-panel rule" : "the spec's amended 65 KB ceiling — see the amendment and ADR 0007"}): ` +
            describeLine(payload, urls),
        ).toBeLessThanOrEqual(budget);
      }
    }
  });

  it("ships no other lazily loaded chunk over the panel budget", () => {
    // A chunk nothing in the initial graph imports is fetched on demand, whoever
    // asks for it — a shared part, an icon, a second seam inside a panel. None of
    // them may be over the panel budget either. The one panel with an amended
    // ceiling passes that ceiling down to its own chunks (its diagram, its shell),
    // and a chunk no panel accounts for is still held to the 60 KB rule.
    const ceiling = new Map<string, number>();
    for (const id of DEFERRED_PANEL_IDS) {
      for (const url of panelGraph(id)) ceiling.set(url, Math.max(ceiling.get(url) ?? 0, budgetFor(id)));
    }

    const onDemand = emitted.filter((url) => !initial.has(url));
    expect(onDemand.length, "the build emitted no lazily loaded chunk").toBeGreaterThan(0);

    const urls = onDemand.sort();
    const node = measureUnder("node", urls);
    const bun = measureUnder("bun", urls);
    for (const payload of [node, bun]) {
      for (const url of urls) {
        const budget = ceiling.get(url) ?? LAZY_PANEL_BUDGET_BYTES;
        expect(
          payload.byUrl.get(url),
          `${url} is ${payload.byUrl.get(url)} B gzip under ${payload.engine}, over the ` +
            `${budget} B budget for it`,
        ).toBeLessThanOrEqual(budget);
      }
    }
  });
});
