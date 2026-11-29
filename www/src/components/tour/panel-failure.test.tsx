// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland from "./TourIsland";
import { waitForPanelToLoad } from "./panelLoad";
import { stopById } from "./stops";

/**
 * A chunk that does not arrive costs its own stop, not the next one.
 *
 * `hero/panels/PanelSlot.tsx` owns the failure (a boundary, a message, a retry),
 * and `hero/ReplicaWindow.tsx` keys the slot by panel — `key={stop.panel}` — so
 * walking away from a failed stop starts a *new* pending/failure state for the
 * panel the visitor walked to. This file is where that key is judged, at the
 * level a visitor experiences it: the same island, the same stop picker, one
 * chunk blocked.
 *
 * The blocked chunk is the real `ExplorerPanel` module. `PanelSlot.test.tsx`
 * proves the seam in isolation; this file proves the tour's own wiring, so the
 * registry, the stop list, the rail and the stop picker are all the shipped ones.
 */
afterEach(cleanup);

/**
 * The Explorer panel's chunk, as the browser would fail to fetch it.
 *
 * A dynamic `import()` of a module whose factory throws rejects, which is what a
 * 404, an offline network or a stale HTML document pointing at a replaced chunk
 * all look like to `React.lazy`. Every other panel is untouched and loads
 * normally.
 */
vi.mock("../hero/panels/ExplorerPanel", () => {
  throw new Error("the Explorer chunk could not be fetched (503)");
});

const goToStop = async (label: string) => {
  fireEvent.click(within(screen.getByRole("navigation", { name: "Guided tour" })).getByRole("button", { name: label }));
  await waitForPanelToLoad();
};

/** React reports a caught render error through `console.error`; expected here. */
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("a stop whose chunk fails", () => {
  it("shows the failure with a retry, and does not follow the visitor to the next stop", async () => {
    const spy = quiet();
    try {
      render(<TourIsland />);
      await goToStop("Explorer");

      const failure = await screen.findByText(/explorer panel could not be loaded/i);
      expect(failure.closest("[data-panel-failed]")).toBeTruthy();

      // Walk on. The failure belongs to the Explorer panel, so the Query editor
      // renders — a slot that shared one boundary across stops would show
      // "The Query editor panel could not be loaded." here instead.
      await goToStop("Query editor");
      expect(screen.getByRole("region", { name: "Query editor panel" })).toBeTruthy();
      expect(screen.queryByText(/could not be loaded/i)).toBeNull();

      // And back: the stop that failed still reports its own failure, with a way
      // out, rather than pretending the panel is there.
      await goToStop("Explorer");
      const again = await screen.findByText(/explorer panel could not be loaded/i);
      expect(again.closest("[data-panel-failed]")).toBeTruthy();
      expect(screen.getByRole("button", { name: /try again/i })).toBeTruthy();
      // The rest of the island is still usable around it.
      expect(screen.getByRole("navigation", { name: "Guided tour" })).toBeTruthy();
      expect(screen.getByText(stopById("explorer").caption)).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });
});
