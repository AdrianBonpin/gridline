import "@xyflow/react/dist/style.css";
import { useCallback, useMemo, useState, type MouseEvent } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useNodesState,
  type Edge,
  type Node,
} from "@xyflow/react";
import { demoTables } from "../../demoData";
import { CrowsFootEdge } from "./CrowsFootEdge";
import { SchemaCardNode, type SchemaCardData } from "./SchemaCardNode";
import { buildSchemaDiagram } from "./layout";
import { FIT_VIEW_PADDING, MIN_READABLE_ZOOM } from "./schema";
import { Glyph } from "./Glyph";

/**
 * The schema diagram, drawn by the libraries the application draws with.
 *
 * This module is the one the panel loads lazily — it is the only place
 * `@xyflow/react` is imported, so the hero never pays for it. It is reached from
 * `VisualizerPanel.tsx` through `React.lazy`, which means the chunk is fetched on
 * the panel's first render, not with the island.
 *
 * **The chrome is a port of `desktop/src/components/db-viewer/SchemaVisualizerPage.tsx`**:
 * the toolbar band (`px-3 py-2 border-b border-border`), the table count in
 * `text-xs text-text-muted`, the app's `Reset Layout` button, the dotted
 * `Background` on the canvas, the same `MiniMap` and `Controls` with their class
 * overrides, the absolutely positioned `Relationships` legend with its three
 * cardinality rows and its 36×12 crow's-foot swatches, and the app's
 * "Powered by React Flow" badge. Clicking an edge highlights it — the app's
 * `onEdgeClick` — dimming every other relationship and lighting that
 * cardinality's legend row.
 *
 * What the app's toolbar has and this one does not, with the reason written down:
 *
 * - **The database and schema pickers.** The demo has one database and one schema,
 *   so a picker would offer a single option that changes nothing; the schema is
 *   named in the count instead (`public · 6 tables, 2 relationships`).
 * - **Agreement/loading/error overlays.** Nothing is fetched: the cards' positions
 *   are computed at build time (ADR 0007) and the schema is the demo's own data.
 * - **The export menu.** It renders through `html-to-image`, a dependency this page
 *   does not have and may not add, and its destination is a file the page cannot
 *   write. `Reset Layout` is the toolbar's remaining action.
 *
 * Fidelity where it matters is unchanged: React Flow renders the cards, the
 * crow's-foot edge is the app's own component, and the cards stand where the app's
 * layout library put them (`visualizer/layout.ts`, computed at build time).
 */

const nodeTypes = { schemaCard: SchemaCardNode };
const edgeTypes = { crowsfoot: CrowsFootEdge };

/** The app's cardinality set, its colours and its marker shapes (`legendHelpers.ts`). */
const LEGEND_ITEMS = [
  { cardinality: "1:1", color: "#22c55e", label: "One-to-One", markerStart: "one", markerEnd: "one" },
  { cardinality: "1:N", color: "#3b82f6", label: "One-to-Many", markerStart: "many", markerEnd: "one" },
  { cardinality: "N:M", color: "#f59e0b", label: "Many-to-Many", markerStart: "many", markerEnd: "many" },
] as const;

/** The highlight the app paints on a clicked relationship. */
const HIGHLIGHT = "#f59e0b";

/**
 * The MiniMap's mask, derived from the replica's own theme token rather than
 * hard-coded.
 *
 * The app hard-codes `rgba(18, 18, 24, 0.85)` in
 * `desktop/src/components/db-viewer/SchemaVisualizerPage.tsx`, and the replica
 * inherited it verbatim — which is why the light theme drew a dark navy veil over
 * a white minimap panel, i.e. a black block in the middle of the hero. The mask
 * is the app's *canvas* colour at the alpha the mask has always used, so it
 * follows the theme instead of the palette: `#0A0A0B` on the dark canvas (the
 * hard-coded navy was `#121218` — six levels, under an 85% veil, so the dark
 * theme keeps the appearance the app has) and `#FAFAFA` on the light one. It adds
 * no token the application does not declare.
 */
const MINIMAP_MASK = "color-mix(in srgb, var(--color-canvas) 85%, transparent)";

/** A React Flow node for one table, placed by the layout. */
function toNodes(layoutNodes: ReturnType<typeof buildSchemaDiagram>["nodes"]): Node<SchemaCardData>[] {
  return layoutNodes.map((node) => ({
    id: node.id,
    type: "schemaCard",
    position: { x: node.x, y: node.y },
    data: { table: node.table },
    width: node.width,
    height: node.height,
    style: { width: node.width, height: node.height },
  }));
}

/** A React Flow edge for one relationship, drawn as a crow's foot. */
function toEdges(
  layoutNodes: ReturnType<typeof buildSchemaDiagram>["nodes"],
  edges: ReturnType<typeof buildSchemaDiagram>["edges"],
): Edge[] {
  const positions = new Map(layoutNodes.map((node) => [node.id, node]));
  return edges.map((edge) => {
    const source = positions.get(edge.source);
    const target = positions.get(edge.target);
    const origRight = (source?.x ?? 0) <= (target?.x ?? 0);
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
      type: "crowsfoot",
      // A foreign key is many rows pointing at one row: the foot goes on the
      // referencing column and the bar on the referenced one.
      data: { startMarker: "many", endMarker: "one", origRight, cardinality: edge.cardinality },
      label: edge.cardinality,
      // The app's edge styling, verbatim: a hard-coded #3b82f6 stroke, a 9px
      // label in #9ca3af on a #1f2937 plate.
      style: { stroke: "#3b82f6", strokeWidth: 1.5 },
      labelStyle: { fill: "#9ca3af", fontSize: 9 },
      labelBgStyle: { fill: "#1f2937", fillOpacity: 0.85 },
      labelBgPadding: [3, 1],
      labelBgBorderRadius: 0,
      ariaLabel: `${edge.source}.${edge.sourceColumn} references ${edge.target}.${edge.targetColumn}`,
    } satisfies Edge;
  });
}

const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

export default function SchemaDiagram() {
  const layout = useMemo(() => buildSchemaDiagram(demoTables), []);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<SchemaCardData>>(toNodes(layout.nodes));
  const [edges] = useState<Edge[]>(() => toEdges(layout.nodes, layout.edges));
  const [legendOpen, setLegendOpen] = useState(true);
  /** The relationship the visitor clicked, as the app tracks it. */
  const [highlightedEdge, setHighlightedEdge] = useState<string | null>(null);

  const handleEdgeClick = useCallback(
    (_event: MouseEvent, edge: Edge) => {
      setHighlightedEdge((current) => (edge.id === current ? null : edge.id));
    },
    [],
  );

  const handlePaneClick = useCallback(() => setHighlightedEdge(null), []);

  // The app's own highlighting rule: the clicked relationship is lifted and
  // repainted, every other one is dimmed to 15%.
  const displayEdges = useMemo(() => {
    if (!highlightedEdge) return edges;
    return edges.map((edge) => {
      if (edge.id === highlightedEdge) {
        return {
          ...edge,
          zIndex: 1000,
          style: { ...edge.style, stroke: HIGHLIGHT, strokeWidth: 2.5, opacity: 1 },
          labelStyle: { ...edge.labelStyle, fill: HIGHLIGHT },
          labelBgStyle: { ...edge.labelBgStyle, fill: "#1f2937", fillOpacity: 0.95 },
        };
      }
      return { ...edge, style: { ...edge.style, opacity: 0.15 } };
    });
  }, [edges, highlightedEdge]);

  const highlightedCardinality = useMemo(() => {
    if (!highlightedEdge) return null;
    return edges.find((edge) => edge.id === highlightedEdge)?.data?.cardinality as string | null;
  }, [edges, highlightedEdge]);

  // The app's "Reset Layout": drop any card the visitor dragged and re-fit.
  const resetLayout = useCallback(() => {
    setNodes(toNodes(layout.nodes));
    setHighlightedEdge(null);
  }, [layout, setNodes]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas" data-schema-diagram="gridline-demo-schema">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-3 py-2 border-b border-border shrink-0 relative z-20">
        <div className="flex items-center gap-2" />
        <div className="flex-1" />
        <span className="text-xs text-text-muted">
          {"public · "}
          {countLabel(demoTables.length, "table")}
          {", "}
          {countLabel(layout.edges.length, "relationship")}
        </span>
        <button
          type="button"
          onClick={resetLayout}
          aria-label="Reset layout"
          className="flex items-center gap-1 px-2 py-1 text-xs rounded-md bg-surface border border-border text-text-muted hover:text-text hover:bg-surface-raised"
        >
          <Glyph name="rotate-ccw" size={12} />
          Reset Layout
        </button>
      </div>

      {/* Canvas */}
      <div className="relative min-h-56 w-full flex-1">
        <ReactFlow
          nodes={nodes}
          edges={displayEdges}
          onNodesChange={onNodesChange}
          onEdgeClick={handleEdgeClick}
          onPaneClick={handlePaneClick}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: FIT_VIEW_PADDING, minZoom: MIN_READABLE_ZOOM }}
          minZoom={MIN_READABLE_ZOOM}
          maxZoom={2}
          className="bg-canvas"
          proOptions={{ hideAttribution: true }}
          aria-label={`Schema diagram: ${layout.nodes.length} tables and ${layout.edges.length} relationships`}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} color="var(--color-border)" />
          {/* The app's MiniMap. Below `md` it is hidden: a canvas narrower than
              any window the app runs in has no room for an overview next to the
              graph, and panning (`fitView` + the Controls) still works. */}
          <MiniMap
            position="bottom-right"
            nodeStrokeWidth={2}
            nodeClassName="!fill-accent/20 !stroke-accent"
            maskColor={MINIMAP_MASK}
            maskStrokeColor="var(--color-border)"
            maskStrokeWidth={1}
            className="hidden md:block !bg-surface !border !border-border !rounded-none !shadow-lg"
          />
          <Controls
            showInteractive={false}
            position="bottom-left"
            className="!rounded-none !shadow-lg [&_button]:!bg-surface [&_button]:!text-text-muted [&_button]:!border-border [&_button]:hover:!bg-surface-raised [&_button]:hover:!text-text [&_button]:!shadow-none"
          />
        </ReactFlow>

        {/* Legend */}
        <div className="absolute top-3 right-3 z-10 bg-surface border border-border rounded-none px-3 py-2 text-xs shadow-lg">
          <button
            type="button"
            onClick={() => setLegendOpen((open) => !open)}
            aria-expanded={legendOpen}
            aria-label={legendOpen ? "Hide legend" : "Show legend"}
            className="flex items-center gap-1 font-semibold text-text w-full"
          >
            <Glyph name={legendOpen ? "chevron-up" : "chevron-down"} size={10} />
            Relationships
          </button>
          {/* The app's stacked rows. Below `md` they wrap into a compact strip
              instead of stacking three deep: at a phone width the stacked card is
              taller than the canvas it sits on. The strip is still an overlay and
              does cover part of the diagram there, so the header toggle stays the
              way to get it out of the way — the same control the app offers. */}
          {legendOpen && (
            <div className="mt-2 space-y-1.5 max-md:mt-1 max-md:flex max-md:flex-wrap max-md:gap-x-3 max-md:gap-y-1 max-md:space-y-0">
              {LEGEND_ITEMS.map((item) => {
                const isActive = highlightedCardinality === item.cardinality;
                return (
                  <div
                    key={item.cardinality}
                    className={`flex items-center gap-2.5 transition-opacity ${
                      highlightedCardinality && !isActive ? "opacity-20" : ""
                    }`}
                  >
                    <svg width="36" height="12" className="shrink-0">
                      <line
                        x1={6}
                        y1={6}
                        x2={30}
                        y2={6}
                        stroke={isActive ? HIGHLIGHT : item.color}
                        strokeWidth={isActive ? 2 : 1.5}
                      />
                      {item.markerStart === "one" ? (
                        <line
                          x1={6}
                          y1={2}
                          x2={6}
                          y2={10}
                          stroke={isActive ? HIGHLIGHT : item.color}
                          strokeWidth={isActive ? 2 : 1.5}
                          strokeLinecap="round"
                        />
                      ) : (
                        <>
                          <line x1={6} y1={3} x2={12} y2={6} stroke={isActive ? HIGHLIGHT : item.color} strokeWidth={isActive ? 2 : 1.5} strokeLinecap="round" />
                          <line x1={6} y1={6} x2={12} y2={6} stroke={isActive ? HIGHLIGHT : item.color} strokeWidth={isActive ? 2 : 1.5} strokeLinecap="round" />
                          <line x1={6} y1={9} x2={12} y2={6} stroke={isActive ? HIGHLIGHT : item.color} strokeWidth={isActive ? 2 : 1.5} strokeLinecap="round" />
                        </>
                      )}
                      {item.markerEnd === "one" ? (
                        <line
                          x1={30}
                          y1={2}
                          x2={30}
                          y2={10}
                          stroke={isActive ? HIGHLIGHT : item.color}
                          strokeWidth={isActive ? 2 : 1.5}
                          strokeLinecap="round"
                        />
                      ) : (
                        <>
                          <line x1={30} y1={3} x2={24} y2={6} stroke={isActive ? HIGHLIGHT : item.color} strokeWidth={isActive ? 2 : 1.5} strokeLinecap="round" />
                          <line x1={30} y1={6} x2={24} y2={6} stroke={isActive ? HIGHLIGHT : item.color} strokeWidth={isActive ? 2 : 1.5} strokeLinecap="round" />
                          <line x1={30} y1={9} x2={24} y2={6} stroke={isActive ? HIGHLIGHT : item.color} strokeWidth={isActive ? 2 : 1.5} strokeLinecap="round" />
                        </>
                      )}
                    </svg>
                    <span
                      className={`text-[11px] ${isActive ? "text-amber-400 font-medium" : "text-text-muted"}`}
                    >
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Powered by React Flow */}
        <div className="absolute top-0 left-0 z-0 text-[10px] text-text-muted/50 bg-surface/80 px-2 py-0.5 rounded-none pointer-events-none">
          Powered by React Flow
        </div>
      </div>
    </div>
  );
}
