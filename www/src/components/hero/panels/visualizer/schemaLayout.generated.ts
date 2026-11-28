/**
 * GENERATED FILE — do not edit. Run `bun run --filter gridline-www layout:schema`.
 *
 * The demo schema's diagram, laid out by `dagre` over `demoTables` at build
 * time: rankdir TB, nodesep 60, ranksep 100, margins
 * 40, normalised to the origin.
 *
 * The layout is precomputed because a panel budget of 60 KB gzip cannot hold
 * React Flow (~59.6 KB) and `dagre` (~26 KB) together, and the rendering is the
 * part that has to stay live — see docs/adr/0007-visualizer-panel-budget.md.
 * `layout.test.ts` recomputes this and fails on any disagreement, so the file
 * cannot drift from `demoData` unnoticed.
 */

export interface SchemaPlacement {
  /** The demo table this card draws. */
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const SCHEMA_LAYOUT: { placements: SchemaPlacement[]; width: number; height: number } = {
  placements: [
    { id: "users", x: 40, y: 316, width: 240, height: 204 },
    { id: "orders", x: 40, y: 40, width: 240, height: 176 },
    { id: "products", x: 340, y: 40, width: 240, height: 176 },
    { id: "categories", x: 340, y: 372, width: 240, height: 92 },
    { id: "audit_log", x: 640, y: 54, width: 240, height: 148 },
    { id: "order_summary", x: 940, y: 68, width: 240, height: 120 },
  ],
  width: 1180,
  height: 520,
};
