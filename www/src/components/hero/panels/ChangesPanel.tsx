import { useEffect, useRef, useState } from "react";
import { Check, ListChecks, RotateCcw } from "lucide-react";
import TabBar from "../parts/TabBar";
import { changesQueueIdOf } from "../parts/queueId";
import type { PanelProps, StagedChange } from "../../tour/types";

/**
 * Changes: the queue an edit waits in, and the one control that applies it.
 *
 * Ported from `desktop/src/components/db-viewer/ChangesQueuePanel.tsx`. In the
 * app the queue is a 380px popover anchored to the tab bar, and that is the shape
 * reproduced here: the tab bar above it (the control that opens and closes the
 * queue), then the panel's own header — **Pending Changes** and the
 * **Visual / SQL** switch — the cards in a scrolling list, and the footer with
 * **Clear All** and the accent commit button.
 *
 * The cards are the app's: `rounded-lg border border-border bg-surface-raised/40
 * px-3 py-2`, a status tint, a type badge, the object the change would touch, the
 * value diff in `font-mono text-xs` with the stored value struck through
 * `text-text-muted` and the pending one in `text-accent-muted` (the accent as
 * **text**: `--color-accent-muted`, the app's own token for it), and the revert control
 * (`RotateCcw`) in the app's hover-red. The SQL view is the app's too: one
 * `font-mono` block per change on the canvas colour.
 *
 * Three things are the replica's own, each stated where it happens:
 *
 * - the stored and the pending value are **labelled** `was` / `now` as well as
 *   coloured, because a diff readable only by strikethrough and colour is not
 *   readable by everyone, and "nothing is written by accident" is this panel's
 *   whole subject;
 * - the commit control is **Apply N changes** rather than the app's
 *   **Commit All (N)** — the replica applies the queue it is showing and reports
 *   what it did, and "apply" is what the tour's caption and its tests use. The
 *   app's `⌘S` hint is not rendered: the replica has no shortcut, and a keyboard
 *   badge for a key that does nothing is a lie;
 * - the empty queue is a state rather than nothing. The app returns `null` (its
 *   popover is simply not shown); the tour's stop is reachable before anything is
 *   staged, so the replica says what the queue is for and how to put something in
 *   it, and repeats the last apply's report.
 *
 * The commit report names the replica rather than a database, because the demo has
 * none and saying otherwise is the one lie this panel exists to prevent.
 */

/** The statement the SQL view shows for a staged update — the app's `buildChangeSql` shape. */
function changeSql(change: StagedChange): string {
  const value = `'${change.next.replace(/'/g, "''")}'`;
  return `UPDATE public.${change.table} SET ${change.column} = ${value} WHERE id = ${change.rowKey};`;
}

export default function ChangesPanel({ workspace, onSelectStop, replicaId }: PanelProps) {
  const { changes, lastCommit } = workspace;
  const noun = changes.length === 1 ? "change" : "changes";
  const [view, setView] = useState<"visual" | "sql">("visual");
  const queue = useRef<HTMLElement>(null);
  // The tour has one queue on the page, so its id is the one the tab bar names.
  // A served timeline shows another replica alongside it, which would duplicate
  // that id, so each replica that is not the tour's own prefixes its region.
  const queueId = changesQueueIdOf(replicaId);

  useEffect(() => {
    queue.current?.focus();
  }, []);

  return (
    <section
      ref={queue}
      id={queueId}
      tabIndex={-1}
      role="region"
      aria-label="Changes panel"
      className="replica-surface flex min-h-0 flex-1 flex-col overflow-hidden outline-none"
    >
      <TabBar
        tabs={workspace.tabs}
        activeTabId={workspace.activeTabId}
        changes={changes.length}
        changesOpen
        changesQueueId={queueId}
        onSelect={workspace.selectTab}
        onClose={workspace.closeTab}
        onNewQuery={workspace.openQuery}
        onOpenChanges={() => onSelectStop("explorer")}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* The queue asks the box for its 380px column (see `ObjectsPanel`): in a
            card narrower than `@lg` the column is the whole panel, and its right
            edge is not cut off by the panel's `overflow-hidden`. */}
        <div className="w-full md:@lg:w-[380px] border-r border-border flex flex-col min-h-0">
          {changes.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center text-text-muted">
              <ListChecks size={32} />
              <p className="max-w-64 text-sm leading-relaxed">
                Nothing is staged. Editing a cell in the Explorer puts the change here, and
                nothing is written until you apply it.
              </p>
              {lastCommit && (
                <p
                  role="status"
                  className="flex max-w-64 items-start gap-1 text-xs leading-relaxed text-emerald-400"
                >
                  <Check size={12} className="mt-0.5 shrink-0" />
                  Applied {lastCommit.applied} {lastCommit.applied === 1 ? "change" : "changes"} to the
                  demo rows. Nothing was sent to a database — the replica has none.
                </p>
              )}
              <button
                type="button"
                onClick={() => onSelectStop("explorer")}
                className="rounded-md border border-border px-2.5 py-1 text-xs text-text-muted hover:text-text hover:bg-surface-raised transition-colors cursor-pointer"
              >
                Go to the Explorer
              </button>
            </div>
          ) : (
            <>
              <div className="replica-wraps-row flex items-center justify-between px-3 py-2 border-b border-border">
                <span className="font-medium text-sm text-text">Pending Changes</span>
                <div className="flex rounded-md border border-border overflow-hidden">
                  {(["visual", "sql"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-label={mode === "visual" ? "Visual" : "SQL"}
                      aria-pressed={view === mode}
                      onClick={() => setView(mode)}
                      className={`px-2 py-0.5 text-xs transition-colors ${
                        view === mode
                          ? "bg-surface-raised text-text"
                          : "text-text-muted hover:text-text"
                      }`}
                    >
                      {mode === "visual" ? "Visual" : "SQL"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="replica-grows max-h-64 overflow-y-auto px-2 py-2 space-y-2">
                {view === "visual" ? (
                  <ul className="space-y-2">
                    {changes.map((change) => (
                      <li
                        key={change.id}
                        className="rounded-lg border border-border bg-surface-raised/40 px-3 py-2 bg-accent/5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="rounded px-1.5 py-0.5 text-xs font-medium bg-surface-raised text-text-muted">
                              Update
                            </span>
                            <span className="text-sm text-text truncate">{change.table}</span>
                          </div>
                          <button
                            type="button"
                            aria-label={`Revert ${change.table}.${change.column} on row ${change.rowKey}`}
                            title="Revert change"
                            onClick={() => workspace.revertChange(change.id)}
                            className="rounded p-1 text-text-muted hover:bg-red-500/10 hover:text-red-500 cursor-pointer shrink-0"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-1 text-xs text-text-muted truncate">
                          {change.table}.{change.column} · id {change.rowKey}
                        </div>
                        {/* Labelled, not just coloured: the stored and the pending
                            value must be distinguishable without the strikethrough. */}
                        <div className="mt-0.5 font-mono text-xs text-text">
                          <p className="flex items-baseline gap-1.5">
                            <span className="w-6 shrink-0 text-[10px] uppercase text-text-muted">
                              was
                            </span>
                            <span className="text-text-muted line-through">
                              {String(change.previous)}
                            </span>
                          </p>
                          <p className="flex items-baseline gap-1.5">
                            <span className="w-6 shrink-0 text-[10px] uppercase text-text-muted">
                              now
                            </span>
                            <span className="text-accent-muted">{change.next}</span>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  changes.map((change) => (
                    <pre
                      key={change.id}
                      className="text-xs text-text-muted whitespace-pre-wrap rounded-md bg-canvas px-3 py-2 font-mono border border-border"
                    >
                      {changeSql(change)}
                    </pre>
                  ))
                )}
              </div>

              <div className="border-t border-border px-3 py-2">
                {/* The app's footer is one row: Clear All, Commit All. The replica
                    says what applying means in a line of its own, because the demo's
                    answer to "what gets written" is "nothing". */}
                <p className="mb-1.5 truncate text-xs text-text-muted">
                  Staged only · no database is contacted
                </p>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => changes.forEach((change) => workspace.revertChange(change.id))}
                    className="text-xs text-text-muted hover:text-text hover:bg-surface-raised rounded-md px-2 py-1 transition-colors cursor-pointer"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    onClick={workspace.applyChanges}
                    className="inline-flex items-center rounded-md bg-accent px-3 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    Apply {changes.length} {noun}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* The app's queue is a popover: this is the canvas it floats over, kept
            so the panel reads as the popover it is rather than a full-width list. */}
        <div className="hidden md:@lg:block flex-1" />
      </div>
    </section>
  );
}
