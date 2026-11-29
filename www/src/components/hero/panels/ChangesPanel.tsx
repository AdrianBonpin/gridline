import { useEffect, useRef } from "react";
import { Check, ListChecks } from "lucide-react";
import TabBar from "../parts/TabBar";
import { changesQueueIdOf } from "../parts/queueId";
import type { PanelProps } from "../../tour/types";

/**
 * Changes: the queue an edit waits in, and the one control that applies it.
 *
 * This is the panel that makes the "nothing is written by accident" claim
 * visible, so every part of it has to be the real thing: an edit staged in the
 * Explorer appears here with its previous and new value labelled, can be
 * reverted individually, and is only applied when the visitor applies the queue.
 * Applying reports what it did, and the report names the replica rather than a
 * database — the demo has none, and saying otherwise is the one lie this panel
 * exists to prevent.
 *
 * The queue is the workspace's, so the tab bar sits above it exactly as it does
 * in the application (where the queue is a popover anchored to that bar). That
 * is what lets the same control close what it opened: this panel renders the bar
 * with `changesOpen`, and its toggle sends the visitor back to the Explorer.
 * Opening the queue moves focus into `#changes-queue`, so a keyboard user is not
 * dropped back at the top of the document.
 */

export default function ChangesPanel({ workspace, onSelectStop, replicaId }: PanelProps) {
  const { changes, lastCommit } = workspace;
  const noun = changes.length === 1 ? "change" : "changes";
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
      className="flex min-h-0 flex-1 flex-col overflow-hidden outline-none"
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

      <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-3 py-2">
        <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <ListChecks size={11} />
          Changes
        </span>
        <span className="text-[9px] text-[var(--text-subtle)]">
          {changes.length === 0 ? "Nothing staged" : `${changes.length} waiting`}
        </span>
      </div>

      {changes.length === 0 ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
          <ListChecks size={18} className="text-[var(--text-subtle)]" />
          <p className="max-w-64 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Nothing is staged. Editing a cell in the Explorer puts the change here, and
            nothing is written until you apply it.
          </p>
          {lastCommit && (
            <p
              role="status"
              className="flex max-w-64 items-start gap-1 text-[10px] leading-relaxed text-[var(--accent)]"
            >
              <Check size={10} className="mt-0.5 shrink-0" />
              Applied {lastCommit.applied} {lastCommit.applied === 1 ? "change" : "changes"} to the
              demo rows. Nothing was sent to a database — the replica has none.
            </p>
          )}
          <button
            type="button"
            onClick={() => onSelectStop("explorer")}
            className="rounded border border-[var(--border)] px-2 py-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            Go to the Explorer
          </button>
        </div>
      ) : (
        <>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {changes.map((change) => (
              <li
                key={change.id}
                className="rounded border border-[var(--border)] bg-[var(--surface)] p-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[9px] text-[var(--text-muted)]">
                    {change.table}.{change.column} · id {change.rowKey}
                  </span>
                  <button
                    type="button"
                    aria-label={`Revert ${change.table}.${change.column} on row ${change.rowKey}`}
                    onClick={() => workspace.revertChange(change.id)}
                    className="shrink-0 rounded px-1 text-[9px] text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    Revert
                  </button>
                </div>
                {/* Labelled, not just coloured: the stored and the pending value
                    have to be distinguishable without seeing the strikethrough. */}
                <p className="mt-0.5 flex items-baseline gap-1.5 text-[10px]">
                  <span className="w-6 shrink-0 text-[9px] uppercase text-[var(--text-subtle)]">
                    was
                  </span>
                  <span className="truncate text-[var(--text-subtle)] line-through">
                    {String(change.previous)}
                  </span>
                </p>
                <p className="flex items-baseline gap-1.5 text-[10px]">
                  <span className="w-6 shrink-0 text-[9px] uppercase text-[var(--text-subtle)]">
                    now
                  </span>
                  <span className="truncate text-[var(--text)]">{change.next}</span>
                </p>
              </li>
            ))}
          </ul>
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border)] px-3 py-2">
            <span className="truncate text-[9px] text-[var(--text-subtle)]">
              Staged only · no database is contacted
            </span>
            <button
              type="button"
              onClick={workspace.applyChanges}
              className="rounded bg-[var(--accent)] px-2 py-1 text-[10px] font-medium text-[var(--bg)] hover:opacity-90"
            >
              Apply {changes.length} {noun}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
