/**
 * The Guided Tour's shape, with no rendering in it.
 *
 * Two separations matter here:
 *
 * 1. **A stop is not a panel.** A stop (id, label, description) names a panel;
 *    the panel registry is the only place the two are joined, so a stop can be
 *    added, reordered or pointed at a different panel without touching the
 *    tour's layout.
 * 2. **Per-tab state lives in the tab.** Row selection, the active cell and the
 *    sort all hang off `TabView`, so switching tabs cannot leak one tab's
 *    selection into another's grid. The workspace is plain React state passed
 *    down as props — no store, no context.
 */
import type { ComponentType } from "react";
import type { DemoColumn, DemoQueryOutcome } from "../hero/demoData";

/** The stops the Guided Tour can take a visitor to. */
export type StopId =
  | "home"
  | "explorer"
  | "query"
  | "changes"
  | "visualizer"
  | "objects"
  | "tools";

/** The replica panels. One per stop today, kept separate so it need not be. */
export type PanelId = StopId;

/** One named point in the Guided Tour: exactly one panel and one description. */
export interface TourStop {
  id: StopId;
  /** What the visitor reads in the stop picker and in the replica's rail. */
  label: string;
  /**
   * The description of what this stop shows: one sentence, served with the page
   * and shown under the replica whenever the stop is current.
   *
   * It is the tour's only prose. Every stop's description also travels on that
   * stop's picker dot as its `title`, so the served markup carries all of them
   * and a visitor can read what a dot would show by hovering it, with no script
   * involved.
   */
  caption: string;
  panel: PanelId;
  /**
   * Whether the replica's own navigation rail offers this stop. The rail is
   * derived from this flag (`stops.ts`), not maintained as a second list, so a
   * stop that is not a rail destination says so in one place. The changes queue
   * is `false`: in the application it is reached from the tab bar.
   */
  rail: boolean;
}

/** A cell, addressed by the row's demo primary key rather than by position. */
export interface CellRef {
  rowKey: string;
  col: number;
}

export interface SortRule {
  col: number;
  dir: "asc" | "desc";
}

/** Everything a tab remembers about how it was being read. */
export interface TabView {
  /** Row keys (the demo tables' `id`), so a sort cannot re-address a selection. */
  rows: string[];
  cell: CellRef | null;
  sort: SortRule | null;
}

export interface TableTab {
  id: string;
  kind: "table";
  /** The tab's label; a table tab is named after the table. */
  title: string;
  table: string;
  view: TabView;
}

export type QueryOutcome = DemoQueryOutcome;

/**
 * Where a query tab is in its run: `running` from the moment the visitor runs a
 * statement until the replica has answered the statement it was given.
 */
export type QueryStatus = "idle" | "running";

export interface QueryTab {
  id: string;
  kind: "query";
  title: string;
  sql: string;
  status: QueryStatus;
  /**
   * The statement `outcome` answers, so an edited editor cannot present an old
   * answer as its own. `null` until the first run finishes.
   */
  ranSql: string | null;
  outcome: QueryOutcome | null;
  view: TabView;
}

export type WorkspaceTab = TableTab | QueryTab;

/** One staged cell edit, waiting for the visitor to apply it. */
export interface StagedChange {
  id: string;
  table: string;
  /** The demo row's primary key, so a sort or a page change cannot mis-address it. */
  rowKey: string;
  col: number;
  column: string;
  previous: unknown;
  next: string;
}

/** What the last apply did, so the queue can report it honestly. */
export interface CommitReport {
  applied: number;
}

/**
 * The replica's state: open tabs, the staged edits, and the actions the panels
 * expose. Implemented once by `useWorkspace` and passed to panels as a prop.
 */
export interface Workspace {
  tabs: WorkspaceTab[];
  activeTabId: string;
  activeTab: WorkspaceTab | null;
  changes: StagedChange[];
  lastCommit: CommitReport | null;
  /** The connection the replica is looking at, as its window title prints it. */
  activeConnection: string;
  /** Open a saved connection: label the window, and show the demo schema. */
  openConnection(name: string): void;
  columnsOf(table: string): DemoColumn[];
  rowsOf(table: string): unknown[][];
  /** A staged value for this cell, if the visitor has one waiting. */
  stagedValue(table: string, rowKey: string, col: number): string | undefined;
  openTable(table: string): void;
  openQuery(): void;
  focusQuery(): void;
  closeTab(id: string): void;
  selectTab(id: string): void;
  setSql(id: string, sql: string): void;
  /** Load a statement into the query tab, opening one when none is open. */
  loadQuery(sql: string): void;
  /**
   * Run the tab's statement. A tab that is already running is left alone, so a
   * second press cannot replace or reorder the answer in flight.
   */
  runQuery(id: string): void;
  selectCell(tabId: string, cell: CellRef): void;
  toggleRow(tabId: string, rowKey: string): void;
  setRowsSelected(tabId: string, rowKeys: string[]): void;
  sortBy(tabId: string, col: number): void;
  stageEdit(tabId: string, cell: CellRef, value: string): void;
  revertChange(id: string): void;
  applyChanges(): void;
}

/** What every panel is given. Panels take nothing else, so they stay swappable. */
export interface PanelProps {
  workspace: Workspace;
  onSelectStop(id: StopId): void;
  /**
   * Distinguishes this replica from another on the same page.
   *
   * A tour has one replica at a time, but the served timeline shows several at
   * once. Controls that name a region by id (`changes-queue`) must not collide,
   * so a second replica prefixes its ids with this value. The interactive tour
   * passes nothing and keeps the original ids.
   */
  replicaId?: string;
}

/**
 * How a panel reaches the browser.
 *
 * The Guided Tour is one island, and until this distinction existed every panel
 * it can show was compiled into the island's chunk — so a visitor who never left
 * the first stop still downloaded the query editor, the changes queue, the
 * visualizer and the rest. The page's first-party JavaScript is measured against
 * a 90 KB gzip budget (`lib/panel-payload.test.ts`), and that was the difference
 * between inside it and over it.
 *
 * `eager` is for the panel the first painted stop shows, and only for it: its
 * markup is in the served HTML, so the hero is not blank before a script runs.
 * `deferred` is every other panel: the module is a separate chunk the browser
 * requests when that stop is first displayed.
 *
 * The registry is still total over `PanelId`, so a stop naming a panel nobody
 * wrote fails to compile, and every panel declares how it loads.
 */
export type PanelSource =
  | { readonly kind: "eager"; readonly Component: ComponentType<PanelProps> }
  | {
      readonly kind: "deferred";
      readonly load: () => Promise<{ default: ComponentType<PanelProps> }>;
    };
