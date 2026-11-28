/**
 * The demo replica's state, frozen for server rendering.
 *
 * The timeline's panels are the tour's own components, rendered once at build
 * time. A panel takes a `Workspace`, so this module builds the one it needs:
 * the demo's own rows, and — for the query and changes steps — the state the
 * step is about (an answer to run, an edit waiting to be applied).
 *
 * Nothing here mutates. The served panels are illustrations: `inert` in the
 * markup, with their interactive chrome reachable through the Guided Tour above
 * rather than through a second, dead copy of it. Every mutator is a no-op so a
 * panel cannot change state while the page is rendering, and `stagedValue` still
 * honours the one staged edit so the grid shows the same pending cell the queue
 * does.
 */
import { demoQueries, resolveDemoQuery, tableByName } from "../hero/demoData";
import { tableTab } from "../tour/workspace";
import type {
  CommitReport,
  QueryTab,
  StagedChange,
  TabView,
  Workspace,
  WorkspaceTab,
} from "../tour/types";
import type { TimelineScene } from "../../data/timeline";

const noop = () => {};

const emptyView = (): TabView => ({ rows: [], cell: null, sort: null });

/**
 * The statement the served panel shows. It is the demo's three-column product
 * query rather than the tour's six-column default: the anchor shows this panel
 * in a column, not a window, and an illustration should not clip its own answer.
 */
const STATIC_QUERY = demoQueries[1].sql;

/** That statement, optionally with the answer it produces. */
function queryTab(scene: TimelineScene): QueryTab {
  const answered = scene === "query";
  return {
    id: "query:1",
    kind: "query",
    title: "Query 1",
    sql: STATIC_QUERY,
    status: "idle",
    ranSql: answered ? STATIC_QUERY : null,
    outcome: answered ? resolveDemoQuery(STATIC_QUERY) : null,
    view: emptyView(),
  };
}

/** Grace's name waiting to be applied, so the queue and the grid agree. */
function stagedEdit(): StagedChange {
  const row = tableByName("users").rows[1];
  return {
    id: "change-1",
    table: "users",
    rowKey: String(row[0]),
    col: 1,
    column: "name",
    previous: row[1],
    next: "Grace Brewster Hopper",
  };
}

export function staticWorkspace(scene: TimelineScene = "default"): Workspace {
  const table = tableTab("users");
  const query = queryTab(scene);
  const tabs: WorkspaceTab[] = [table, query];
  const activeTabId = scene === "query" ? query.id : table.id;
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? null;
  const changes: StagedChange[] = scene === "staged" ? [stagedEdit()] : [];

  const rowsOf = (name: string) => tableByName(name).rows;

  return {
    tabs,
    activeTabId,
    activeTab,
    changes,
    lastCommit: null as CommitReport | null,
    activeConnection: "demo database",
    openConnection: noop,
    columnsOf: (name) => tableByName(name).columns,
    rowsOf,
    stagedValue: (name, rowKey, col) =>
      changes.find(
        (change) => change.table === name && change.rowKey === rowKey && change.col === col,
      )?.next,
    openTable: noop,
    openQuery: noop,
    focusQuery: noop,
    closeTab: noop,
    selectTab: noop,
    setSql: noop,
    loadQuery: noop,
    runQuery: noop,
    selectCell: noop,
    toggleRow: noop,
    setRowsSelected: noop,
    sortBy: noop,
    stageEdit: noop,
    revertChange: noop,
    applyChanges: noop,
  };
}

/** The tour's own "where to go next" callback, inert in a static step. */
export const staticOnSelectStop = noop;
