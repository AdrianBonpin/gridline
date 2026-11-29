import { Table2 } from "lucide-react";
import { tableReadOnlyReason } from "../demoData";
import { sortRows } from "../../tour/workspace";
import type { Workspace } from "../../tour/types";
import DataGrid from "./DataGrid";
import QueryEditor from "./QueryEditor";

/**
 * The tabbed workspace: one tab's content, whichever kind it is. Ported from the
 * app's `renderQueryWorkspace()` in `db-viewer/DbViewerScreen.tsx`.
 *
 * Shared by the Explorer and the Queries panel because in the application it is
 * the same workspace with a different sidebar — sharing it here is what keeps
 * the two panels from drifting apart. Each tab reads its own `TabView`, so the
 * selection the visitor made in one tab does not carry over to the next.
 *
 * The empty state is the app's: a 32px table glyph centred in the remaining
 * space, `gap-2 text-text-muted`, and the sentence the app shows when no tab is
 * open. The replica adds the action that sentence names (a new query tab), so the
 * empty state is not a dead end.
 */

export default function TabWorkspace({ workspace }: { workspace: Workspace }) {
  const tab = workspace.activeTab;

  if (!tab) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-text-muted">
        <Table2 size={32} />
        <span className="max-w-72 text-center text-sm">
          Select a table from the tree to browse its data, or open a new query tab
        </span>
        <button
          type="button"
          onClick={workspace.openQuery}
          className="rounded-md border border-border px-2.5 py-1 text-xs text-text-muted hover:text-text hover:bg-surface-raised transition-colors cursor-pointer"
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
