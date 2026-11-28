import { Table2 } from "lucide-react";
import { tableReadOnlyReason } from "../demoData";
import { sortRows } from "../../tour/workspace";
import type { Workspace } from "../../tour/types";
import DataGrid from "./DataGrid";
import QueryEditor from "./QueryEditor";

/**
 * The tabbed workspace: one tab's content, whichever kind it is.
 *
 * Shared by the Explorer and the Queries panel because in the application it is
 * the same workspace with a different sidebar — sharing it here is what keeps
 * the two panels from drifting apart. Each tab reads its own `TabView`, so the
 * selection the visitor made in one tab does not carry over to the next.
 *
 * A query tab is one component of its own (`QueryEditor`): the statement, its
 * run and its answer are that panel's whole subject, and the editor is where the
 * replica has to be most careful about what it claims.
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

  return <QueryEditor tab={tab} workspace={workspace} />;
}
