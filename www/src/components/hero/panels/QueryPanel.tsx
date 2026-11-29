import { useState } from "react";
import { Search, Star } from "lucide-react";
import { demoQueries } from "../demoData";
import TabBar from "../parts/TabBar";
import { changesQueueIdOf } from "../parts/queueId";
import TabWorkspace from "../parts/TabWorkspace";
import type { PanelProps } from "../../tour/types";

/**
 * Queries: the statement history beside the tabbed workspace.
 *
 * The history is the demo's own catalogue, so a query loaded from it is one the
 * replica can honestly answer — clicking a row and pressing Run cannot produce
 * the "not part of this demo" panel unless the visitor edits the statement. The
 * catalogue is a list of documented answers, not a query log: it reports how many
 * rows each statement's answer holds and never a duration the replica did not
 * measure.
 *
 * The editor, its run and its answer belong to `hero/parts/QueryEditor.tsx`, which
 * both this panel and the Explorer's workspace render.
 */

export default function QueryPanel({ workspace, onSelectStop, replicaId }: PanelProps) {
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState("");

  const wanted = filter.trim().toLowerCase();
  const shown = demoQueries.filter((query) => !wanted || query.sql.toLowerCase().includes(wanted));
  const inEditor = workspace.activeTab?.kind === "query" ? workspace.activeTab.sql : null;

  return (
    <section
      role="region"
      aria-label="Query editor panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row"
    >
      <div className="flex max-h-40 shrink-0 flex-col overflow-hidden border-b border-[var(--border)] md:max-h-none md:w-56 md:border-b-0 md:border-r">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
          <span className="text-[11px] font-medium text-[var(--text-muted)]">History</span>
          <button
            type="button"
            aria-label={searching ? "Close query search" : "Search queries"}
            aria-pressed={searching}
            onClick={() => {
              setSearching((previous) => !previous);
              setFilter("");
            }}
            className={`flex h-5 w-5 items-center justify-center rounded ${
              searching ? "text-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <Search size={11} />
          </button>
        </div>

        {searching && (
          <div className="shrink-0 border-b border-[var(--border)] px-3 py-1">
            <input
              autoFocus
              aria-label="Filter queries"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter queries…"
              className="w-full bg-transparent text-[11px] text-[var(--text)] outline-none placeholder:text-[var(--text-subtle)]"
            />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {shown.length === 0 && (
            <p className="px-3 py-2 text-[11px] text-[var(--text-muted)]">No query matches.</p>
          )}
          {shown.map((query) => (
            <button
              key={query.sql}
              type="button"
              aria-label={`Load query: ${query.sql}`}
              aria-current={inEditor === query.sql ? "true" : undefined}
              onClick={() => workspace.loadQuery(query.sql)}
              className="flex w-full items-start gap-2 border-b border-[var(--border)] px-3 py-1.5 text-left hover:bg-[var(--surface-raised)]"
            >
              {query.favorite && (
                <Star size={9} className="mt-0.5 shrink-0 text-[var(--accent)]" fill="currentColor" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-[10px] text-[var(--text)]">
                  {query.sql}
                </span>
                <span className="mt-0.5 block text-[9px] text-[var(--text-subtle)]">
                  {query.result.rows.length} rows · demo answer
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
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
