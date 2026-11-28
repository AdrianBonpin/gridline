import { memo, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { ArrowRight, ChevronDown, ChevronUp, Eye, Key, Table2 } from "lucide-react";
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
 * This mirrors `desktop/src/components/db-viewer/SchemaVisualizerNode.tsx`: a
 * header with the table's icon and name, one row per column carrying a primary
 * key glyph or a foreign key arrow and the column's type, a source handle on
 * every FK column and a target handle on every PK column (which is what makes
 * the relationship land on the column that owns it), and a control that collapses
 * the card to its key columns. The collapse control is the app's own, so the
 * card that says "column membership" can also narrow itself.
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
      className="rounded-md border border-[var(--border)] bg-[var(--surface)] font-mono text-[10px]"
      style={{
        width: "100%",
        height: HEADER_HEIGHT + visibleColumns.length * ROW_HEIGHT + collapsedNote + CARD_FOOTER_PADDING,
      }}
    >
      <div
        className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-raised)] px-2"
        style={{ height: HEADER_HEIGHT }}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {isView ? (
            <Eye aria-hidden="true" size={11} className="shrink-0 text-[var(--text-muted)]" />
          ) : (
            <Table2 aria-hidden="true" size={11} className="shrink-0 text-[var(--text-muted)]" />
          )}
          <span className="truncate font-semibold text-[var(--text)]">{table.name}</span>
        </span>
        <button
          type="button"
          aria-label={collapsed ? `Expand ${table.name} columns` : `Collapse ${table.name} columns`}
          onClick={(event) => {
            event.stopPropagation();
            setCollapsed((current) => !current);
          }}
          className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--canvas)] hover:text-[var(--text)]"
        >
          {collapsed ? (
            <ChevronDown aria-hidden="true" size={11} />
          ) : (
            <ChevronUp aria-hidden="true" size={11} />
          )}
        </button>
      </div>

      {visibleColumns.map((column) => (
        <div
          key={column.name}
          className="relative flex items-center justify-between border-b border-[var(--border)] px-2 last:border-b-0"
          style={{ height: ROW_HEIGHT }}
        >
          <span className="flex min-w-0 items-center gap-1">
            {column.is_pk ? (
              <Key aria-hidden="true" size={9} className="shrink-0 text-[var(--accent)]" />
            ) : column.is_fk ? (
              <ArrowRight aria-hidden="true" size={9} className="shrink-0 text-[var(--accent)]" />
            ) : (
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full border border-[var(--border)]" />
            )}
            <span className="truncate text-[var(--text)]">{column.name}</span>
          </span>
          <span className="ml-2 shrink-0 text-[9px] text-[var(--text-subtle)]">
            {abbreviateType(column.data_type)}
          </span>

          {column.is_fk && (
            <Handle
              type="source"
              position={Position.Right}
              id={sourceHandleId(column.name)}
              style={{ top: "50%", right: -5 }}
              className="h-2 w-2 rounded-full border-2 border-[var(--canvas)] bg-[var(--accent)]"
            />
          )}
          {column.is_pk && (
            <Handle
              type="target"
              position={Position.Left}
              id={targetHandleId(column.name)}
              style={{ top: "50%", left: -5 }}
              className="h-2 w-2 rounded-full border-2 border-[var(--canvas)] bg-[var(--accent)]"
            />
          )}
        </div>
      ))}

      {collapsedNote > 0 && (
        <div
          className="flex items-center px-2 text-[9px] text-[var(--text-subtle)]"
          style={{ height: ROW_HEIGHT }}
        >
          +{hidden} more columns
        </div>
      )}
    </div>
  );
});
