import { useState } from "react";
import { ArrowUpRight, Braces, Key } from "lucide-react";
import { abbreviateType, columnReadOnlyReason, type DemoColumn } from "../demoData";

/**
 * The replica's data grid: the same one the table view and the query result
 * use, because in the application they are the same grid.
 *
 * What is real here: a row is addressed by its primary key, a column sorts
 * through a real sort of the demo rows, and a cell opens a text editor that
 * hands the new value to the changes queue. A cell the application would refuse
 * to write — a primary key, a view, a result set — refuses the edit and prints
 * the reason, so the grid teaches the rule instead of accepting anything.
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

const rowKeyOf = (row: unknown[]) => String(row[0]);

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (Array.isArray(value)) return `[ ${value.length} items ]`;
  if (typeof value === "object") return `{ ${Object.keys(value).length} keys }`;
  return String(value);
}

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
      <div className="flex shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 py-1.5 text-[10px] text-[var(--text-muted)]">
        <span className="tabular-nums">{rows.length} rows</span>
        {selectedRows.length > 0 && (
          <span className="tabular-nums text-[var(--accent)]">{selectedRows.length} selected</span>
        )}
        <span className="ml-auto truncate">
          {editable ? "Double-click a cell to stage an edit" : (readOnlyNote ?? "Read-only result")}
        </span>
      </div>

      {refusal !== null && (
        <p
          role="status"
          className="shrink-0 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[10px] leading-relaxed text-[var(--text-muted)]"
        >
          <span className="text-[var(--accent)]">Not editable.</span> {refusal}
        </p>
      )}

      <div role="grid" aria-label={label} className="min-h-0 flex-1 overflow-auto outline-none">
        <div
          role="row"
          className="sticky top-0 z-10 flex items-stretch border-b border-[var(--border)] bg-[var(--canvas)]"
        >
          <div className="flex w-10 shrink-0 items-center justify-center border-r border-[var(--border)] py-1.5">
            <input
              type="checkbox"
              aria-label="Select all rows"
              checked={allSelected}
              onChange={() =>
                onSelectAll(allSelected ? [] : rowKeys.filter((key) => !selectedRows.includes(key)))
              }
              className="h-3 w-3 cursor-pointer accent-[var(--accent)]"
            />
          </div>
          {columns.map((column, index) => (
            <div
              key={column.name}
              role="columnheader"
              aria-sort={
                sort?.col === index ? (sort.dir === "asc" ? "ascending" : "descending") : undefined
              }
              className="flex min-w-40 flex-1 items-stretch border-r border-[var(--border)]"
            >
              <button
                type="button"
                aria-label={`Sort by ${column.name}`}
                onClick={() => onSort(index)}
                className="flex w-full items-center gap-1 px-2 py-1.5 text-left"
              >
                {column.is_pk && <Key size={9} className="shrink-0 text-[var(--accent)]" />}
                {column.is_fk && <ArrowUpRight size={9} className="shrink-0 text-[var(--accent)]" />}
                <span className="truncate text-[10px] text-[var(--text)]">{column.name}</span>
                <span className="truncate text-[9px] text-[var(--text-subtle)]">
                  {abbreviateType(column.data_type)}
                </span>
                {sort?.col === index && (
                  <span className="ml-auto shrink-0 text-[9px] text-[var(--accent)]">
                    {sort.dir === "asc" ? "▲" : "▼"}
                  </span>
                )}
              </button>
            </div>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
            No rows in this result.
          </p>
        ) : (
          rows.map((row) => {
            const rowKey = rowKeyOf(row);
            const isSelected = selectedRows.includes(rowKey);
            return (
              <div
                key={rowKey}
                role="row"
                aria-selected={isSelected}
                className={`flex items-stretch border-b border-[var(--border)] ${
                  isSelected ? "bg-[var(--surface-raised)]" : ""
                }`}
              >
                <div className="flex w-10 shrink-0 items-center justify-center border-r border-[var(--border)] py-1.5">
                  <input
                    type="checkbox"
                    aria-label={`Select row ${rowKey}`}
                    checked={isSelected}
                    onChange={() => onToggleRow(rowKey)}
                    className="h-3 w-3 cursor-pointer accent-[var(--accent)]"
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
                      className={`flex min-w-40 flex-1 items-center gap-1 border-r border-[var(--border)] px-2 py-1.5 ${
                        isActive ? "ring-1 ring-inset ring-[var(--accent)]" : ""
                      } ${editable ? "cursor-text" : ""}`}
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
                          className="w-full min-w-0 bg-transparent text-[11px] text-[var(--text)] outline-none"
                        />
                      ) : (
                        <span
                          className={`flex min-w-0 items-center gap-1 truncate text-[11px] ${
                            isNull ? "italic text-[var(--text-subtle)]" : "text-[var(--text)]"
                          } ${index === 0 ? "font-mono" : ""}`}
                        >
                          {typeof row[index] === "object" && row[index] !== null && (
                            <Braces size={9} className="shrink-0 text-[var(--accent)]" />
                          )}
                          {cellText(value)}
                        </span>
                      )}
                      {pending !== undefined && !isEditing && (
                        <span
                          aria-hidden="true"
                          title="Staged change, waiting to be applied"
                          className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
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
