// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland, { STOP_DWELL_MS } from "./TourIsland";
import { waitForPanelToLoad } from "./panelLoad";
import { TOUR_STOPS } from "./stops";
import type { TourStop } from "./types";

/**
 * The Guided Tour's own timing: it walks forward by itself, and it stops the
 * moment the visitor takes over.
 *
 * This is the half of the tour that no click can check. The behaviour is a
 * dwell — a stop stays up for `STOP_DWELL_MS`, then the next one replaces it —
 * so the suite owns the clock (fake timers) rather than sleeping through eight
 * real seconds per assertion.
 *
 * **The dwell is the only fake thing.** Every stop after the first has its panel
 * fetched on first display, and that chunk is a real module read whose duration
 * belongs to the machine, not to the number of loop turns a test grants itself.
 * `panelLoad.ts` is the one helper that waits for it, on real event-loop turns,
 * and it is reused here rather than re-invented: the flake it was written for was
 * a wait loop that advanced a *fake* clock by 0 ms per turn and so cost no real
 * time at all.
 *
 * **Interaction is dispatched as interaction.** A click is not the only thing a
 * visitor does, and the tour has to stand still for all of it — a press, a
 * keystroke, a scroll. So the tests fire the event a browser fires
 * (`pointerDown`, `keyDown`, `wheel`) at the panel, where a real one comes from,
 * instead of calling the handler.
 */
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * The answer the stubbed `matchMedia` gives.
 *
 * jsdom implements no `matchMedia` at all (the property exists and reads
 * `undefined`), so the suite installs one per test — *before* the first render,
 * because the tour reads the visitor's motion setting when it mounts. The answer
 * is a flag rather than a fresh stub per test, since replacing the property is
 * the only way to change it: jsdom's own accessor pair keeps whatever was last
 * assigned to it, so un-assigning is not a restore.
 */
let systemPrefersReducedMotion = false;

function stubMatchMedia(): void {
  window.matchMedia = ((query: string) => ({
    matches: systemPrefersReducedMotion && query === REDUCED_MOTION,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  systemPrefersReducedMotion = false;
  stubMatchMedia();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const tourNav = () => screen.getByRole("navigation", { name: "Guided tour" });
const dotFor = (stop: TourStop) => within(tourNav()).getByRole("button", { name: stop.label });
const currentDot = () =>
  within(tourNav())
    .getAllByRole("button")
    .find((candidate) => candidate.getAttribute("aria-current") === "step");
const panelOf = (stop: TourStop) => screen.getByRole("region", { name: `${stop.label} panel` });

const stopAt = (index: number): TourStop => {
  const stop = TOUR_STOPS[index];
  if (!stop) throw new Error(`there is no tour stop at index ${index}`);
  return stop;
};

const LAST = TOUR_STOPS[TOUR_STOPS.length - 1];

/** Let the dwell elapse, then wait for whatever panel the new stop shows. */
async function dwell(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(STOP_DWELL_MS);
  });
  await waitForPanelToLoad();
}

const tourIsOn = (stop: TourStop) => {
  expect(panelOf(stop), `the tour is not on the "${stop.label}" stop`).toBeTruthy();
  expect(screen.getByText(stop.caption)).toBeTruthy();
  expect(currentDot()?.getAttribute("aria-label")).toBe(stop.label);
};

describe("the tour walks itself forward", () => {
  it("stays on the first stop for the whole dwell, then moves on", async () => {
    render(<TourIsland />);
    tourIsOn(stopAt(0));

    // Not before its time: a stop that swapped early would be a slideshow.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STOP_DWELL_MS - 1);
    });
    tourIsOn(stopAt(0));

    await dwell();
    tourIsOn(stopAt(1));
  });

  it("keeps going, stop after stop, with the visitor doing nothing", async () => {
    render(<TourIsland />);
    for (const stop of TOUR_STOPS.slice(1, 4)) {
      await dwell();
      tourIsOn(stop);
    }
  });

  it("wraps from the last stop back to the first, so it never sits on a dead end", async () => {
    render(<TourIsland />);
    for (const stop of TOUR_STOPS.slice(1)) {
      await dwell();
      tourIsOn(stop);
    }

    await dwell();
    tourIsOn(TOUR_STOPS[0]);
  });
});

describe("the visitor is always in charge", () => {
  it("lands on the stop a visitor picks, and stops walking for good", async () => {
    render(<TourIsland />);
    const picked = stopAt(3);

    fireEvent.click(dotFor(picked));
    await waitForPanelToLoad();
    tourIsOn(picked);

    // Three more dwells: a tour that resumed here would walk off the stop the
    // visitor chose, which is the whole failure this case is about.
    for (let turn = 0; turn < 3; turn += 1) await dwell();
    tourIsOn(picked);
  });

  it("is not undone by the stop picker: any stop is reachable directly, in any order", async () => {
    render(<TourIsland />);
    for (const stop of [LAST, stopAt(2), stopAt(0), stopAt(4)]) {
      fireEvent.click(dotFor(stop));
      await waitForPanelToLoad();
      tourIsOn(stop);
    }
  });

  /**
   * A press, a keystroke and a scroll: the three ways a visitor works *inside*
   * the replica, and none of them may be interrupted by the stop changing.
   *
   * The event is dispatched at the panel's own region element, which is the
   * stable contract every panel shares (`role="region"`, named after the stop);
   * a browser's event from any control inside it bubbles through this element to
   * the island, which is what the tour listens for.
   */
  for (const [what, fire] of [
    ["a press", (target: HTMLElement) => fireEvent.pointerDown(target)],
    ["a keystroke", (target: HTMLElement) => fireEvent.keyDown(target, { key: "a" })],
    ["a scroll", (target: HTMLElement) => fireEvent.wheel(target)],
  ] as const) {
    it(`keeps the stop when the visitor works in the panel (${what})`, async () => {
      render(<TourIsland />);
      await dwell();
      const stop = stopAt(1);
      tourIsOn(stop);

      fire(panelOf(stop));
      await dwell();
      tourIsOn(stop);
    });
  }

  it("keeps the stop the visitor is typing into, even though the tour got them there", async () => {
    render(<TourIsland />);
    await dwell();
    await dwell();

    const query = stopAt(2);
    tourIsOn(query);
    const editor = screen.getByRole("textbox", { name: "SQL query" });

    fireEvent.keyDown(editor, { key: "S" });
    await dwell();
    tourIsOn(query);
  });
});

describe("the advance can be stopped, and is off when motion is reduced", () => {
  it("pauses and resumes from the control", async () => {
    render(<TourIsland />);

    fireEvent.click(screen.getByRole("button", { name: "Pause tour" }));
    await dwell();
    tourIsOn(stopAt(0));

    fireEvent.click(screen.getByRole("button", { name: "Resume tour" }));
    await dwell();
    tourIsOn(stopAt(1));
  });

  it("offers the pause as a real, keyboard-reachable button", async () => {
    render(<TourIsland />);
    const pause = screen.getByRole("button", { name: "Pause tour" });

    // A button, not a div: the browser gives it keyboard activation and a place
    // in the tab order for free, and it takes focus when asked.
    expect(pause.tagName).toBe("BUTTON");
    expect(pause.getAttribute("type")).toBe("button");
    expect(pause.tabIndex).toBe(0);
    pause.focus();
    expect(document.activeElement).toBe(pause);
    // It is not part of the stop picker: it is the visitor's control over the
    // tour, not another destination.
    expect(tourNav().contains(pause)).toBe(false);
  });

  it("never advances when the visitor asked the system for reduced motion", async () => {
    systemPrefersReducedMotion = true;
    render(<TourIsland />);

    for (let turn = 0; turn < 3; turn += 1) await dwell();
    tourIsOn(stopAt(0));

    // Nothing is moving, so there is nothing to pause: a control that offered to
    // stop an advance that cannot happen would be a control that does nothing.
    expect(screen.queryByRole("button", { name: /tour$/i })).toBeNull();

    // The stops are still all reachable — the visitor drives it instead.
    fireEvent.click(dotFor(stopAt(2)));
    await waitForPanelToLoad();
    tourIsOn(stopAt(2));
  });

  it("changes the stop without moving focus", async () => {
    const outside = document.createElement("button");
    outside.textContent = "elsewhere on the page";
    document.body.appendChild(outside);
    render(<TourIsland />);
    outside.focus();
    expect(document.activeElement).toBe(outside);

    await dwell();
    tourIsOn(stopAt(1));
    expect(document.activeElement, "the tour moved the visitor's focus").toBe(outside);
    outside.remove();
  });
});
