import { Play, Table2 } from "lucide-react";
import { tableReadOnlyReason } from "../demoData";
import { sortRows } from "../../tour/workspace";
import type { Workspace } from "../../tour/types";
import DataGrid from "./DataGrid";

/**
 * The tabbed workspace: one tab's content, whichever kind it is.
 *
 * Shared by the Explorer and the Queries panel because in the application it is
 * the same workspace with a different sidebar — sharing it here is what keeps
 * the two panels from drifting apart. Each tab reads its own `TabView`, so the
 * selection the visitor made in one tab does not carry over to the next.
 */

export default function TabWorkspace({ workspace }: { workspace: Workspace }) {
  const tab = workspace.activeTab;

  if (!tab) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <Table2 size={20} className="text-[var(--text-subtle)]" />
        <p className="max-w-56 text-[11px] text-[var(--text-muted)]">
          No tab is open. Pick a table from the tree, or start a query.
        </p>
        <button
          type="button"
          onClick={workspace.openQuery}
          className="rounded border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          New query tab
        </button>
      </div>
    );
  }

  if (tab.kind === "table") {
    const rows = workspace.rowsOf(tab.table);
    const sorted = tab.view.sort ? sortRows(rows, tab.view.sort.col, tab.view.sort.dir) : rows;
    // `null` for a table, and the reason a view cannot be edited: the grid prints
    // it instead of opening an editor, so the refusal names the rule.
    const readOnlyNote = tableReadOnlyReason(tab.table);
    return (
      <DataGrid
        // A different tab is a different grid: an editor or a refusal left open
        // in one table must not reappear over another table's rows.
        key={tab.id}
        label={`${tab.table} data`}
        columns={workspace.columnsOf(tab.table)}
        rows={sorted}
        selectedRows={tab.view.rows}
        activeCell={tab.view.cell}
        sort={tab.view.sort}
        staged={(rowKey, col) => workspace.stagedValue(tab.table, rowKey, col)}
        editable={readOnlyNote === null}
        readOnlyNote={readOnlyNote ?? undefined}
        onSelectCell={(cell) => workspace.selectCell(tab.id, cell)}
        onToggleRow={(rowKey) => workspace.toggleRow(tab.id, rowKey)}
        onSelectAll={(rowKeys) => workspace.setRowsSelected(tab.id, rowKeys)}
        onSort={(col) => workspace.sortBy(tab.id, col)}
        onCommitEdit={(cell, value) => workspace.stageEdit(tab.id, cell, value)}
      />
    );
  }

  const outcome = tab.outcome;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] px-2 py-1.5">
        <button
          type="button"
          onClick={() => workspace.runQuery(tab.id)}
          className="flex items-center gap-1 rounded bg-[var(--accent)] px-2 py-1 text-[10px] font-medium text-[var(--bg)] hover:opacity-90"
        >
          <Play size={9} className="fill-current" />
          Run query
        </button>
        <span className="ml-auto font-mono text-[9px] uppercase tracking-wide text-[var(--text-subtle)]">
          demo · readonly
        </span>
      </div>

      <textarea
        aria-label="SQL query"
        value={tab.sql}
        spellCheck={false}
        onChange={(event) => workspace.setSql(tab.id, event.target.value)}
        className="h-20 shrink-0 resize-none bg-transparent p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text)] outline-none md:h-24"
      />

      <div className="flex min-h-0 flex-1 flex-col border-t border-[var(--border)]">
        {outcome === null ? (
          <p className="px-3 py-3 text-[11px] text-[var(--text-muted)]">
            Run the statement to see its result here.
          </p>
        ) : outcome.kind === "rows" ? (
          <DataGrid
            label="Query result"
            columns={outcome.columns}
            rows={outcome.rows}
            selectedRows={tab.view.rows}
            activeCell={tab.view.cell}
            sort={tab.view.sort}
            staged={() => undefined}
            editable={false}
            onSelectCell={(cell) => workspace.selectCell(tab.id, cell)}
            onToggleRow={(rowKey) => workspace.toggleRow(tab.id, rowKey)}
            onSelectAll={(rowKeys) => workspace.setRowsSelected(tab.id, rowKeys)}
            onSort={(col) => workspace.sortBy(tab.id, col)}
            onCommitEdit={() => undefined}
          />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <p className="text-[11px] text-[var(--text)]">
              This statement is not part of this demo.
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">
              The replica carries no SQL engine, so it will not invent an answer. These
              statements are answered against the demo database:
            </p>
            <ul className="mt-2 space-y-1">
              {outcome.supported.map((sql) => (
                <li key={sql} className="font-mono text-[10px] text-[var(--text-muted)]">
                  {sql}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
