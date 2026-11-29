import { useState } from "react";
import { ArrowUpRight, Braces, Key } from "lucide-react";
import { abbreviateType, columnReadOnlyReason, type DemoColumn } from "../demoData";

/**
 * The replica's data grid, ported from `desktop/src/components/grid/VirtualDataGrid.tsx`.
 *
 * What makes it look like the app rather than like a table on a website:
 *
 * - **Every cell is monospaced** (`font-heading`, `text-xs`) — the app renders
 *   data in Space Mono, values and headers alike;
 * - fixed 200px columns (`DEFAULT_COL_WIDTH`) with a horizontal scroll, not
 *   equal-width flex columns: the app builds its header and body rows to one
 *   explicit `totalWidth`, so the columns line up because they are positioned,
 *   not because they share the space;
 * - a 40px checkbox gutter, a sticky header on `bg-canvas`, `hover:bg-surface/50`
 *   rows, `bg-accent/5` for a selected row, `bg-accent/10` + inset accent ring on
 *   the active cell, an amber 2px outline while editing, and the app's own
 *   `animate-pending-ring` pulse on a cell waiting in the changes queue;
 * - a JSON cell is accent-tinted with a brace glyph, a foreign key cell carries
 *   the app's ↗ affordance, and NULL is italic `text-text-muted`. The tint is
 *   `text-accent-muted` — the accent **as text**, the token the app uses for
 *   accent-coloured words — and it is one value rather than the app's accent at
 *   80% with a hover to the fill colour: that tint measures 2.81:1 on the app's
 *   canvas and 3.52:1 in its light theme, and the fill it hovered to is 3.83:1, so
 *   the row's own hover wash is the affordance left. The accent **fill**
 *   (`bg-accent`, `ring-accent`, the key glyphs) is untouched.
 *
 * Everything the replica *does* is unchanged: a row is addressed by its primary
 * key, sorting is a real sort of the demo rows, a cell opens an editor that
 * hands its value to the changes queue, and a cell the app would refuse (a
 * primary key, a view, a result set) refuses the edit and prints the reason.
 *
 * **The columns are classes, not inline widths, because a phone needs a different
 * step.** Above `md` the step is the app's 200px; below it, 8rem, because at 342px
 * two whole columns and a fading third (`global.css`) is a table a reader can read
 * while one and a half 200px columns is not. The row is `min-w-max` — as wide as
 * its columns — so the scroller's extent follows from them at either step. The
 * **served** copies then change the rule again: they are `inert`, and an inert
 * subtree takes no pointer input, so a horizontal scroller there would hold
 * columns nobody could reach. The grid box therefore carries the `replica-scroller`
 * marker, and a copy lays the row out to fit instead: two whole columns, a third
 * once the grid itself is 28rem wide, the rest dropped whole rather than sliced
 * (`global.css` → "the grid in a copy"). That rule is not in a media query, because
 * a copy is as wide as its card and not as wide as the window.
 *
 * Three departures, stated:
 *
 * 1. **The grid is a real ARIA grid.** The app's grid is a div with
 *    `role="grid"` and no row/cell roles; the replica's rows and cells carry
 *    theirs because the tour's keyboard path and its tests address them, and
 *    because a grid a reader cannot navigate is not a grid.
 * 2. **The header sorts.** The app sorts server-side from the table toolbar's
 *    Sort menu; the replica has no server, so the header cell is the sort
 *    control — the reason the tour can show a real descending sort.
 * 3. **No row virtualizer.** The demo holds 8 rows, so `@tanstack/react-virtual`
 *    would be payload for nothing; the marking is the app's.
 */

export interface GridCellRef {
  rowKey: string;
  col: number;
}

interface DataGridProps {
  /** The grid's accessible name, e.g. "users data" or "Query result". */
  label: string;
  columns: DemoColumn[];
  rows: unknown[][];
  selectedRows: string[];
  activeCell: GridCellRef | null;
  sort: { col: number; dir: "asc" | "desc" } | null;
  /** A staged value for this cell, if one is waiting in the changes queue. */
  staged: (rowKey: string, col: number) => string | undefined;
  editable: boolean;
  /** Why the whole grid is read-only (a view, or a query result), when it is. */
  readOnlyNote?: string;
  onSelectCell(cell: GridCellRef): void;
  onToggleRow(rowKey: string): void;
  onSelectAll(rowKeys: string[]): void;
  onSort(col: number): void;
  onCommitEdit(cell: GridCellRef, value: string): void;
}

/**
 * `desktop/src/components/grid/VirtualDataGrid.tsx` → DEFAULT_COL_WIDTH, as the
 * classes that draw it: 12.5rem is the app's 200px column, `w-10` its 40px
 * row-select gutter.
 */
const COLUMN = "max-md:w-32 md:w-[12.5rem] shrink-0";
const GUTTER = "w-10 shrink-0";

const rowKeyOf = (row: unknown[]) => String(row[0]);

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (Array.isArray(value)) return `[ ${value.length} items ]`;
  if (typeof value === "object") return `{ ${Object.keys(value).length} keys }`;
  return String(value);
}

const isJsonType = (type: string) => type === "json" || type === "jsonb";

export default function DataGrid({
  label,
  columns,
  rows,
  selectedRows,
  activeCell,
  sort,
  staged,
  editable,
  readOnlyNote,
  onSelectCell,
  onToggleRow,
  onSelectAll,
  onSort,
  onCommitEdit,
}: DataGridProps) {
  const [editing, setEditing] = useState<GridCellRef | null>(null);
  const [draft, setDraft] = useState("");
  /** Why the last edit attempt was refused, shown until the next one. */
  const [refusal, setRefusal] = useState<string | null>(null);

  const rowKeys = rows.map(rowKeyOf);
  const allSelected = rowKeys.length > 0 && rowKeys.every((key) => selectedRows.includes(key));

  /**
   * The application's editing rule, asked per cell: a primary key is never an
   * edit target, and a grid with no writable identity (a view, a result set)
   * takes no edits at all. The reason is what the visitor is shown instead of an
   * editor, so the refusal teaches the rule rather than hiding the column.
   */
  const refusalFor = (column: DemoColumn | undefined): string | null =>
    column === undefined
      ? null
      : editable
        ? columnReadOnlyReason(column)
        : (readOnlyNote ?? "A query result has no row identity to write back to.");

  const beginEdit = (row: unknown[], cell: GridCellRef) => {
    const reason = refusalFor(columns[cell.col]);
    if (reason) {
      setRefusal(reason);
      return;
    }
    setRefusal(null);
    setDraft(cellText(row[cell.col]));
    setEditing(cell);
  };

  const commit = (cell: GridCellRef) => {
    setEditing(null);
    onCommitEdit(cell, draft);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The app's result/toolbar strip: row count on the left, what the visitor
          can do with the grid on the right. The app puts this above the grid in
          `TableControls`; the replica keeps the line because it is where the
          read-only rule is stated before a visitor tries to edit. */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface-raised px-3 py-1.5 text-xs text-text-muted">
        <span className="tabular-nums">{rows.length} rows</span>
        {selectedRows.length > 0 && (
          <span className="tabular-nums text-accent-muted">{selectedRows.length} selected</span>
        )}
        <span className="ml-auto truncate">
          {editable ? "Double-click a cell to stage an edit" : (readOnlyNote ?? "Read-only result")}
        </span>
      </div>

      {refusal !== null && (
        <p
          role="status"
          className="shrink-0 border-b border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500"
        >
          {refusal}
        </p>
      )}

      <div
        role="grid"
        aria-label={label}
        className="replica-scroller overflow-auto h-full outline-none"
        style={{ overscrollBehavior: "none" }}
      >
        <div className="sticky top-0 z-10">
          <div
            role="row"
            className="flex w-full min-w-max items-center border-b border-border bg-canvas"
          >
            <div
              className={`${GUTTER} px-2 py-2 flex items-center justify-center border-r border-border self-stretch`}
            >
              <input
                type="checkbox"
                aria-label="Select all rows"
                checked={allSelected}
                onChange={() =>
                  onSelectAll(allSelected ? [] : rowKeys.filter((key) => !selectedRows.includes(key)))
                }
                className="w-3.5 h-3.5 rounded border-border cursor-pointer accent-accent"
              />
            </div>
            {columns.map((column, index) => (
              <div
                key={column.name}
                role="columnheader"
                aria-sort={
                  sort?.col === index ? (sort.dir === "asc" ? "ascending" : "descending") : undefined
                }
                className={`${COLUMN} px-3 py-2 font-heading text-text-muted border-r border-border self-stretch`}
              >
                {/* The header wraps at a narrow width instead of overflowing it.
                    A phone shares 302px between six columns, so `name` and its
                    type cannot both sit on one line; wrapping puts the type under
                    the name, and `min-w-0` + `truncate` means a type too long even
                    for its own line (`timestamptz`) ends in an ellipsis rather
                    than being sliced by the cell's edge. */}
                <button
                  type="button"
                  aria-label={`Sort by ${column.name}`}
                  onClick={() => onSort(index)}
                  className="truncate flex items-center gap-1 w-full text-left max-md:flex-wrap max-md:gap-x-1"
                >
                  {column.is_pk && <Key size={10} className="text-accent shrink-0" />}
                  {column.is_fk && <Key size={10} className="text-amber-400 shrink-0" />}
                  <span className="text-text text-xs max-md:min-w-0 max-md:truncate">{column.name}</span>
                  <span
                    className="text-[10px] text-text-muted/50 shrink-0 max-md:shrink max-md:min-w-0 max-md:truncate"
                    title={column.data_type}
                  >
                    {abbreviateType(column.data_type)}
                  </span>
                  {sort?.col === index && (
                    <span className="ml-auto shrink-0 text-[10px] text-accent">
                      {sort.dir === "asc" ? "▲" : "▼"}
                    </span>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-text-muted">No rows in result set</div>
        ) : (
          rows.map((row) => {
            const rowKey = rowKeyOf(row);
            const isSelected = selectedRows.includes(rowKey);
            return (
              <div
                key={rowKey}
                role="row"
                aria-selected={isSelected}
                className={`flex w-full min-w-max items-center border-b border-border hover:bg-surface/50 ${
                  isSelected ? "bg-accent/5" : ""
                }`}
              >
                <div
                  className={`${GUTTER} flex items-center justify-center border-r border-border self-stretch`}
                >
                  <input
                    type="checkbox"
                    aria-label={`Select row ${rowKey}`}
                    checked={isSelected}
                    onChange={() => onToggleRow(rowKey)}
                    className="w-3.5 h-3.5 rounded border-border cursor-pointer accent-accent"
                  />
                </div>
                {columns.map((column, index) => {
                  const cell: GridCellRef = { rowKey, col: index };
                  const isActive = activeCell?.rowKey === rowKey && activeCell.col === index;
                  const pending = staged(rowKey, index);
                  const value = pending ?? row[index];
                  const isEditing = editing?.rowKey === rowKey && editing.col === index;
                  const isNull = value === null || value === undefined;
                  const readOnly = refusalFor(column) !== null;
                  const isJson = isJsonType(column.data_type);
                  return (
                    <div
                      key={column.name}
                      role="gridcell"
                      tabIndex={0}
                      aria-readonly={readOnly || undefined}
                      data-active={isActive ? "true" : undefined}
                      onClick={() => {
                        setRefusal(null);
                        onSelectCell(cell);
                      }}
                      onDoubleClick={() => beginEdit(row, cell)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          beginEdit(row, cell);
                        }
                      }}
                      className={`${COLUMN} relative px-3 py-2 font-heading text-xs truncate select-text border-r border-border self-stretch ${
                        isJson ? "cursor-pointer text-accent-muted" : ""
                      } ${isActive && !isEditing ? "bg-accent/10 ring-1 ring-inset ring-accent outline-none" : ""} ${
                        isEditing ? "outline outline-2 outline-amber-400 outline-offset-[-2px]" : ""
                      } ${pending !== undefined && !isEditing ? "animate-pending-ring" : ""}`}
                    >
                      {isEditing ? (
                        <input
                          autoFocus
                          aria-label={`Edit ${column.name}`}
                          value={draft}
                          onChange={(event) => setDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              event.stopPropagation();
                              commit(cell);
                            } else if (event.key === "Escape") {
                              event.stopPropagation();
                              setEditing(null);
                            }
                          }}
                          onBlur={() => {
                            if (editing) commit(cell);
                          }}
                          className="absolute inset-0 w-full bg-canvas px-2 text-xs text-text outline-none"
                        />
                      ) : isNull ? (
                        <span className="italic text-text-muted">NULL</span>
                      ) : isJson ? (
                        <span className="inline-flex min-w-0 max-w-full items-center gap-0.5">
                          <Braces size={10} className="shrink-0" />
                          <span className="min-w-0 truncate">{cellText(value)}</span>
                        </span>
                      ) : column.is_fk ? (
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <ArrowUpRight size={10} className="shrink-0 text-text-muted" />
                          <span className="truncate">{cellText(value)}</span>
                        </span>
                      ) : (
                        cellText(value)
                      )}
                      {pending !== undefined && !isEditing && (
                        <span
                          aria-hidden="true"
                          title="Staged change, waiting to be applied"
                          className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
