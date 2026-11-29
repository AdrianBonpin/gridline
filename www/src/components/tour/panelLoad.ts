import { act } from "@testing-library/react";
import { vi } from "vitest";
import { PANELS } from "../hero/panels";
import { TOUR_STOPS } from "./stops";

/**
 * Wait for the current stop's panel to arrive and render.
 *
 * Every stop after the first is fetched on first display (`panels/PanelSlot.tsx`),
 * so on the line after the click that selects such a stop the panel is not in the
 * DOM — the seam's `data-panel-pending` status is. This is the test-side half of
 * that seam: it waits for the pending state to go away, and it never reaches into
 * React internals or imports a chunk by hand — the chunk it awaits is the one the
 * shipped registry names.
 *
 * **The wait has to spend real time, not turns.** A cold panel chunk is a module
 * read, a transform and an import — real work whose duration belongs to the
 * machine, not to the number of loop iterations a test grants itself. The loop's
 * turn therefore has to be a real event-loop turn: through the `setTimeout`
 * captured below, before any suite could install fake timers, so it is a real
 * timer whether or not the suite faked the globals. This is the whole of the fix
 * for a wait that used to pass only on a warm, idle machine: under fake timers it
 * advanced the fake clock by 0 ms per turn, and those turns are microtask hops —
 * 500 of them took ~33 ms of real time on the machine this was measured on, so a
 * cold transform that needed ~200 ms could not be observed inside them. A real
 * 0 ms timeout turn is the shortest turn that costs time (~1 ms), and the same
 * cold panel then arrived in ~15 turns. `setImmediate` is *not* a substitute,
 * even though it is unfaked here: it costs no time at all (measured: ~257 turns,
 * no better than the fake clock), so it cannot buy a chunk the time it needs.
 *
 * A suite that installed fake timers still gets its fake clock advanced by the
 * due-now amount, because the panel's own pending state may be waiting on a
 * timer the suite owns — the earlier loop only did this, so dropping it would
 * take away something the panels could rely on. The real turn follows it, and it
 * is the one the chunk arrives during.
 *
 * The turn bound is unchanged and is not a load budget: it guards the commit
 * after the chunk is in hand, which takes a handful of turns.
 */
const PANEL_LOAD_TURNS = 500;

/**
 * The runtime's own zero-delay timer, captured at module load.
 *
 * The helper is imported before a suite's `beforeEach` installs fake timers, so
 * this is the real function; a fake clock replaces the global, not this
 * reference.
 */
const realSetTimeout = globalThis.setTimeout.bind(globalThis) as (callback: () => void) => unknown;

function realEventLoopTurn(): Promise<void> {
  return new Promise((resolve) => {
    realSetTimeout(resolve, 0);
  });
}

/** The chunk the seam says is still in flight, as the panel's own loader. */
function pendingPanelSource(): (typeof PANELS)[keyof typeof PANELS] | null {
  const pending = document.querySelector<HTMLElement>("[data-panel-pending]");
  const label = pending?.dataset.panelPending;
  if (!label) return null;
  const stop = TOUR_STOPS.find((candidate) => candidate.label === label);
  if (!stop) return null;
  return PANELS[stop.panel];
}

export async function waitForPanelToLoad(): Promise<void> {
  const isPending = () => document.querySelector("[data-panel-pending]") !== null;

  // Hand the loader its own chance first: the pending status names the stop, the
  // registry names the chunk, so this awaits the very promise the fetch is
  // behind. React still has to retry the suspended render afterwards, which is
  // what the loop below is for. A loader that rejects is not this wait's to
  // report — the boundary owns that (`panel-failure.test.tsx`) — so the
  // rejection is let through and the loop observes whatever renders.
  const source = pendingPanelSource();
  if (source?.kind === "deferred") {
    await act(async () => {
      await source.load().catch(() => undefined);
    });
  }

  for (let turn = 0; turn < PANEL_LOAD_TURNS && isPending(); turn += 1) {
    await act(async () => {
      if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
      await realEventLoopTurn();
    });
  }

  if (isPending()) {
    throw new Error(
      "a deferred panel chunk never arrived: the stop's panel is still showing its pending state",
    );
  }
}
