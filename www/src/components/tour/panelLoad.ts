import { act } from "@testing-library/react";
import { vi } from "vitest";

/**
 * Wait for the current stop's panel to arrive and render.
 *
 * Every stop after the first is fetched on first display (`panels/PanelSlot.tsx`),
 * so on the line after the click that selects such a stop the panel is not in the
 * DOM — the seam's `data-panel-pending` status is. This is the test-side half of
 * that seam: it waits exactly the way the browser does, for the pending state to
 * go away, and it never reaches into React internals (no module mocking, no
 * importing the chunk by hand).
 *
 * The wait has to yield a real event-loop turn, not just a microtask: the first
 * time a panel is reached its module still has to be read and transformed, which
 * Vite settles over a few turns. A suite that installs fake timers
 * (`QueryStop.test.tsx` does, for the replica's answer delay) advances its own
 * clock instead, so the same wait works in both.
 */
export async function waitForPanelToLoad(): Promise<void> {
  const pending = () => document.querySelector("[data-panel-pending]") !== null;

  for (let tick = 0; tick < 500; tick += 1) {
    if (!pending()) return;
    if (vi.isFakeTimers()) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
    } else {
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
      });
    }
  }

  if (pending()) {
    throw new Error(
      "a deferred panel chunk never arrived: the stop's panel is still showing its pending state",
    );
  }
}
