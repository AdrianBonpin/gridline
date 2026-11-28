import { Check, ListChecks } from "lucide-react";
import type { PanelProps } from "../../tour/types";

/**
 * Changes: the queue an edit waits in, and the one control that writes it.
 *
 * This is the panel that makes the "nothing is written by accident" claim
 * visible, so it has to be the real thing even before ticket 11 refines the
 * editors around it: an edit staged in the Explorer appears here with its old
 * and new value, can be reverted individually, and is only written when the
 * visitor applies the queue. Applying reports what it did.
 *
 * Ticket 11 adds the rest of the application's semantics — the Visual/SQL
 * toggle, per-change validation, and the commit rules for schema changes.
 */

export default function ChangesPanel({ workspace, onSelectStop }: PanelProps) {
  const { changes, lastCommit } = workspace;
  const noun = changes.length === 1 ? "change" : "changes";

  return (
    <section
      role="region"
      aria-label="Changes panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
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
            <p className="flex items-center gap-1 text-[10px] text-[var(--accent)]">
              <Check size={10} />
              Applied {lastCommit.applied} {lastCommit.applied === 1 ? "change" : "changes"} to the
              demo database.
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
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                  <span className="truncate text-[var(--text-subtle)] line-through">
                    {String(change.previous)}
                  </span>
                  <span className="text-[var(--text-subtle)]">→</span>
                  <span className="truncate text-[var(--text)]">{change.next}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border)] px-3 py-2">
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
