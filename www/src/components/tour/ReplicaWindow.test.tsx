// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland from "./TourIsland";
import { waitForPanelToLoad } from "./panelLoad";
import { stopById } from "./stops";
import type { StopId } from "./types";

/**
 * The replica window is a 16:9 box, and the page's tour chrome sits outside it.
 *
 * The shape is the maintainer's second correction on this pass: the window used a
 * fixed pixel height (`h-96`, then `md:h-120`), which is not the shape of any
 * window the application ships. It is now a ratio, driven by the width the
 * section already gives it, so the replica is a 16:9 screen wherever the replica
 * *is* a desktop window (from `md` up).
 *
 * jsdom does not lay out, so this file cannot measure pixels — it holds the
 * structure that makes the measurement true in a browser: the ratio lives on the
 * box itself, no fixed height survives, the box's height is its own (so it
 * reserves space from CSS alone and cannot shift), and the scrolling inside it is
 * *inside* it. The rendered ratio is measured in a real browser and reported on
 * the ticket.
 */
afterEach(cleanup);

const windowEl = () => {
  const element = document.querySelector<HTMLElement>("[data-replica-window]");
  if (!element) throw new Error("the tour rendered no replica window");
  return element;
};

const tokens = (element: Element) => (element.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

const tourNav = () => screen.getByRole("navigation", { name: "Guided tour" });

const goToStop = async (id: StopId) => {
  const stop = stopById(id);
  fireEvent.click(within(tourNav()).getByRole("button", { name: stop.label }));
  await waitForPanelToLoad();
  return stop;
};

/** Every ancestor of an element, up to (and excluding) the replica window. */
function ancestorsInsideWindow(element: Element): Element[] {
  const box = windowEl();
  const chain: Element[] = [];
  for (let parent = element.parentElement; parent && parent !== box; parent = parent.parentElement) {
    chain.push(parent);
  }
  expect(chain, "the panel is not inside the replica window").not.toHaveLength(0);
  return chain;
}

describe("the replica window's shape is a ratio floor, not a height", () => {
  it("is at least 16:9, with the phone floor as its other minimum", () => {
    render(<TourIsland />);
    const box = windowEl();
    const classTokens = tokens(box);

    // **The ratio is a floor.** `min-height: 9/16 of the window's own width`,
    // measured against the container `TourIsland` wraps the window in. A window
    // pinned to the ratio clips whatever a panel holds past it — at a 768px
    // viewport the ratio is 405px and the Home screen needs 539px — so the height
    // is content-driven and the ratio holds it up: every stop at a 1440px viewport
    // is still exactly 648 × 1152, the picture it always was.
    expect(classTokens, "the replica window has no 16:9 floor").toContain(
      "min-h-[calc(100cqw*9/16)]",
    );
    expect(classTokens, "the window kept a fixed 16:9 height instead of a floor").not.toContain(
      "aspect-[16/9]",
    );

    // The phone's own floor, stated: 16:9 of 342px is 192px, which shows no data at
    // all. The ratio governs everywhere the width gives at least 544px of height by
    // itself, and a floor cannot jump at a breakpoint the way a second ratio would
    // (a portrait ratio at 767px wide would be ~900px tall).
    expect(classTokens, "the compact window has no usable height floor").toContain(
      "max-md:min-h-[34rem]",
    );

    // A box that also carried a height would not be a floor.
    const fixedHeights = classTokens.filter((token) => /^(?:[a-z-]+:)?h-\d/.test(token));
    expect(fixedHeights, `the replica window still sets a pixel height: ${fixedHeights}`).toEqual([]);
  });
  it("keeps the title bar and the panel inside the one ratio box", () => {
    render(<TourIsland />);
    const box = windowEl();

    expect(within(box).getByRole("region", { name: "Home panel" })).toBeTruthy();
    expect(
      tokens(box),
      "the box does not clip what its panels scroll, so content can grow it",
    ).toContain("overflow-hidden");
    // The box is a column: title bar, then the row that holds the rail and panel.
    expect(tokens(box)).toContain("flex-col");
  });

  it("puts the tour chrome outside the box, so a ratio cannot clip it", async () => {
    render(<TourIsland />);
    const stop = await goToStop("explorer");
    const box = windowEl();

    expect(box.contains(tourNav()), "the stop picker is inside the replica window").toBe(false);
    expect(
      box.textContent ?? "",
      "the current stop's caption is inside the replica window",
    ).not.toContain(stop.caption);
    expect(
      screen.getByText(stop.caption),
      "the caption is not rendered outside the box",
    ).toBeTruthy();
  });
});

describe("panels scroll inside the ratio box, they do not overflow it", () => {
  it("Home's scroll container is a descendant of the box, constrained all the way up", () => {
    render(<TourIsland />);
    const box = windowEl();
    const panel = within(box).getByRole("region", { name: "Home panel" });

    const scroller = panel.querySelector<HTMLElement>(".overflow-y-auto");
    expect(scroller, "Home's panel has no scroll container of its own").toBeTruthy();
    expect(box.contains(scroller), "Home's scroller is outside the replica window").toBe(true);

    // Each link in the chain has to be allowed to shrink, or a tall panel pushes
    // the box past its ratio instead of scrolling inside it.
    for (const ancestor of ancestorsInsideWindow(panel)) {
      expect(
        tokens(ancestor),
        "a box between the panel and the window cannot shrink, so the panel stretches the window",
      ).toContain("min-h-0");
    }
  });

  it("a DB-viewer stop keeps its scrolling inside the box, with the rail inside it too", async () => {
    render(<TourIsland />);
    const stop = await goToStop("explorer");
    const box = windowEl();

    const rail = within(box).getByRole("navigation", { name: "Demo replica navigation" });
    expect(rail, "the rail is not inside the replica window").toBeTruthy();
    // The rail spans the box's height: it is a stretched child of the row that
    // fills the box, not a strip with its own height beside the panel. Below `md`
    // it is the same rail laid across the top instead — the column is the app's
    // desktop shape, which is what this asserts, and `replica-narrow.test.tsx`
    // holds the phone one.
    expect(tokens(rail), "the rail does not take the box's height above md").toContain("md:flex-col");
    const row = rail.parentElement;
    expect(row, "the rail is not inside the window's content row").toBeTruthy();
    expect(tokens(row as HTMLElement), "the window's content row does not fill the box").toContain(
      "flex-1",
    );
    expect(tokens(row as HTMLElement), "the content row cannot shrink inside the box").toContain(
      "min-h-0",
    );

    const panel = within(box).getByRole("region", { name: `${stop.label} panel` });
    expect(
      panel.querySelector<HTMLElement>(".overflow-y-auto"),
      "the explorer's tree has no scroll container of its own",
    ).toBeTruthy();
    // The panel's own frame may scroll internally however it likes; what the
    // ratio box owns is that every box between the panel and the window can
    // shrink, so a tall panel scrolls inside the window instead of growing it.
    for (const ancestor of ancestorsInsideWindow(panel)) {
      expect(tokens(ancestor), `a box above the panel cannot shrink: ${tokens(ancestor)}`).toContain(
        "min-h-0",
      );
    }
  });

  it("draws no rail on Home, so the Home panel takes the box's full width", () => {
    render(<TourIsland />);
    const box = windowEl();

    expect(
      document.querySelector('[aria-label="Demo replica navigation"]'),
      "Home kept a rail",
    ).toBeNull();
    const panel = within(box).getByRole("region", { name: "Home panel" });
    // The panel's wrapper is the row's only child on Home, so nothing shares the
    // width with it.
    const row = panel.parentElement?.parentElement;
    expect(row?.children ?? [], "Home's row has more than one child").toHaveLength(1);
  });
});
