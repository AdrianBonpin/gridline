import { memo, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Glyph } from "./Glyph";
import { abbreviateType, type DemoTable } from "../../demoData";
import {
  CARD_FOOTER_PADDING,
  HEADER_HEIGHT,
  ROW_HEIGHT,
  sourceHandleId,
  targetHandleId,
} from "./schema";

/**
 * One table, drawn the way the application draws it.
 *
 * **A port of `desktop/src/components/db-viewer/SchemaVisualizerNode.tsx`**, with
 * its class strings kept: a square-cornered card (`rounded-none border bg-surface
 * text-xs font-mono`) whose header band is `bg-surface-raised` with a 12px table
 * (or eye) glyph, the schema-qualified table name in `font-semibold text-text`,
 * a chevron collapse control, one `px-2 py-1` row per column with the primary key
 * in `text-amber-400` and a foreign key arrow in `text-accent`, the type in
 * `text-text-muted text-[10px]`, a source handle on every FK column
 * (`!bg-accent`) and a target handle on every PK column (`!bg-amber-400`), and the
 * app's `+N more columns` strip when the card is collapsed.
 *
 * Two replica-specific differences, both forced by the frozen layout:
 *
 * 1. **The card and its rows carry explicit heights.** `dagre` computed the
 *    positions at build time from `HEADER_HEIGHT + columns × ROW_HEIGHT +
 *    CARD_FOOTER_PADDING` (ADR 0007), so React Flow routes the edges against that
 *    box; a content-sized card would drift from the numbers the edges were routed
 *    with. The app measures the same numbers before laying out, so the box is the
 *    app's — only the fact that it is frozen differs.
 * 2. **The collapse control names its table** (`Collapse users columns`). The app
 *    writes `Collapse columns` on every card, which a screen reader announces
 *    identically for six cards; the per-table name is the one deviation, and it is
 *    pinned by `SchemaDiagram.test.tsx`.
 *
 * The card is memoised for the same reason the app's is: dragging or zooming the
 * canvas re-renders the flow far more often than the cards change.
 */

export interface SchemaCardData {
  table: DemoTable;
  [key: string]: unknown;
}

/** The React Flow node this card renders, so the id and the data are typed. */
export type SchemaCardFlowNode = Node<SchemaCardData, "schemaCard">;

export const SchemaCardNode = memo(function SchemaCardNode({ data }: NodeProps<SchemaCardFlowNode>) {
  const { table } = data;
  const [collapsed, setCollapsed] = useState(false);
  const isView = table.table_type === "VIEW";

  const visibleColumns = collapsed
    ? table.columns.filter((column) => column.is_pk || column.is_fk)
    : table.columns;
  const hidden = table.columns.length - visibleColumns.length;
  /** The rows on screen, plus the card's foot and any "more columns" line. */
  const collapsedNote = collapsed && hidden > 0 ? ROW_HEIGHT : 0;

  return (
    <div
      className="rounded-none border border-border bg-surface min-w-[220px] text-xs font-mono"
      style={{
        width: "100%",
        height: HEADER_HEIGHT + visibleColumns.length * ROW_HEIGHT + collapsedNote + CARD_FOOTER_PADDING,
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-2 py-1.5 border-b border-border bg-surface-raised"
        style={{ height: HEADER_HEIGHT }}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-text-muted">
            <Glyph name={isView ? "view" : "table"} size={12} />
          </span>
          <span className="font-semibold text-text truncate max-w-[160px]">
            <span>public.</span>
            <span>{table.name}</span>
          </span>
        </div>
        <button
          type="button"
          aria-label={collapsed ? `Expand ${table.name} columns` : `Collapse ${table.name} columns`}
          className="p-0.5 rounded hover:bg-surface-hover text-text-muted"
          onClick={(event) => {
            event.stopPropagation();
            setCollapsed((current) => !current);
          }}
        >
          <Glyph name={collapsed ? "chevron-down" : "chevron-up"} size={12} />
        </button>
      </div>

      {/* Column rows */}
      <div>
        {visibleColumns.map((column) => (
          <div
            key={column.name}
            className="flex items-center justify-between px-2 py-1 border-b border-border last:border-b-0 hover:bg-surface-hover relative"
            style={{ height: ROW_HEIGHT }}
          >
            {/* Left side: badges + name. The app shows a glyph only for a key column. */}
            <div className="flex items-center gap-1">
              {column.is_pk && (
                <span className="text-amber-400 shrink-0">
                  <Glyph name="key" size={10} />
                </span>
              )}
              {column.is_fk && !column.is_pk && (
                <span className="text-accent shrink-0">
                  <Glyph name="reference" size={10} />
                </span>
              )}
              <span className="text-text truncate max-w-[120px]">{column.name}</span>
            </div>
            {/* Right side: type */}
            <span className="text-text-muted text-[10px] shrink-0 ml-2 max-w-[60px] truncate inline-block align-middle">
              {abbreviateType(column.data_type)}
            </span>

            {/* FK source handle */}
            {column.is_fk && (
              <Handle
                type="source"
                position={Position.Right}
                id={sourceHandleId(column.name)}
                className="!w-2 !h-2 !bg-accent !border-2 !border-canvas"
                style={{ top: "50%", right: -5 }}
              />
            )}
            {/* PK target handle */}
            {column.is_pk && (
              <Handle
                type="target"
                position={Position.Left}
                id={targetHandleId(column.name)}
                className="!w-2 !h-2 !bg-amber-400 !border-2 !border-canvas"
                style={{ top: "50%", left: -5 }}
              />
            )}
          </div>
        ))}
      </div>

      {/* Show collapsed count */}
      {collapsedNote > 0 && (
        <div
          className="px-2 py-1 text-[10px] text-text-muted border-t border-border"
          style={{ height: ROW_HEIGHT }}
        >
          +{hidden} more columns
        </div>
      )}
    </div>
  );
});
