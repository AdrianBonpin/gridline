import { describe, expect, it } from "vitest";
import { REPLICA_NAV, TOUR_STOPS, railStopsOf } from "./stops";
import type { TourStop } from "./types";

/**
 * The stop list is the tour's one source, and the replica's rail is part of the
 * tour: it must be read off the same data.
 *
 * The rail used to be a second hand-maintained `StopId[]` beside `TOUR_STOPS`,
 * which meant a stop could be dropped from the tour and still be a rail
 * destination — a runtime `stopById` throw in the tour and roughly twenty-five
 * failing tests, none of them pointing at the rail. `rail: boolean` on a stop and
 * `REPLICA_NAV = railStopsOf(TOUR_STOPS)` make that impossible: removing a stop
 * removes its rail button with it.
 */
describe("the replica's rail is derived from the stop list", () => {
  it("has a rail destination for the flagged stops, in the tour's order", () => {
    expect(REPLICA_NAV).toEqual(TOUR_STOPS.filter((stop) => stop.rail).map((stop) => stop.id));
    expect(REPLICA_NAV.length, "the rail offers no destination").toBeGreaterThan(1);
  });

  it("derives the rail from whatever stop list it is given, so the two cannot drift", () => {
    // The property the old second array could not hold: a stop the tour does not
    // have is not a rail destination, however the list is changed.
    const withoutExplorer = TOUR_STOPS.filter((stop) => stop.id !== "explorer");
    expect(railStopsOf(withoutExplorer)).not.toContain("explorer");
    expect(railStopsOf(withoutExplorer)).toEqual(
      REPLICA_NAV.filter((id) => id !== "explorer"),
    );

    const reordered = [...TOUR_STOPS].reverse();
    expect(railStopsOf(reordered)).toEqual([...REPLICA_NAV].reverse());

    expect(railStopsOf([])).toEqual([]);
  });

  it("keeps the changes queue off the rail, because the tab bar reaches it", () => {
    // In the application the queue is a popover on the tab bar, not a rail
    // destination; the tour matches that, and the flag says so in the data.
    expect(REPLICA_NAV).not.toContain("changes");
    expect(TOUR_STOPS.find((stop) => stop.id === "changes")?.rail).toBe(false);
  });

  it("makes every stop state whether the rail offers it", () => {
    // A new stop has to answer the question, which is what keeps the rail a
    // property of the stop rather than a list somebody remembers to edit.
    for (const stop of TOUR_STOPS) {
      expect(typeof stop.rail, `stop ${stop.id} does not say whether the rail offers it`).toBe(
        "boolean",
      );
    }
  });

  it("names a stop for every rail destination", () => {
    // The rail renders `stopById(id)`, so a rail id with no stop throws at render
    // time; deriving the rail from the stops is what makes this unfalsifiable.
    const ids = new Set(TOUR_STOPS.map((stop: TourStop) => stop.id));
    for (const id of REPLICA_NAV) {
      expect(ids.has(id), `the rail offers "${id}", which is not a stop`).toBe(true);
    }
  });
});
