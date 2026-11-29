import { useState } from "react";
import { Search, Star, Trash2, X } from "lucide-react";
import { demoQueries } from "../demoData";
// The Saved tab's list lives in its own module so it reaches the browser with this
// deferred panel's chunk, not with the page's initial graph.
import { demoSavedQueries, type DemoSavedQuery } from "../demoSavedQueries";
import TabBar from "../parts/TabBar";
import { changesQueueIdOf } from "../parts/queueId";
import TabWorkspace from "../parts/TabWorkspace";
import { SelectDropdown } from "../parts/SelectDropdown";
import type { PanelProps } from "../../tour/types";

/**
 * Queries: the history panel beside the tabbed query workspace, ported from
 * `desktop/src/components/queries/QueriesPanel.tsx`.
 *
 * The sidebar is the app's: a `px-3 pt-3 pb-3` header on a bottom border with
 * **Queries** at `text-sm text-text-muted`, the 28px icon buttons the app puts on
 * the right (favourites-only star, search) in `text-accent bg-accent/10` when
 * active, an animated search field that is a bottom-bordered `text-xs` input, and
 * the **History / Saved** dropdown on its own row below it. Rows are
 * `px-4 py-3` with a hover surface and a hairline `border-border/50` between them;
 * the statement is `font-mono text-xs text-text`, its supporting line
 * `text-[10px] text-text-muted`, and the favourite star is amber when set.
 *
 * The history is the demo's own catalogue, so a query loaded from it is one the
 * replica can honestly answer — clicking a row and pressing Run cannot produce
 * the "not part of this demo" refusal unless the visitor edits the statement. The
 * catalogue is a list of documented answers, not a query log: it reports how many
 * rows each statement's answer holds and never a duration the replica did not
 * measure.
 *
 * Two of the app's controls are not rendered, for the same reason in both cases
 * and stated in place below: **Clear history** and **Delete saved query** write
 * to the app's own SQLite database. The replica's history *is* the catalogue of
 * answers, so clearing it would leave every statement unanswerable — the opposite
 * of what the panel demonstrates. (Deleting a saved query, which only hides a
 * name, is kept, because it removes nothing the demo answers with.)
 *
 * The editor, its run and its answer belong to `hero/parts/QueryEditor.tsx`, which
 * both this panel and the Explorer's workspace render.
 */

const MODE_OPTIONS = [
  { value: "history", label: "History" },
  { value: "saved", label: "Saved Queries" },
];

export default function QueryPanel({ workspace, onSelectStop, replicaId }: PanelProps) {
  const [mode, setMode] = useState<"history" | "saved">("history");
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(
    demoQueries.filter((query) => query.favorite).map((query) => query.sql),
  );
  const [saved, setSaved] = useState<DemoSavedQuery[]>(demoSavedQueries);

  const wanted = filter.trim().toLowerCase();
  const history = demoQueries.filter(
    (query) =>
      (!favoritesOnly || favorites.includes(query.sql)) &&
      (!wanted || query.sql.toLowerCase().includes(wanted)),
  );
  const savedShown = saved.filter(
    (query) =>
      !wanted ||
      [query.name, query.folder ?? "", query.sql].join(" ").toLowerCase().includes(wanted),
  );
  const inEditor = workspace.activeTab?.kind === "query" ? workspace.activeTab.sql : null;

  const toggleFavorite = (sql: string) =>
    setFavorites((previous) =>
      previous.includes(sql) ? previous.filter((entry) => entry !== sql) : [...previous, sql],
    );

  return (
    // The split is the container's, not the viewport's — see the long note in
    // `ObjectsPanel`, it is the same defect. At the 546px the feature timeline
    // gives this panel, a `md:` split left the run pane 256px wide and its
    // status row ("POSTGRESQL · DEMO REPLICA · NO DATABASE") overflowed by 11px
    // into the pane's `overflow-hidden`, cutting the word mid-way.
    <section
      role="region"
      aria-label="Query editor panel"
      className="replica-surface flex min-h-0 flex-1 flex-col overflow-hidden md:@xl:flex-row"
    >
      {/* QueriesPanel */}
      <div className="replica-grows flex max-h-44 shrink-0 flex-col overflow-hidden border-b border-border md:@xl:max-h-none md:@xl:w-70 md:@xl:border-b-0 md:@xl:border-r">
        <div className="px-3 pt-3 pb-3 border-b border-border space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-normal text-text-muted">Queries</span>
            <div className="flex items-center gap-1">
              {mode === "history" && (
                <button
                  type="button"
                  aria-label="Show favorites only"
                  title={favoritesOnly ? "Show all queries" : "Show favorites only"}
                  aria-pressed={favoritesOnly}
                  onClick={() => setFavoritesOnly((previous) => !previous)}
                  className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer ${
                    favoritesOnly
                      ? "text-accent bg-accent/10"
                      : "text-text-muted hover:text-text hover:bg-surface-raised"
                  }`}
                >
                  <Star size={14} fill={favoritesOnly ? "currentColor" : "none"} />
                </button>
              )}
              <button
                type="button"
                aria-label="Search queries"
                title="Search queries"
                aria-pressed={searching}
                onClick={() => {
                  setSearching((previous) => !previous);
                  setFilter("");
                }}
                className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer ${
                  searching
                    ? "text-accent bg-accent/10"
                    : "text-text-muted hover:text-text hover:bg-surface-raised"
                }`}
              >
                <Search size={14} />
              </button>
            </div>
          </div>

          {searching && (
            <div className="relative flex items-center">
              <Search size={12} className="absolute left-2.5 text-text-muted pointer-events-none" />
              <input
                autoFocus
                aria-label="Filter queries"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Filter queries…"
                className="w-full bg-transparent border-0 border-b border-border pl-8 pr-7 py-1.5 text-xs text-text placeholder:text-text-muted/60 outline-none focus:border-accent/50 transition-colors"
              />
              {filter && (
                <button
                  type="button"
                  aria-label="Clear query filter"
                  onClick={() => setFilter("")}
                  className="absolute right-1 flex items-center justify-center w-5 h-5 rounded text-text-muted hover:text-text cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}

          <div className="flex items-center">
            <SelectDropdown
              value={mode}
              onChange={(value) => setMode(value as "history" | "saved")}
              options={MODE_OPTIONS}
              aria-label="History/Saved"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {mode === "history" ? (
            <>
              {history.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-text-muted">
                  No matching queries
                </div>
              )}
              {history.map((query) => {
                const favorite = favorites.includes(query.sql);
                return (
                  <div
                    key={query.sql}
                    role="button"
                    tabIndex={0}
                    aria-current={inEditor === query.sql ? "true" : undefined}
                    onClick={() => workspace.loadQuery(query.sql)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && event.target === event.currentTarget) {
                        workspace.loadQuery(query.sql);
                      }
                    }}
                    className="group flex items-start gap-3 px-4 py-3 hover:bg-surface-raised border-b border-border/50 transition-colors cursor-pointer"
                  >
                    <button
                      type="button"
                      aria-label={favorite ? "Unfavorite" : "Favorite"}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleFavorite(query.sql);
                      }}
                      className={`shrink-0 mt-0.5 cursor-pointer ${
                        favorite ? "text-amber-400" : "text-text-muted opacity-40 group-hover:opacity-80"
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" fill={favorite ? "currentColor" : "none"} />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-text font-mono truncate">{query.sql}</div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-text-muted">
                        <span>{query.result.rows.length} rows</span>
                        <span>· demo answer</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          ) : (
            <>
              {savedShown.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-text-muted">
                  No matching saved queries
                </div>
              )}
              {savedShown.map((query) => (
                <div
                  key={query.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => workspace.loadQuery(query.sql)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && event.target === event.currentTarget) {
                      workspace.loadQuery(query.sql);
                    }
                  }}
                  className="group flex items-start gap-3 px-4 py-3 hover:bg-surface-raised border-b border-border/50 transition-colors cursor-pointer"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-text font-medium">{query.name}</div>
                    {query.folder && (
                      <div className="text-[10px] text-text-muted mt-0.5">{query.folder}</div>
                    )}
                    <div className="text-xs text-text-muted font-mono truncate max-w-md mt-0.5">
                      {query.sql}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Delete saved query ${query.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSaved((previous) => previous.filter((entry) => entry.id !== query.id));
                      }}
                      className="rounded p-1 text-text-muted hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden md:@xl:w-0">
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
