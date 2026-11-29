// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland from "./TourIsland";
import { waitForPanelToLoad } from "./panelLoad";
import { REPLICA_NAV, TOUR_STOPS, stopById } from "./stops";
import { RAIL_ITEMS } from "../hero/ReplicaRail";
import type { TourStop } from "./types";

/**
 * The replica's rail is the application's `DbViewerSidebar`, and only that.
 *
 * Two corrections are held here, both from the maintainer:
 *
 * 1. **Home has no rail.** In the application `App.tsx` renders `HomeScreen` as a
 *    whole screen — search, saved connections, folders, cards — and the rail is
 *    part of the *DB viewer* only. So the replica draws the rail on every stop
 *    except Home, where the Home panel takes the window's full width.
 * 2. **The rail is the app's rail**, not the tour's stop list: Explorer, Queries,
 *    Schema Visualizer, Objects and Tools on top, Home at the bottom, exactly the
 *    items and order `DbViewerSidebar` renders — icon-only, the label as the
 *    accessible name and tooltip.
 *
 * Settings is the one item the app has and the replica does not: the replica has
 * no Settings screen, and a rail button that opens nothing is the inert control
 * `TourIsland.test.tsx` exists to fail. The Changes queue is not a rail item in
 * the app either — the tab bar reaches it — so it stays off the rail here.
 */
afterEach(cleanup);

const rail = () => screen.getByRole("navigation", { name: "Demo replica navigation" });
const queriedRail = () => screen.queryByRole("navigation", { name: "Demo replica navigation" });
const tourNav = () => screen.getByRole("navigation", { name: "Guided tour" });

const panelOf = (stop: TourStop) => screen.getByRole("region", { name: `${stop.label} panel` });

/** Walk to a stop the way a visitor does, through the tour's own picker. */
const goToStop = async (id: Parameters<typeof stopById>[0]) => {
  const stop = stopById(id);
  if (stop.id !== TOUR_STOPS[0]?.id) {
    fireEvent.click(within(tourNav()).getByRole("button", { name: stop.label }));
    await waitForPanelToLoad();
  }
  return stop;
};

/** The rail's items, in the order they are drawn: aria-labels, top to bottom. */
const railLabels = () =>
  within(rail())
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label"));

describe("the rail belongs to the DB viewer, so Home does not have one", () => {
  it("draws no rail on the Home stop, which takes the whole window", async () => {
    render(<TourIsland />);
    const home = await goToStop("home");

    expect(panelOf(home)).toBeTruthy();
    expect(queriedRail(), "the replica draws a navigation rail on Home").toBeNull();
  });

  for (const stop of TOUR_STOPS.filter((candidate) => candidate.id !== "home")) {
    it(`draws the app's rail on "${stop.label}"`, async () => {
      render(<TourIsland />);
      await goToStop(stop.id);

      expect(panelOf(stop)).toBeTruthy();
      expect(rail(), `the "${stop.label}" stop renders no rail`).toBeTruthy();
    });
  }

  it("returns to a rail-less Home when Home is pressed on the rail", async () => {
    render(<TourIsland />);
    await goToStop("explorer");

    fireEvent.click(within(rail()).getByRole("button", { name: "Home" }));
    await waitForPanelToLoad();

    expect(panelOf(stopById("home"))).toBeTruthy();
    expect(queriedRail(), "Home kept the DB viewer's rail").toBeNull();
  });
});

describe("the rail is the application's rail", () => {
  it("offers the app's items, in the app's order, with Home at the bottom", async () => {
    render(<TourIsland />);
    await goToStop("explorer");

    expect(railLabels()).toEqual([
      "Explorer",
      "Queries",
      "Schema Visualizer",
      "Objects",
      "Tools",
      "Home",
    ]);
  });

  it("omits Settings, which the replica has no screen for", async () => {
    render(<TourIsland />);
    await goToStop("explorer");

    expect(within(rail()).queryByRole("button", { name: "Settings" })).toBeNull();
  });

  it("keeps the changes queue off the rail, because the tab bar reaches it", async () => {
    render(<TourIsland />);
    await goToStop("explorer");

    expect(within(rail()).queryByRole("button", { name: /changes/i })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Open the changes queue" }),
      "the tab bar no longer offers the changes queue",
    ).toBeTruthy();
  });

  it("draws the same destinations the stop list puts on the rail, and no others", () => {
    expect(RAIL_ITEMS.map((item) => item.id).sort()).toEqual([...REPLICA_NAV].sort());
  });
});

describe("a rail item is a control, not decoration", () => {
  it("marks the stop you are on with aria-current, and only that one", async () => {
    render(<TourIsland />);
    await goToStop("explorer");

    const current = within(rail())
      .getAllByRole("button")
      .filter((button) => button.hasAttribute("aria-current"));
    expect(current.map((button) => button.getAttribute("aria-label"))).toEqual(["Explorer"]);
    expect(current[0]?.getAttribute("aria-current")).toBe("page");
  });

  it("switches the stop when pressed, and moves aria-current with it", async () => {
    render(<TourIsland />);
    await goToStop("explorer");

    fireEvent.click(within(rail()).getByRole("button", { name: "Objects" }));
    await waitForPanelToLoad();

    expect(panelOf(stopById("objects"))).toBeTruthy();
    expect(
      within(rail()).getByRole("button", { name: "Objects" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(
      within(rail()).getByRole("button", { name: "Explorer" }).hasAttribute("aria-current"),
    ).toBe(false);
  });

  it("is keyboard reachable: every item is a real button in the tab order", async () => {
    render(<TourIsland />);
    await goToStop("explorer");

    for (const button of within(rail()).getAllByRole("button")) {
      expect(button.tagName).toBe("BUTTON");
      expect(button.getAttribute("type")).toBe("button");
      expect(button.hasAttribute("disabled")).toBe(false);
      expect(button.getAttribute("tabindex")).not.toBe("-1");
    }
  });
});
