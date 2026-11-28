import { useState } from "react";
import { ChevronDown, ChevronRight, Eye, Key, Search, Table2 } from "lucide-react";
import { abbreviateType, type DemoTable } from "../demoData";

/**
 * The schema tree: tables and views, each expandable to its columns, and a
 * filter over table names.
 *
 * The search control is a toggle rather than an always-open field because that
 * is what the application does; the field it opens is a real filter, and it
 * clears when it is closed so a hidden filter can never be silently active.
 */

interface SchemaTreeProps {
  tables: DemoTable[];
  activeTable: string | null;
  onOpenTable(table: string): void;
}

export default function SchemaTree({ tables, activeTable, onOpenTable }: SchemaTreeProps) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState("");

  const wanted = filter.trim().toLowerCase();
  const shown = tables.filter((table) => !wanted || table.name.toLowerCase().includes(wanted));

  const toggle = (name: string) =>
    setExpanded((previous) =>
      previous.includes(name) ? previous.filter((entry) => entry !== name) : [...previous, name],
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
        <span className="text-[11px] font-medium text-[var(--text-muted)]">Tables</span>
        <button
          type="button"
          aria-label={searching ? "Close table search" : "Search tables"}
          aria-pressed={searching}
          onClick={() => {
            setSearching((previous) => !previous);
            setFilter("");
          }}
          className={`flex h-5 w-5 items-center justify-center rounded ${
            searching ? "text-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"
          }`}
        >
          <Search size={11} />
        </button>
      </div>

      {searching && (
        <div className="shrink-0 border-b border-[var(--border)] px-3 py-1">
          <input
            autoFocus
            aria-label="Filter tables"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter tables…"
            className="w-full bg-transparent text-[11px] text-[var(--text)] outline-none placeholder:text-[var(--text-subtle)]"
          />
        </div>
      )}

      <div className="shrink-0 px-3 py-1 text-[9px] text-[var(--text-subtle)]">
        public · {tables.length} tables
      </div>

      <div
        role="tree"
        aria-label="Demo schema tables"
        className="min-h-0 flex-1 overflow-y-auto pb-2"
      >
        {shown.length === 0 && (
          <p className="px-3 py-2 text-[11px] text-[var(--text-muted)]">No tables match.</p>
        )}
        {shown.map((table) => {
          const open = expanded.includes(table.name);
          const Icon = table.table_type === "VIEW" ? Eye : Table2;
          return (
            <div
              key={table.name}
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
              className={`cursor-pointer ${
                activeTable === table.name ? "bg-[var(--surface-raised)]" : ""
              }`}
            >
              <div className="flex items-center gap-1 px-2 py-1 hover:bg-[var(--surface-raised)]">
                <button
                  type="button"
                  aria-label={`${open ? "Collapse" : "Expand"} ${table.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggle(table.name);
                  }}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                </button>
                <Icon size={11} className="shrink-0 text-[var(--text-muted)]" />
                <span className="flex-1 truncate text-[11px] text-[var(--text)]">{table.name}</span>
                {table.table_type === "VIEW" && (
                  <span className="shrink-0 text-[9px] text-[var(--text-subtle)]">View</span>
                )}
              </div>
              {open && (
                <div className="space-y-0.5 pb-1 pl-9 pr-2">
                  {table.columns.map((column) => (
                    <div
                      key={column.name}
                      className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]"
                    >
                      {column.is_pk || column.is_fk ? (
                        <Key
                          size={9}
                          className={`shrink-0 ${
                            column.is_pk ? "text-[var(--accent)]" : "text-[var(--text-subtle)]"
                          }`}
                        />
                      ) : (
                        <span className="w-2 shrink-0" />
                      )}
                      <span className="truncate">{column.name}</span>
                      <span className="truncate text-[var(--text-subtle)]">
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
    </div>
  );
}
