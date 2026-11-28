import type { DemoTable } from "../../demoData";

/**
 * The schema diagram's facts: what the demo schema's relationships are, how tall
 * a card is, what it costs to fit the graph on a canvas, and where the edges
 * attach.
 *
 * This module is deliberately dependency-free, and it is small: it ships inside
 * the panel's lazily loaded chunk, which has a 60 KB gzip budget of its own with
 * React Flow taking almost all of it. `dagre` does not run in the browser at all
 * — the cards' positions are computed at build time
 * (`scripts/generate-schema-layout.ts`, ADR 0007) — and `@xyflow/react` is
 * imported only by `SchemaDiagram.tsx`.
 *
 * The naming mirrors the application's own visualizer:
 * `desktop/src/components/db-viewer/SchemaVisualizerPage.tsx` and
 * `SchemaVisualizerNode.tsx` place cards with `dagre` (rankdir `TB`, the same
 * node/rank separation and margins), put a source handle on every FK column and
 * a target handle on every PK column, and draw each relationship as a
 * crow's-foot edge.
 */

/** The card width the application uses for a table. */
export const NODE_WIDTH = 240;
/** Card chrome: the header band and one row per column, as the app's node draws it. */
export const HEADER_HEIGHT = 32;
export const ROW_HEIGHT = 28;
/** The empty strip under the last column row, so the card does not end mid-row. */
export const CARD_FOOTER_PADDING = 4;

/**
 * How much of the canvas React Flow's `fitView` leaves empty around the graph.
 * Exported so the zoom arithmetic below and the canvas itself cannot disagree.
 */
export const FIT_VIEW_PADDING = 0.12;

/**
 * The canvas the diagram has on the narrowest layout the page serves: a phone
 * viewport (320px) inside the replica's window, minus its borders, the panel
 * header and the replica's rail. The demo schema's six-table graph cannot fit in
 * it at a legible size — see `MIN_READABLE_ZOOM`.
 */
export const NARROW_CANVAS = { width: 286, height: 300 } as const;

/**
 * The canvas a laptop gives the panel, where the whole graph is shown at once.
 * Not a measurement the code makes: the smallest canvas the panel is expected to
 * fit into, so "fitView shows everything" is a property with a number behind it
 * rather than a hope.
 */
export const LAPTOP_CANVAS = { width: 900, height: 420 } as const;

/**
 * The smallest zoom the canvas allows, and therefore the floor `fitView` may not
 * go below.
 *
 * The demo schema's graph is about 1180×520 at full size. Scaling that into a
 * phone's 286px canvas is a zoom of ~0.19, which draws 10px column labels two
 * pixels tall: the diagram would "fit" and be unreadable. So the canvas keeps a
 * readable scale at every width and pans where the graph does not fit — React
 * Flow's own panning, which is also how the application behaves in a small
 * window. Nothing is cut off; a visitor drags, or presses the fit control.
 */
export const MIN_READABLE_ZOOM = 0.45;

/** A FK column's source handle id, as the application names it. */
export const sourceHandleId = (column: string) => `fk-${column}`;
/** A PK column's target handle id, as the application names it. */
export const targetHandleId = (column: string) => `pk-${column}`;

export interface DiagramNode {
  id: string;
  table: DemoTable;
  /** Top-left corner, in diagram coordinates. Never negative. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DiagramEdge {
  id: string;
  /** The table that holds the foreign key. */
  source: string;
  /** The table the foreign key points at. */
  target: string;
  sourceHandle: string;
  targetHandle: string;
  /** The crow's-foot cardinality, as `1:N`: many rows point at one row. */
  cardinality: "1:N";
  /** The FK column and the referenced column, for the edge's accessible name. */
  sourceColumn: string;
  targetColumn: string;
}

export interface SchemaDiagram {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  /** The graph's extent, so the canvas can fit it and a test can measure it. */
  width: number;
  height: number;
}

/** A card's height for a table with this many columns, as the app measures it. */
export function nodeHeight(columnCount: number): number {
  return HEADER_HEIGHT + columnCount * ROW_HEIGHT + CARD_FOOTER_PADDING;
}

/**
 * The relationships the demo schema actually declares: every foreign key whose
 * referenced table is part of the same graph. Counted from the columns rather
 * than listed, so a table added to `demoData` appears in the diagram (and an FK
 * added there becomes an edge) with no change here.
 */
export function demoRelationships(tables: readonly DemoTable[]): DiagramEdge[] {
  const present = new Set(tables.map((table) => table.name));
  const edges: DiagramEdge[] = [];

  for (const table of tables) {
    for (const column of table.columns) {
      if (!column.fk_ref) continue;
      const [targetTable, targetColumn] = column.fk_ref;
      if (!present.has(targetTable)) continue;
      edges.push({
        id: `${table.name}.${column.name}->${targetTable}.${targetColumn}`,
        source: table.name,
        target: targetTable,
        sourceHandle: sourceHandleId(column.name),
        targetHandle: targetHandleId(targetColumn),
        cardinality: "1:N",
        sourceColumn: column.name,
        targetColumn,
      });
    }
  }

  return edges;
}

/**
 * The zoom that fits the whole diagram inside a canvas, in the same shape as
 * React Flow's `fitView` (which leaves `FIT_VIEW_PADDING` of the viewport empty
 * on each side).
 */
export function fitZoom(
  bounds: { width: number; height: number },
  canvas: { width: number; height: number },
  padding: number = FIT_VIEW_PADDING,
): number {
  const scale = Math.min(
    canvas.width / Math.max(bounds.width, 1),
    canvas.height / Math.max(bounds.height, 1),
  );
  return scale * (1 - padding * 2);
}

/**
 * The zoom the canvas actually draws at when it fits the graph into `canvas`:
 * React Flow's `fitView` raised to the readable floor, never below it.
 */
export function drawnZoom(
  bounds: { width: number; height: number },
  canvas: { width: number; height: number },
): number {
  return Math.max(MIN_READABLE_ZOOM, fitZoom(bounds, canvas));
}
