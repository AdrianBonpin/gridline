import { useEffect, useState } from "react";
import { Check, RefreshCw, Search, X } from "lucide-react";
import { demoTables } from "../demoData";
import SchemaTree from "../parts/SchemaTree";
import TabBar from "../parts/TabBar";
import { changesQueueIdOf } from "../parts/queueId";
import TabWorkspace from "../parts/TabWorkspace";
import type { PanelProps } from "../../tour/types";

/**
 * Explorer: the table panel beside the tabbed data workspace — the application's
 * default view, ported from `desktop/src/components/db-viewer/DbViewerScreen.tsx`
 * (its `db-viewer` branch), `DbViewerToolbar.tsx` and `TableTree.tsx`.
 *
 * The layout is the app's: a fixed 280px table panel on a 1px right border
 * (`style={{ width: tablePanelWidth }}`, default 280), the toolbar strip at
 * `px-3 pt-3` inside it, the tree in its own scroll container, and the workspace
 * taking the rest (`flex-1 w-0 flex flex-col min-w-0 overflow-hidden`) with the
 * tab bar above it.
 *
 * Two of the app's controls are not rendered, and the reason is the same for
 * both: the toolbar's pencil (**Edit Connection**, which opens the connection
 * modal) and its plus (**Create Table**, which opens the SQL table editor) lead
 * to screens this replica does not have. A button that opens nothing is the
 * defect the tour's own inert-control test exists to catch, so the replica shows
 * the two controls it can honour — **Refresh** (with the app's own success
 * tick) and **Search**. The panel-resize handle between the two columns is
 * omitted for the same reason: it is a drag affordance, and a drag that resizes
 * nothing is worse than no handle. The databases/schemas dropdowns are absent by
 * the app's own rule: it shows them only when a connection has more than one
 * (`databases.length > 1 || schemas.length > 1`), and this demo has one schema.
 *
 * Every behaviour the panel had is unchanged: the tab bar's Changes control opens
 * the queue and the queue's own bar closes it, a table opens as a tab, the tree
 * filters, the grid sorts and stages edits, and a refused edit says why.
 */

export default function ExplorerPanel({ workspace, onSelectStop, replicaId }: PanelProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshed, setRefreshed] = useState(false);

  // The app's refresh shows a green tick for 1500 ms, then returns to the icon
  // (`resultTimer` in DbViewerToolbar). Same beat, same cleanup.
  useEffect(() => {
    if (!refreshed) return;
    const timer = setTimeout(() => setRefreshed(false), 1500);
    return () => clearTimeout(timer);
  }, [refreshed]);

  return (
    <section
      role="region"
      aria-label="Explorer panel"
      className="replica-surface flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* The split asks the box, not the window — see `ObjectsPanel` for why.
          `@lg` (512px) is this panel's own number: its detail is a data grid that
          scrolls, so 266px of it is usable, but a 290px *panel* is not — there the
          `md:` split made the grid pane `md:w-0`, i.e. 0px wide and invisible. */}
      <div className="flex flex-1 min-h-0 overflow-hidden flex-col md:@lg:flex-row">
        {/* Table panel: DbViewerToolbar + TableTree, on the app's 280px column. */}
        <div className="replica-grows flex max-h-32 shrink-0 flex-col overflow-hidden border-b border-border md:@lg:max-h-none md:@lg:w-70 md:@lg:border-b-0 md:@lg:border-r">
          <div className="px-3 pt-3 border-b border-border space-y-2 pb-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-normal text-text-muted">Tables</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Refresh"
                  title={refreshed ? "Refreshed" : "Refresh Database"}
                  onClick={() => setRefreshed(true)}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-text-muted hover:text-text hover:bg-surface-raised cursor-pointer"
                >
                  {refreshed ? (
                    <Check size={14} className="text-emerald-400" />
                  ) : (
                    <RefreshCw size={14} />
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Search Tables"
                  title="Search Tables"
                  aria-pressed={searchOpen}
                  onClick={() => {
                    setSearchOpen((previous) => !previous);
                    setSearchQuery("");
                  }}
                  className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer ${
                    searchOpen
                      ? "text-accent bg-accent/10"
                      : "text-text-muted hover:text-text hover:bg-surface-raised"
                  }`}
                >
                  <Search size={14} />
                </button>
              </div>
            </div>

            {searchOpen && (
              <div className="relative flex items-center">
                <Search size={12} className="absolute left-2.5 text-text-muted pointer-events-none" />
                <input
                  autoFocus
                  aria-label="Filter tables"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Filter tables…"
                  className="w-full bg-transparent border-0 border-b border-border pl-8 pr-7 py-1.5 text-xs text-text placeholder:text-text-muted/60 outline-none focus:border-accent/50 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear table filter"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-1 flex items-center justify-center w-5 h-5 rounded text-text-muted hover:text-text cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto" style={{ overscrollBehavior: "none" }}>
            <SchemaTree
              tables={demoTables}
              activeTable={workspace.activeTab?.kind === "table" ? workspace.activeTab.table : null}
              searchQuery={searchQuery}
              onOpenTable={workspace.openTable}
            />
          </div>
        </div>

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden md:@lg:w-0">
          <TabBar
            tabs={workspace.tabs}
            activeTabId={workspace.activeTabId}
            changes={workspace.changes.length}
            changesQueueId={changesQueueIdOf(replicaId)}
            onSelect={workspace.selectTab}
            onClose={workspace.closeTab}
            onNewQuery={workspace.openQuery}
            onOpenChanges={() => onSelectStop("changes")}
          />
          <TabWorkspace workspace={workspace} />
        </div>
      </div>
    </section>
  );
}
