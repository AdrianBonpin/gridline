# 0007: The visualizer draws live, and its layout is computed at build time

**Status:** Accepted — amended 2026-11-28, approved by the user
**Date:** 2026-11-28

## Context

Two rules in the landing-page spec pull against each other. The schema visualizer must be drawn with the libraries the application uses — `@xyflow/react` with a `dagre` layout (ADR 0004: "the replica uses the same library over demo data") — and **any single lazily loaded panel must stay within 60 KB gzip**.

Measured on the built site, they cannot both hold with both libraries in the browser. The numbers below are from the integration tip after the panel seam (`cbb7963`), gzipped under both engines because the suite holds the budget under both (Bun's zlib returns ~1% more on the same bytes):

| Measured on `www/dist` (gzip) | Node | Bun |
| :--- | ---: | ---: |
| React Flow 12 alone (one pre-bundled entry point, no tree-shaking) | ≈ 60,000 | ≈ 60,700 |
| `dagre` 0.8.5 with `graphlib` and the `lodash` modules it needs | ≈ 26,000 | ≈ 26,300 |
| The panel's chunk with both | 85,943 | — |

React Flow consumes the whole 60 KB panel budget by itself: with `dagre` swapped for a static grid the chunk still measured 59.6 KB (Node, pre-seam base), and **nothing can be trimmed out of React Flow** — it ships as a single pre-bundled module, so removing its `<Controls>` saves 55 B and its `<Background>` 7 B. (The `dagre` figures were measured on the base where the runtime import still existed; `dagre` alone bundles to ~31 KB gzip standalone. Since the decision below, no `dagre` string appears in `dist` at all, and `lazy-chunk.test.ts` fails if one returns.)

## Decision

Keep the rendering live and move the **layout** to build time.

- `@xyflow/react` is a runtime dependency. It draws the cards, the columns and their keys, the crow's-foot relationships, the panning, the zooming and the fit control — the parts a visitor actually sees change.
- `dagre` is a **devDependency**. `www/scripts/generate-schema-layout.ts` runs it over the same `demoTables` the tree and the grid read, with the application's own settings (rankdir `TB`, nodesep 60, ranksep 100, margins 40, from `desktop/src/components/db-viewer/SchemaVisualizerPage.tsx`), and writes the positions to `www/src/components/hero/panels/visualizer/schemaLayout.generated.ts`. The demo schema it lays out is six tables — `users`, `orders`, `products`, `categories`, `audit_log`, `order_summary` — with two foreign keys.
- It runs from `prebuild`, so `bun run build:www` always ships positions computed from the demo schema as it is at that moment, and it can be run alone with `bun run --filter gridline-www layout:schema`.
- The frozen layout cannot rot silently: `layout.test.ts` re-runs `dagre` and compares the output to the committed module, and `layout.ts` refuses at runtime — with the command to run — if the generated cards do not cover exactly the tables they are drawn with.

## Amendment: the panel's ceiling is 65 KB, and who decided it

The first version of this work assumed it fit the 60 KB panel budget with 109 B to spare. It did not. That margin was measured under Node only, and on the pre-seam base where only one dynamic import existed; on the merged base Bun's larger gzip put the panel over, three `lucide-react` glyph imports fanned out into three extra chunks (+726 B and three extra requests), and `dagre`'s absence had to be re-proven.

The user reviewed those measurements and **approved a spec amendment** (recorded in the spec's "Performance budgets" bullet) that raises the ceiling **for this panel only** to **65 KB (66,560 B)**. It is a decision with an owner, not a limit chosen by the agent that needed the room, and the general 60 KB per-panel rule, the page's 90 KB budget, the whole-tour 200 KB budget and the "never loaded before its section nears the viewport" rule are all unchanged.

Cheap wins were taken before the amendment was relied on:

| change | effect (Node / Bun) |
| :--- | :--- |
| the card's glyphs inlined as raw SVG (`visualizer/Glyph.tsx`) instead of `lucide-react` imports | the panel is **one request** again instead of four; panel graph 63,108 → 62,461 / 63,778 → 63,171 |
| the diagram kept as its own on-demand chunk (a second `React.lazy` inside the deferred panel) | costs +104 / +107 B of initial payload and +641 / +639 B of panel bytes versus one chunk — kept, because the diagram must be fetched on demand and not with the shell |
| `<Controls>` and `<Background>` measured, **not** trimmed | 55 B and 7 B. They stay: the fit control is the phone recovery path (the graph is wider than a 286 px canvas at a readable zoom) and the dot grid is the app's |

## Measured after the change

| `www/dist` (gzip) | Node | Bun | budget |
| :--- | ---: | ---: | ---: |
| page's first-party JS before any interaction | 87,642 | 88,422 | 92,160 (3,738 B reserve) |
| the diagram's own chunk (`SchemaDiagram.*.js`) | 61,567 | 62,280 | 66,560 |
| the visualizer panel's graph (shell + diagram) | 62,461 | 63,171 | 66,560 |
| a visitor who walks the entire tour | 164,687 | 166,209 | 204,800 |
| the canvas's stylesheet (CSS, linked by the page) | 2,562 | 2,576 | not JS |

Reproduce with `bun scripts/measure-payload.ts` from `www/` after `bun run build:www`; the tests assert the same numbers out of process under both engines.

## Consequences

A visitor still sees the software's arrangement of the software's schema, drawn by the software's renderer, and the hero pays nothing for it. The arrangement is a build artifact, not a runtime computation, so dragging a card and pressing Reset returns it to `dagre`'s frozen position rather than re-laying it out — the only behaviour the application has that this panel does not, and invisible unless a visitor drags a card.

The panel's headroom is now **3,389 B under Bun** (66,560 − 63,171), which is enough for the amendment to be a ceiling rather than a formality but not enough to be careless: a new import that lands in the diagram's chunk has to displace something or become an asset. The page's own reserve is 3,738 B, of which 2,500 B is committed to the pinned timeline still landing on top of it.

Anyone who wants the arrangement computed in the browser has to accept a ~86 KB panel, which ADR 0004's fidelity rule would justify and the amended ceiling would not: that is now a decision for a maintainer, recorded here, not a number a change can drift past.
