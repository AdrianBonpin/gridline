// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland from "../tour/TourIsland";
import { waitForPanelToLoad } from "../tour/panelLoad";
import { REPLICA_NAV, stopById } from "../tour/stops";
import type { StopId } from "../tour/types";

/**
 * The replica at a phone width: **nothing is clipped and nothing is sliced.**
 *
 * At 390 a visitor got a 342×384 window holding a desktop application's chrome,
 * and 130 of its descendants rendered outside the box: fixed 200px grid columns no
 * stylesheet could shrink, a 280px sidebar, a panel whose scroll region was pushed
 * past the frame's edge. The fixes are layout rules, and layout rules are what a
 * unit test cannot see — jsdom does not lay out, so **the geometry is measured in a
 * browser** (Chrome 148, 390×844: zero descendants outside their container on every
 * tour stop apart from React Flow's pannable diagram, and zero in the Features and
 * timeline copies). What this file can hold, and does, is the structure those
 * measurements rest on:
 *
 * 1. **A column's width is a breakpoint choice, not a constant.** The cells used to
 *    carry `style="width:200px; min-width:200px"` — unreachable by any stylesheet,
 *    unshrinkable by any parent. They carry classes now, with a narrow step
 *    (`max-md:w-32`) beside the desktop one (`md:w-[12.5rem]`).
 * 2. **The window's shape is a ratio *floor*.** 16:9 of the window's own width
 *    (`min-h-[calc(100cqw*9/16)]`) with a content-driven height, and a phone floor
 *    (`max-md:min-h-[34rem]`) because 16:9 of 342px is 192px and holds nothing.
 * 3. **The rail turns on its side** rather than taking a sixth of the width the
 *    panel has, and keeps every destination the tour offers.
 * The two grid modes (the live replica's fading scroller, and the served copies'
 * fit-to-width rule, because `inert` takes no pointer input) are read out of the
 * emitted stylesheet in `src/lib/mobile-replica.test.ts`, which judges the built
 * artifact under the node environment this file cannot use.
 */
afterEach(cleanup);

const windowEl = (): HTMLElement => {
  const element = document.querySelector<HTMLElement>("[data-replica-window]");
  if (!element) throw new Error("the tour rendered no replica window");
  return element;
};

const tokens = (element: Element): string[] =>
  (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

const tourNav = () => screen.getByRole("navigation", { name: "Guided tour" });

const goToStop = async (id: StopId) => {
  const stop = stopById(id);
  fireEvent.click(within(tourNav()).getByRole("button", { name: stop.label }));
  await waitForPanelToLoad();
};

describe("the replica's shape at a phone width", () => {
  it("keeps the ratio for a desktop window and a floor for a phone", () => {
    render(<TourIsland />);
    const shape = tokens(windowEl());
    expect(shape, "the window lost its 16:9 floor").toContain("min-h-[calc(100cqw*9/16)]");
    // A floor, not a ratio, below `md`: the same taller ratio would make a 767px
    // window ~900px tall and jump at the breakpoint.
    expect(shape.some((token) => token.startsWith("max-md:min-h-[")), "no phone height floor").toBe(true);
  });

  it("lays the rail across the top below md and keeps its column above it", async () => {
    render(<TourIsland />);
    await goToStop("explorer");
    const rail = screen.getByRole("navigation", { name: "Demo replica navigation" });
    const layout = tokens(rail);
    expect(layout, "the rail is not a row on a phone").toContain("flex-row");
    expect(layout, "the rail is no longer the app's column above md").toContain("md:flex-col");
    // Every stop the rail offers is still a control; the layout change dropped none.
    const labels = within(rail).getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(labels.length, "the rail lost a destination").toBe(REPLICA_NAV.length);
    expect(new Set(labels).size, "two rail buttons share a name").toBe(labels.length);
    expect(labels.every((label) => Boolean(label))).toBe(true);
  });

  it("gives the grid a narrow column step and no inline pixel widths", async () => {
    render(<TourIsland />);
    await goToStop("explorer");

    const headers = document.querySelectorAll<HTMLElement>('[data-replica-window] [role="columnheader"]');
    expect(headers.length, "the explorer grid rendered no column headers").toBeGreaterThan(0);
    const header = tokens(headers[0]);
    expect(header, "the grid has no narrow column step").toContain("max-md:w-32");
    expect(header, "the grid has no desktop column step").toContain("md:w-[12.5rem]");
    expect(header, "the grid column shrank to nothing").toContain("shrink-0");

    // The defect this replaces: an inline width/min-width on a cell, which no
    // breakpoint can override and no narrow parent can shrink.
    const inlineWidths = [...document.querySelectorAll<HTMLElement>("[data-replica-window] [role='row'] *")]
      .map((element) => element.getAttribute("style") ?? "")
      .filter((style) => /(?:^|;)\s*(?:min-)?width:\s*\d+px/.test(style));
    expect(inlineWidths, `a replica cell declares its own pixel width again`).toEqual([]);
  });
});
