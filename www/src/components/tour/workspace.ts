import { useEffect, useRef, useState } from "react";
import {
  columnReadOnlyReason,
  defaultQuery,
  demoTables,
  isEditableTable,
  resolveDemoQuery,
  tableByName,
} from "../hero/demoData";
import type {
  CellRef,
  CommitReport,
  QueryTab,
  StagedChange,
  TabView,
  TableTab,
  Workspace,
  WorkspaceTab,
} from "./types";

/**
 * The replica's state: which tabs are open, what each tab is looking at, and
 * which cell edits are waiting to be applied.
 *
 * Plain React state in one hook, returned as a `Workspace` prop. There is no
 * store and no context: the island is the only owner, so two replicas on one
 * page (the hero and a later timeline panel) cannot share a selection by
 * accident.
 *
 * Two rules live here rather than in a panel, because they are what makes the
 * replica honest:
 *
 * - **A result is answered, never invented.** `runQuery` resolves the statement
 *   through `resolveDemoQuery`; a statement the demo cannot answer becomes a
 *   visible refusal, not a canned grid.
 * - **One run at a time per tab.** `runQuery` accepts the statement the visitor
 *   was given and refuses to start a second run while the first is in flight,
 *   so an answer can neither replace one still being computed nor land out of
 *   order.
 * - **A row is addressed by its primary key.** The demo tables all have an `id`,
 *   so a staged edit survives sorting the grid, and a sort can never move an
 *   edit onto a different row.
 */

const TABLE_TAB_PREFIX = "table:";
const QUERY_TAB_PREFIX = "query:";

/**
 * How long the replica spends answering a statement.
 *
 * Long enough that a run is a state the visitor sees rather than a repaint
 * between two frames, short enough not to feel like waiting. It is the demo's
 * own pacing: the replica measures nothing, so no recorded duration is reported
 * anywhere in the panel.
 */
export const QUERY_RUN_MS = 240;

const emptyView = (): TabView => ({ rows: [], cell: null, sort: null });

export function tableTab(name: string): TableTab {
  return {
    id: `${TABLE_TAB_PREFIX}${name}`,
    kind: "table",
    title: name,
    table: name,
    view: emptyView(),
  };
}

function queryTab(id: string, title: string, sql: string): QueryTab {
  return {
    id,
    kind: "query",
    title,
    sql,
    status: "idle",
    ranSql: null,
    outcome: null,
    view: emptyView(),
  };
}

/** The demo database's rows, copied so an applied edit is this island's own. */
function initialData(): Record<string, unknown[][]> {
  return Object.fromEntries(
    demoTables.map((table) => [table.name, table.rows.map((row) => [...row])]),
  );
}

export function useWorkspace(): Workspace {
  const [tabs, setTabs] = useState<WorkspaceTab[]>(() => [
    tableTab("users"),
    queryTab(`${QUERY_TAB_PREFIX}1`, "Query 1", defaultQuery),
  ]);
  const [activeTabId, setActiveTabId] = useState(`${TABLE_TAB_PREFIX}users`);
  const [data, setData] = useState<Record<string, unknown[][]>>(initialData);
  const [changes, setChanges] = useState<StagedChange[]>([]);
  const [lastCommit, setLastCommit] = useState<CommitReport | null>(null);
  const [activeConnection, setActiveConnection] = useState("demo database");
  const queryCount = useRef(1);
  const changeCount = useRef(0);
  /** The run in flight per query tab, cleared as each answer lands. */
  const runTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(
    () => () => {
      for (const timer of runTimers.current.values()) clearTimeout(timer);
      runTimers.current.clear();
    },
    [],
  );

  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? null;

  const rowsOf = (table: string): unknown[][] => data[table] ?? [];
  const columnsOf = (table: string) => tableByName(table).columns;

  const stagedValue = (table: string, rowKey: string, col: number): string | undefined =>
    changes.find(
      (change) => change.table === table && change.rowKey === rowKey && change.col === col,
    )?.next;

  const patchView = (tabId: string, patch: (view: TabView) => TabView) => {
    setTabs((previous) =>
      previous.map((tab) => (tab.id === tabId ? { ...tab, view: patch(tab.view) } : tab)),
    );
  };

  const openConnection = (name: string) => {
    setActiveConnection(name);
    openTable("users");
  };

  const openTable = (table: string) => {
    const id = `${TABLE_TAB_PREFIX}${table}`;
    setTabs((previous) =>
      previous.some((tab) => tab.id === id) ? previous : [...previous, tableTab(table)],
    );
    setActiveTabId(id);
  };

  const openQuery = () => {
    queryCount.current += 1;
    const id = `${QUERY_TAB_PREFIX}${queryCount.current}`;
    setTabs((previous) => [
      ...previous,
      queryTab(id, `Query ${queryCount.current}`, defaultQuery),
    ]);
    setActiveTabId(id);
  };

  const focusQuery = () => {
    const existing = tabs.find((tab) => tab.kind === "query");
    if (existing) setActiveTabId(existing.id);
    else openQuery();
  };

  const closeTab = (id: string) => {
    const inFlight = runTimers.current.get(id);
    if (inFlight !== undefined) {
      clearTimeout(inFlight);
      runTimers.current.delete(id);
    }
    const index = tabs.findIndex((tab) => tab.id === id);
    if (index === -1) return;
    const remaining = tabs.filter((tab) => tab.id !== id);
    setTabs(remaining);
    if (id === activeTabId) {
      const neighbour = remaining[Math.min(index, remaining.length - 1)];
      setActiveTabId(neighbour ? neighbour.id : "");
    }
  };

  const selectTab = (id: string) => setActiveTabId(id);

  const setSql = (id: string, sql: string) => {
    setTabs((previous) =>
      previous.map((tab) => (tab.id === id && tab.kind === "query" ? { ...tab, sql } : tab)),
    );
  };

  const loadQuery = (sql: string) => {
    const existing = tabs.find((tab) => tab.kind === "query");
    if (existing) {
      setTabs((previous) =>
        previous.map((tab) => (tab.id === existing.id ? { ...tab, sql } : tab)),
      );
      setActiveTabId(existing.id);
      return;
    }
    queryCount.current += 1;
    const id = `${QUERY_TAB_PREFIX}${queryCount.current}`;
    setTabs((previous) => [
      ...previous,
      queryTab(id, `Query ${queryCount.current}`, sql),
    ]);
    setActiveTabId(id);
  };

  const finishRun = (id: string, sql: string) => {
    setTabs((previous) =>
      previous.map((tab) =>
        tab.id === id && tab.kind === "query"
          ? // A new result is a new set of rows, so the previous result's
            // selection cannot be reused: the tab reads the new outcome clean.
            { ...tab, status: "idle", ranSql: sql, outcome: resolveDemoQuery(sql), view: emptyView() }
          : tab,
      ),
    );
  };

  const runQuery = (id: string) => {
    const tab = tabs.find((candidate) => candidate.id === id);
    if (!tab || tab.kind !== "query" || tab.status === "running" || runTimers.current.has(id)) {
      return;
    }
    // The statement this run answers is the one in the editor *now*: text typed
    // while the answer is in flight belongs to the next run, not this one.
    const sql = tab.sql;
    setTabs((previous) =>
      previous.map((candidate) =>
        candidate.id === id && candidate.kind === "query"
          ? { ...candidate, status: "running" }
          : candidate,
      ),
    );
    runTimers.current.set(
      id,
      setTimeout(() => {
        runTimers.current.delete(id);
        finishRun(id, sql);
      }, QUERY_RUN_MS),
    );
  };

  const selectCell = (tabId: string, cell: CellRef) =>
    patchView(tabId, (view) => ({ ...view, cell }));

  const toggleRow = (tabId: string, rowKey: string) =>
    patchView(tabId, (view) => ({
      ...view,
      rows: view.rows.includes(rowKey)
        ? view.rows.filter((key) => key !== rowKey)
        : [...view.rows, rowKey],
    }));

  const setRowsSelected = (tabId: string, rowKeys: string[]) =>
    patchView(tabId, (view) => ({ ...view, rows: rowKeys }));

  const sortBy = (tabId: string, col: number) =>
    patchView(tabId, (view) => {
      if (view.sort?.col !== col) return { ...view, sort: { col, dir: "asc" } };
      if (view.sort.dir === "asc") return { ...view, sort: { col, dir: "desc" } };
      return { ...view, sort: null };
    });

  const stageEdit = (tabId: string, cell: CellRef, value: string) => {
    const tab = tabs.find((candidate) => candidate.id === tabId);
    if (!tab || tab.kind !== "table" || !isEditableTable(tab.table)) return;

    const column = columnsOf(tab.table)[cell.col];
    const row = rowsOf(tab.table).find((candidate) => String(candidate[0]) === cell.rowKey);
    // The grid refuses these before an editor opens; this is the second gate, so
    // no path can stage an edit the application would not write.
    if (!column || !row || columnReadOnlyReason(column)) return;

    const previous = row[cell.col];
    const withoutCell = (change: StagedChange) =>
      change.table === tab.table && change.rowKey === cell.rowKey && change.col === cell.col;

    // Editing a cell back to its stored value leaves nothing to apply.
    if (String(previous) === value) {
      setChanges((existing) => existing.filter((change) => !withoutCell(change)));
      return;
    }

    changeCount.current += 1;
    const change: StagedChange = {
      id: `change-${changeCount.current}`,
      table: tab.table,
      rowKey: cell.rowKey,
      col: cell.col,
      column: column.name,
      previous,
      next: value,
    };
    setChanges((existing) => [...existing.filter((candidate) => !withoutCell(candidate)), change]);
  };

  const revertChange = (id: string) =>
    setChanges((existing) => existing.filter((change) => change.id !== id));

  const applyChanges = () => {
    if (changes.length === 0) return;
    setData((previous) => {
      const next: Record<string, unknown[][]> = { ...previous };
      for (const change of changes) {
        const rows = next[change.table];
        if (!rows) continue;
        next[change.table] = rows.map((row) =>
          String(row[0]) === change.rowKey
            ? row.map((value, index) => (index === change.col ? change.next : value))
            : row,
        );
      }
      return next;
    });
    setLastCommit({ applied: changes.length });
    setChanges([]);
  };

  return {
    tabs,
    activeTabId,
    activeTab,
    changes,
    lastCommit,
    activeConnection,
    openConnection,
    columnsOf,
    rowsOf,
    stagedValue,
    openTable,
    openQuery,
    focusQuery,
    closeTab,
    selectTab,
    setSql,
    loadQuery,
    runQuery,
    selectCell,
    toggleRow,
    setRowsSelected,
    sortBy,
    stageEdit,
    revertChange,
    applyChanges,
  };
}

/** Sort a table's rows by one column, leaving the stored order untouched. */
export function sortRows(rows: unknown[][], col: number, dir: "asc" | "desc"): unknown[][] {
  const factor = dir === "asc" ? 1 : -1;
  return [...rows].sort((left, right) => {
    const a = left[col];
    const b = right[col];
    if (typeof a === "number" && typeof b === "number") return (a - b) * factor;
    return String(a).localeCompare(String(b)) * factor;
  });
}

/** A demo row's stable identity: every demo table's primary key is its `id`. */
export function rowKeyOf(row: unknown[]): string {
  return String(row[0]);
}
