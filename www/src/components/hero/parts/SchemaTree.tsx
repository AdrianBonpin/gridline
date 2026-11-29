import { useState } from "react";
import { ChevronDown, ChevronRight, Eye, Key, Table2, Type } from "lucide-react";
import { abbreviateType, type DemoTable } from "../demoData";

/**
 * The schema tree, ported from `desktop/src/components/db-viewer/TableTree.tsx`.
 *
 * The app's tree row is `px-3 py-1` with a 5px chevron well, a 14px type icon,
 * the table name at `text-sm text-text` (turning accent on hover through the
 * group), and a view's type label in `text-[10px]` on the right. Expanded
 * columns hang at `pl-10 pr-3` with a 12px key icon — accent for a primary key,
 * amber for a foreign key, a plain type glyph otherwise — the column name, and
 * its abbreviated type.
 *
 * Three things are the replica's rather than the app's, and each is stated in
 * place below: the tree role (the app's tree is a list of divs, and the tour's
 * tests and keyboard path address it as a tree), the table toolbar that holds
 * the filter (the app puts it in `DbViewerToolbar`, which the Explorer panel
 * renders), and the loading state, which the app reads from its store.
 */

interface SchemaTreeProps {
  tables: DemoTable[];
  activeTable: string | null;
  /** The toolbar's filter text, so the control and the tree are one slice of state. */
  searchQuery: string;
  onOpenTable(table: string): void;
}

export default function SchemaTree({ tables, activeTable, searchQuery, onOpenTable }: SchemaTreeProps) {
  const [expanded, setExpanded] = useState<string[]>([]);

  const wanted = searchQuery.trim().toLowerCase();
  const shown = tables.filter((table) => !wanted || table.name.toLowerCase().includes(wanted));

  const toggle = (name: string) =>
    setExpanded((previous) =>
      previous.includes(name) ? previous.filter((entry) => entry !== name) : [...previous, name],
    );

  return (
    <div role="tree" aria-label="Demo schema tables">
      {shown.length === 0 && (
        <div className="px-3 py-2 text-sm text-text-muted">No tables</div>
      )}
      {shown.map((table) => {
        const open = expanded.includes(table.name);
        const Icon = table.table_type === "VIEW" ? Eye : Table2;
        const typeLabel = table.table_type === "VIEW" ? "View" : null;
        return (
          <div key={table.name}>
            <div
              role="treeitem"
              aria-label={table.name}
              aria-selected={activeTable === table.name}
              aria-expanded={open}
              tabIndex={0}
              onClick={() => onOpenTable(table.name)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpenTable(table.name);
                }
              }}
              className="group flex items-center gap-1 px-3 py-1 hover:bg-surface-raised cursor-pointer"
            >
              <button
                type="button"
                aria-label={`${open ? "Collapse" : "Expand"} ${table.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  toggle(table.name);
                }}
                className="w-5 h-5 flex items-center justify-center text-text-muted hover:text-text cursor-pointer"
              >
                {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
              <Icon size={14} className="text-text-muted" />
              <span
                className={`flex-1 text-left text-sm truncate group-hover:text-accent-muted ${
                  activeTable === table.name ? "text-accent-muted" : "text-text"
                }`}
              >
                {table.name}
              </span>
              {typeLabel && <span className="text-[10px] text-text-subtle shrink-0">{typeLabel}</span>}
            </div>
            {open && (
              <div className="pl-10 pr-3 py-1 space-y-1">
                {table.columns.map((column) => (
                  <div
                    key={column.name}
                    className="flex items-center gap-2 text-xs text-text-muted"
                    title={column.data_type}
                  >
                    {column.is_pk ? (
                      <Key size={12} className="text-accent shrink-0" />
                    ) : column.is_fk ? (
                      <Key size={12} className="text-amber-400 shrink-0" />
                    ) : (
                      <Type size={12} className="shrink-0" />
                    )}
                    <span className="truncate">{column.name}</span>
                    <span className="text-text-subtle truncate" title={column.data_type}>
                      {abbreviateType(column.data_type)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

