import "@xyflow/react/dist/style.css";
import { useCallback, useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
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

/**
 * The schema diagram, drawn by the libraries the application draws with.
 *
 * This module is the one the panel loads lazily — it is the only place
 * `@xyflow/react` is imported, so the hero never pays for it. It is reached from
 * `VisualizerPanel.tsx` through `React.lazy`, which means the chunk is fetched on
 * the panel's first render, not with the island.
 *
 * Fidelity is the point: React Flow renders the cards, the crow's-foot edge is
 * the app's own, and the `Background` dots and zoom `Controls` are the app's. The
 * cards stand where the app's layout library put them — `dagre`'s arrangement,
 * computed at build time from the same demo schema (see `layout.ts` and ADR
 * 0007), not hand-placed coordinates. The demo tables come from `demoData`, the
 * same module the tree and the grid read, so the tour cannot show two different
 * schemas.
 *
 * What it deliberately does not copy is the application's export menu, minimap
 * and schema/database pickers: this canvas is a fraction of the app's window,
 * and the demo has exactly one schema, so those controls would be decoration.
 */

const nodeTypes = { schemaCard: SchemaCardNode };
const edgeTypes = { crowsfoot: CrowsFootEdge };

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
      data: { startMarker: "many", endMarker: "one", origRight },
      label: edge.cardinality,
      style: { stroke: "var(--accent)", strokeWidth: 1.5 },
      labelStyle: { fill: "var(--text-muted)", fontSize: 9 },
      labelBgStyle: { fill: "var(--canvas)", fillOpacity: 0.9 },
      labelBgPadding: [3, 1],
      labelBgBorderRadius: 0,
      ariaLabel: `${edge.source}.${edge.sourceColumn} references ${edge.target}.${edge.targetColumn}`,
    } satisfies Edge;
  });
}

/**
 * The legend the application shows beside its diagram, restricted to what the
 * demo schema actually contains: every foreign key in it is many rows pointing at
 * one row, so a one-to-many key is the only cardinality drawn.
 */
const LEGEND = [{ cardinality: "1:N", label: "Many-to-one" }] as const;

const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

export default function SchemaDiagram() {
  const layout = useMemo(() => buildSchemaDiagram(demoTables), []);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<SchemaCardData>>(toNodes(layout.nodes));
  const [edges] = useState<Edge[]>(() => toEdges(layout.nodes, layout.edges));
  const [legendOpen, setLegendOpen] = useState(true);

  // The app's "Reset Layout": drop any card the visitor dragged and re-fit.
  const resetLayout = useCallback(() => {
    setNodes(toNodes(layout.nodes));
  }, [layout, setNodes]);

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-schema-diagram="gridline-demo-schema">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
        <span className="text-[10px] text-[var(--text-muted)]">
          public · {countLabel(demoTables.length, "table")},{" "}
          {countLabel(layout.edges.length, "relationship")}
        </span>

        <div className="flex items-center gap-3">
          {legendOpen && (
            <span className="flex items-center gap-1 text-[9px] text-[var(--text-subtle)]">
              <svg aria-hidden="true" width="22" height="8" viewBox="0 0 22 8">
                <line x1="1" y1="4" x2="15" y2="4" stroke="var(--accent)" strokeWidth={1.5} />
                <line x1="15" y1="1" x2="21" y2="4" stroke="var(--accent)" strokeWidth={1.5} strokeLinecap="round" />
                <line x1="15" y1="4" x2="21" y2="4" stroke="var(--accent)" strokeWidth={1.5} strokeLinecap="round" />
                <line x1="15" y1="7" x2="21" y2="4" stroke="var(--accent)" strokeWidth={1.5} strokeLinecap="round" />
                <line x1="1" y1="1" x2="1" y2="7" stroke="var(--accent)" strokeWidth={1.5} strokeLinecap="round" />
              </svg>
              {LEGEND[0].label}
            </span>
          )}
          <button
            type="button"
            aria-expanded={legendOpen}
            onClick={() => setLegendOpen((open) => !open)}
            className="rounded border border-[var(--border)] px-2 py-0.5 text-[9px] text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            {legendOpen ? "Hide legend" : "Show legend"}
          </button>
        </div>
      </div>

      <div className="relative min-h-56 w-full flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: FIT_VIEW_PADDING, minZoom: MIN_READABLE_ZOOM }}
          minZoom={MIN_READABLE_ZOOM}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
          aria-label={`Schema diagram: ${layout.nodes.length} tables and ${layout.edges.length} relationships`}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} color="var(--border)" />
          <Controls
            showInteractive={false}
            position="bottom-left"
            className="[&_button]:rounded-none [&_button]:border-[var(--border)] [&_button]:bg-[var(--surface)] [&_button]:text-[var(--text-muted)] [&_button]:shadow-none"
          />
        </ReactFlow>

        <button
          type="button"
          onClick={resetLayout}
          className="absolute top-2 right-2 z-10 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          Reset layout
        </button>
      </div>
    </div>
  );
}
