# 0007: The visualizer draws live, and its layout is computed at build time

**Status:** Accepted
**Date:** 2026-11-28

## Context

Two rules in the landing-page spec pull against each other. The schema visualizer must be drawn with the libraries the application uses — `@xyflow/react` with a `dagre` layout (ADR 0004: "the replica uses the same library over demo data") — and **any single lazily loaded panel must stay within 60 KB gzip**.

Measured on the built site, they cannot both hold with both libraries in the browser:

| Measured on `www/dist` (gzip) | Bytes |
| :--- | ---: |
| React Flow 12 (one pre-bundled entry point) | ≈ 59,600 |
| `dagre` 0.8.5 with `graphlib` and the `lodash` modules it needs | ≈ 26,300 |
| The panel's chunk with both | 85,943 |

React Flow alone consumes essentially the entire panel budget: with `dagre` swapped for a static grid the chunk still measured 59.6 KB, and nothing can be trimmed out of React Flow's single pre-bundled module (removing its `<Controls>` saves 39 B, its `<Background>` 7 B).

## Decision

Keep the rendering live and move the **layout** to build time.

- `@xyflow/react` is a runtime dependency. It draws the cards, the columns and their keys, the crow's-foot relationships, the panning, the zooming and the fit control — the parts a visitor actually sees change.
- `dagre` is a **devDependency**. `www/scripts/generate-schema-layout.ts` runs it over the same `demoTables` the tree and the grid read, with the application's own settings (rankdir `TB`, nodesep 60, ranksep 100, margins 40, from `desktop/src/components/db-viewer/SchemaVisualizerPage.tsx`), and writes the positions to `www/src/components/hero/panels/visualizer/schemaLayout.generated.ts`.
- It runs from `prebuild`, so `bun run build:www` always ships positions computed from the demo schema as it is at that moment, and it can be run alone with `bun run --filter gridline-www layout:schema`.
- The frozen layout cannot rot silently: `layout.test.ts` re-runs `dagre` and compares the output to the committed module, and `layout.ts` refuses at runtime — with the command to run — if the generated cards do not cover exactly the tables they are drawn with. `lazy-chunk.test.ts` fails if any `dagre` string reappears anywhere in `dist`.

Measured after the change, on `www/dist`: the panel's chunk is **61,331 B gzip of its 61,440 B budget**; the page's first-party JavaScript before any interaction is **91,444 B of 92,160 B**; a visitor who walks the entire tour stays at **152,775 B of the 204,800 B budget**.

## Consequences

A visitor still sees the software's arrangement of the software's schema, drawn by the software's renderer, and the hero pays nothing for it — but the arrangement is a build artifact, not a runtime computation, so dragging a card and pressing Reset returns it to `dagre`'s frozen position rather than re-laying it out. That is the only behaviour the application has that this panel does not, and it is invisible unless a visitor drags a card.

The panel budget now has **109 bytes of headroom**, which is recorded in the test rather than absorbed: the next import added to that chunk has to become a second lazily loaded chunk or a plain asset. A maintainer who wants the arrangement computed in the browser has to accept a ~86 KB panel, which ADR 0004's fidelity rule would justify but the spec's panel budget does not.
