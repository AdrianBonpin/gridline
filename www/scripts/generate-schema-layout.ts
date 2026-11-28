#!/usr/bin/env bun
/**
 * Compute the schema diagram's layout once, at build time, with `dagre`.
 *
 * The replica draws with the application's libraries (ADR 0004), but a panel
 * budget of 60 KB gzip cannot hold React Flow (~59.6 KB) and `dagre` (~26 KB)
 * together, so one of them has to leave the browser. It is `dagre`: React Flow
 * still draws the cards, the crow's feet, the panning and the zooming at
 * runtime, while the arrangement is computed here, over the same `demoTables`
 * the tree and the grid read, and committed as `schemaLayout.generated.ts`
 * (ADR 0007).
 *
 * Run it with `bun run --filter gridline-www layout:schema`. `prebuild` runs it
 * too, so `bun run build:www` always ships positions computed from the demo
 * schema as it is at that moment, and `www/src/components/hero/panels/
 * visualizer/layout.test.ts` re-runs this same computation and fails on any
 * disagreement with the committed file — so a `demoData` change that nobody
 * regenerated fails CI instead of shipping a diagram whose layout disagrees with
 * its tables.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dagre from "dagre";
import { demoTables, type DemoTable } from "../src/components/hero/demoData";
import {
  NODE_WIDTH,
  demoRelationships,
  nodeHeight,
} from "../src/components/hero/panels/visualizer/schema";
import type { SchemaPlacement } from "../src/components/hero/panels/visualizer/schemaLayout.generated";

/**
 * The application's own layout settings, mirrored from
 * `desktop/src/components/db-viewer/SchemaVisualizerPage.tsx`: top-to-bottom
 * ranks, the same node and rank separation, the same margins. Kept here rather
 * than in the runtime module because nothing in the browser needs them.
 */
export const DIAGRAM_LAYOUT = {
  rankdir: "TB",
  nodesep: 60,
  ranksep: 100,
  marginx: 40,
  marginy: 40,
} as const;

/** `dagre` returns floats; two decimals keep the committed file readable and stable. */
const round = (value: number) => Math.round(value * 100) / 100;

export interface ComputedLayout {
  placements: SchemaPlacement[];
  width: number;
  height: number;
}

/**
 * The demo schema's layout, as `dagre` computes it. Exported so the test can
 * compare the committed file against a fresh run instead of trusting it.
 */
export function computeDemoSchemaLayout(tables: readonly DemoTable[] = demoTables): ComputedLayout {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ ...DIAGRAM_LAYOUT });

  for (const table of tables) {
    graph.setNode(table.name, { width: NODE_WIDTH, height: nodeHeight(table.columns.length) });
  }

  for (const relationship of demoRelationships(tables)) {
    graph.setEdge(relationship.source, relationship.target, {});
  }

  dagre.layout(graph);

  const placed = tables.map((table) => {
    const height = nodeHeight(table.columns.length);
    const centre = graph.node(table.name) as { x: number; y: number } | undefined;
    if (!centre) {
      throw new Error(`dagre placed no node for the demo table "${table.name}"`);
    }
    return { id: table.name, x: centre.x - NODE_WIDTH / 2, y: centre.y - height / 2, width: NODE_WIDTH, height };
  });

  // Normalise to the origin: a card at a negative coordinate would look clipped
  // on a canvas that starts at (0, 0) even though nothing was cut off.
  const left = Math.min(0, ...placed.map((node) => node.x));
  const top = Math.min(0, ...placed.map((node) => node.y));
  const placements = placed.map((node) => ({ ...node, x: round(node.x - left), y: round(node.y - top) }));

  return {
    placements,
    width: round(Math.max(...placements.map((node) => node.x + node.width))),
    height: round(Math.max(...placements.map((node) => node.y + node.height))),
  };
}

/** The module's source, so the committed file and a fresh run can be compared. */
export function renderLayoutModule(layout: ComputedLayout = computeDemoSchemaLayout()): string {
  const body = layout.placements
    .map(
      (node) =>
        `    { id: ${JSON.stringify(node.id)}, x: ${node.x}, y: ${node.y}, width: ${node.width}, height: ${node.height} },`,
    )
    .join("\n");

  return `/**
 * GENERATED FILE — do not edit. Run \`bun run --filter gridline-www layout:schema\`.
 *
 * The demo schema's diagram, laid out by \`dagre\` over \`demoTables\` at build
 * time: rankdir ${DIAGRAM_LAYOUT.rankdir}, nodesep ${DIAGRAM_LAYOUT.nodesep}, ranksep ${DIAGRAM_LAYOUT.ranksep}, margins
 * ${DIAGRAM_LAYOUT.marginx}, normalised to the origin.
 *
 * The layout is precomputed because a panel budget of 60 KB gzip cannot hold
 * React Flow (~59.6 KB) and \`dagre\` (~26 KB) together, and the rendering is the
 * part that has to stay live — see docs/adr/0007-visualizer-panel-budget.md.
 * \`layout.test.ts\` recomputes this and fails on any disagreement, so the file
 * cannot drift from \`demoData\` unnoticed.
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
${body}
  ],
  width: ${layout.width},
  height: ${layout.height},
};
`;
}

const OUTPUT = fileURLToPath(
  new URL("../src/components/hero/panels/visualizer/schemaLayout.generated.ts", import.meta.url),
);

if (import.meta.main) {
  const layout = computeDemoSchemaLayout();
  writeFileSync(OUTPUT, renderLayoutModule(layout), "utf8");
  console.log(
    `schema layout: ${layout.placements.length} cards, ${layout.width}×${layout.height} → ${OUTPUT}`,
  );
}
