import { demoConnections, demoTables, tableByName } from "../demoData";
import SchemaTree from "../parts/SchemaTree";
import TabBar from "../parts/TabBar";
import { changesQueueIdOf } from "../parts/queueId";
import TabWorkspace from "../parts/TabWorkspace";
import type { PanelProps } from "../../tour/types";

/**
 * Explorer: the schema tree beside the tabbed workspace — the application's
 * default view, and the stop where tabs, sorting and cell edits live.
 *
 * The tab bar's Changes control opens the queue; the Changes panel renders the
 * same bar with `changesOpen`, so the same control closes it again. The grid
 * refuses an edit it could not write (a primary key, a view) and prints the
 * reason, and nothing here is a picture of a control that does not behave.
 */

export default function ExplorerPanel({ workspace, onSelectStop, replicaId }: PanelProps) {
  const activeTable = workspace.activeTab?.kind === "table" ? workspace.activeTab.table : null;

  return (
    <section
      role="region"
      aria-label="Explorer panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row"
    >
      <div className="flex max-h-40 shrink-0 flex-col overflow-hidden border-b border-[var(--border)] md:max-h-none md:w-56 md:border-b-0 md:border-r">
        <SchemaTree
          tables={demoTables}
          activeTable={activeTable}
          onOpenTable={workspace.openTable}
        />
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-end gap-2 border-b border-[var(--border)] px-2 py-1 text-[9px] text-[var(--text-subtle)]">
          <span className="truncate">
            {activeTable
              ? `${tableByName(activeTable).columns.length} columns · demo data`
              : `${demoConnections.length} saved connections · demo data`}
          </span>
        </div>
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
    </section>
  );
}
