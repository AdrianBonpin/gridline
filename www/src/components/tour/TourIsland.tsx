import { useState } from "react";
import ReplicaWindow from "../hero/ReplicaWindow";
import { TOUR_STOPS, nextStopOf, previousStopOf, stopById, stopIndex } from "./stops";
import { useWorkspace } from "./workspace";
import type { StopId } from "./types";

/**
 * The Guided Tour.
 *
 * One React island owns the whole demonstration. This module is the tour's own
 * chrome — the stop picker, the caption of the stop you are on, and the scripted
 * next step — and it is deliberately the only place that knows what a stop is:
 * the replica window renders whatever panel the current stop names, through the
 * panel registry. Adding, removing or reordering a stop is an edit to
 * `TOUR_STOPS`; nothing here is written per stop.
 *
 * The visitor is never forced along the script. The rail inside the replica, the
 * tab bar, the tree and every panel control all work, and using any of them only
 * moves the stop when it genuinely changes which panel is shown (opening a
 * connection, or the tab bar's Changes control).
 */
export default function TourIsland() {
  const first = TOUR_STOPS[0];
  const [stopId, setStopId] = useState<StopId>(first.id);
  const workspace = useWorkspace();

  const stop = stopById(stopId);
  const next = nextStopOf(stopId);
  const previous = previousStopOf(stopId);
  const position = stopIndex(stopId) + 1;

  const goToStop = (id: StopId) => {
    setStopId(id);
    // The query stop is the editor, so arriving there with a table tab in front
    // of the workspace would describe a panel the visitor cannot see.
    if (id === "query") workspace.focusQuery();
  };

  return (
    <div className="text-left">
      <ReplicaWindow stopId={stopId} workspace={workspace} onSelectStop={goToStop} />

      <div className="mt-6 flex flex-col gap-4">
        <nav aria-label="Guided tour" className="flex flex-wrap items-center gap-2">
          {TOUR_STOPS.map((candidate, index) => {
            const active = candidate.id === stopId;
            return (
              <button
                key={candidate.id}
                type="button"
                aria-current={active ? "step" : undefined}
                onClick={() => goToStop(candidate.id)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs transition-colors ${
                  active
                    ? "border-[var(--accent)] text-[var(--accent)]"
                    : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <span aria-hidden="true" className="font-mono">
                  {index + 1}
                </span>
                {candidate.label}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
          <p aria-live="polite" className="text-sm text-[var(--text-muted)]">
            <span className="font-mono text-xs text-[var(--accent)]">
              Stop {position} of {TOUR_STOPS.length}
            </span>
            <span aria-hidden="true" className="mx-2 text-[var(--text-subtle)]">
              ·
            </span>
            {stop.caption}
          </p>

          <div className="flex shrink-0 items-center gap-3">
            {previous && (
              <button
                type="button"
                onClick={() => goToStop(previous.id)}
                className="ghost-btn"
              >
                Previous stop
              </button>
            )}
            {next && (
              <button
                type="button"
                onClick={() => goToStop(next.id)}
                className="ghost-btn border-[var(--accent)] text-[var(--accent)]"
              >
                Next: {next.label}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
