import { describe, expect, it } from "vitest";
import { startBackgroundField } from "./backgroundFieldRuntime";
import { BACKGROUND_FIELD, themeParams } from "./backgroundField";

/**
 * The runtime's pause *wiring* — not a browser proof.
 *
 * The ticket's browser questions are "does the loop stop when the field leaves
 * the viewport / when the tab is hidden, and is there really no loop under
 * `prefers-reduced-motion`". No test in this suite can answer those the way a
 * browser does: there is no layout, no real visibility state and no real
 * animation frame. What this file does instead is drive the runtime through a
 * hand-built document whose *signal sources are fakes* — a stub
 * `IntersectionObserver`, a stub `matchMedia`, a settable `document.hidden` and
 * a counting `requestAnimationFrame`.
 *
 * That is enough to prove the part the pure predicates in `backgroundField.ts`
 * cannot: that every one of those signals actually reaches the loop, that
 * cancelling really cancels, and that the reduced-motion path paints exactly one
 * frame and never schedules a second. It is not proof that a real browser fires
 * these events the way the stubs do — ticket 16's reviewed browser flow observes
 * that, and it is where the real behaviour is claimed.
 *
 * It also owns the *drawing* proof that the field is a particle field: the stub
 * context counts `fill()` and `stroke()`, so "dots, never a connecting line" is
 * asserted on every frame the runtime paints — start, loop, theme change, resize
 * and pointer input — instead of being a claim in a comment.
 */

interface Harness {
  doc: Document;
  /** Animation frames the runtime has requested, and those it cancelled. */
  frames: { requested: number; cancelled: number; pending: Array<(time: number) => void> };
  /** Canvas operations the runtime performed. */
  canvas: {
    fills: number;
    strokes: number;
    clears: number;
    arcs: number;
    /** The stroke-related context members the runtime assigned, if any. */
    strokeProperties: string[];
  };
  /** Fire the stub IntersectionObserver for the field's container. */
  intersect(isIntersecting: boolean): void;
  /** Change the stub `prefers-reduced-motion` answer and fire its listener. */
  setReducedMotion(matches: boolean): void;
  /** Hide or show the tab and fire `visibilitychange`. */
  setHidden(hidden: boolean): void;
  /** Toggle the page's theme class and fire the stub MutationObserver. */
  setLightTheme(light: boolean): void;
  /** Fire the stub ResizeObserver for the field's container. */
  resize(): void;
  /** Move the pointer over the page. */
  pointerMove(x: number, y: number): void;
  /** Run the frame the runtime asked for, if any. */
  runFrame(): void;
}

function buildHarness(options: { reducedMotion?: boolean; token?: string } = {}): Harness {
  const listeners = new Map<string, Array<(event?: unknown) => void>>();
  const pending: Array<(time: number) => void> = [];
  const frames = { requested: 0, cancelled: 0, pending };
  const canvasOps = {
    fills: 0,
    strokes: 0,
    clears: 0,
    arcs: 0,
    strokeProperties: [] as string[],
  };

  const context = {
    globalAlpha: 1,
    fillStyle: "",
    set lineWidth(_: number) {
      canvasOps.strokeProperties.push("lineWidth");
    },
    set strokeStyle(_: string) {
      canvasOps.strokeProperties.push("strokeStyle");
    },
    setTransform() {},
    clearRect() {
      canvasOps.clears += 1;
    },
    beginPath() {},
    moveTo() {},
    lineTo() {
      canvasOps.strokeProperties.push("lineTo");
    },
    arc() {
      canvasOps.arcs += 1;
    },
    stroke() {
      canvasOps.strokes += 1;
    },
    fill() {
      canvasOps.fills += 1;
    },
  };

  const host = {
    getBoundingClientRect: () => ({ width: 1280, height: 800, left: 0, top: 0 }),
  };
  const canvas = {
    width: 0,
    height: 0,
    parentElement: host,
    getContext: () => context,
  };

  const media = {
    matches: options.reducedMotion === true,
    media: "(prefers-reduced-motion: reduce)",
    mediaListeners: [] as Array<() => void>,
    addEventListener(_: string, listener: () => void) {
      media.mediaListeners.push(listener);
    },
  };

  let intersectionCallback: ((entries: Array<{ isIntersecting: boolean }>) => void) | null = null;
  let resizeCallback: (() => void) | null = null;
  const mutationCallbacks: Array<() => void> = [];

  class StubIntersectionObserver {
    constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
      intersectionCallback = callback;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  class StubResizeObserver {
    constructor(callback: () => void) {
      resizeCallback = callback;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  class StubMutationObserver {
    constructor(callback: () => void) {
      mutationCallbacks.push(callback);
    }
    observe() {}
    disconnect() {}
  }

  let lightTheme = false;

  const view = {
    devicePixelRatio: 3,
    requestAnimationFrame: (callback: (time: number) => void) => {
      frames.requested += 1;
      pending.push(callback);
      return frames.requested;
    },
    cancelAnimationFrame: () => {
      frames.cancelled += 1;
      pending.length = 0;
    },
    matchMedia: () => media,
    getComputedStyle: () => ({ getPropertyValue: () => options.token ?? "rgba(255, 255, 255, 0.55)" }),
    IntersectionObserver: StubIntersectionObserver,
    ResizeObserver: StubResizeObserver,
    MutationObserver: StubMutationObserver,
    addEventListener(type: string, handler: (event?: unknown) => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), handler]);
    },
  };

  const doc = {
    hidden: false,
    defaultView: view,
    documentElement: {
      classList: { contains: (name: string) => name === "light" && lightTheme },
    },
    querySelector: () => canvas,
    addEventListener(type: string, handler: () => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), handler]);
    },
  };

  return {
    doc: doc as unknown as Document,
    frames,
    canvas: canvasOps,
    intersect(isIntersecting: boolean) {
      intersectionCallback?.([{ isIntersecting }]);
    },
    setReducedMotion(matches: boolean) {
      media.matches = matches;
      for (const listener of media.mediaListeners) listener();
    },
    setHidden(hidden: boolean) {
      doc.hidden = hidden;
      for (const listener of listeners.get("visibilitychange") ?? []) listener();
    },
    setLightTheme(light: boolean) {
      lightTheme = light;
      for (const callback of mutationCallbacks) callback();
    },
    resize() {
      resizeCallback?.();
    },
    pointerMove(x: number, y: number) {
      for (const listener of listeners.get("pointermove") ?? []) listener({ clientX: x, clientY: y });
    },
    runFrame() {
      const callback = pending.shift();
      callback?.(16);
    },
  };
}

describe("the field starts only when a frame is allowed", () => {
  it("runs a loop and paints the first frame when the visitor allows motion", () => {
    const harness = buildHarness();
    expect(startBackgroundField(harness.doc)).toBe(true);

    // The first frame is painted immediately, so the field exists before any
    // animation has been requested.
    expect(harness.canvas.fills).toBe(1);
    expect(harness.frames.requested).toBe(1);

    harness.runFrame();
    expect(harness.canvas.fills).toBe(2);
    expect(harness.frames.requested).toBe(2);
  });

  it("paints one static frame and schedules no loop under reduced motion", () => {
    const harness = buildHarness({ reducedMotion: true });
    expect(startBackgroundField(harness.doc)).toBe(true);

    // Exactly the static frame, and never a request for a second one.
    expect(harness.canvas.fills).toBe(1);
    expect(harness.frames.requested).toBe(0);
  });

  it("stops the loop when the visitor turns reduced motion on mid-visit", () => {
    const harness = buildHarness();
    startBackgroundField(harness.doc);
    harness.runFrame();
    const requestedBefore = harness.frames.requested;

    harness.setReducedMotion(true);
    expect(harness.frames.cancelled).toBeGreaterThan(0);
    harness.runFrame();
    expect(harness.frames.requested).toBe(requestedBefore);
    // The field stays on screen as one frame rather than disappearing.
    expect(harness.canvas.fills).toBeGreaterThan(requestedBefore);
  });
});

describe("the loop stops when nobody is looking", () => {
  it("cancels the frame when the field leaves the viewport, and resumes on return", () => {
    const harness = buildHarness();
    startBackgroundField(harness.doc);
    harness.intersect(true);
    expect(harness.frames.requested).toBeGreaterThan(0);

    harness.intersect(false);
    expect(harness.frames.cancelled, "the loop kept running off screen").toBeGreaterThan(0);
    const requestedWhileOffScreen = harness.frames.requested;
    harness.runFrame();
    expect(harness.frames.requested, "a frame was scheduled while off screen").toBe(
      requestedWhileOffScreen,
    );

    harness.intersect(true);
    expect(harness.frames.requested, "the field did not resume when it came back").toBeGreaterThan(
      requestedWhileOffScreen,
    );
  });

  it("cancels the frame when the tab is hidden, and repaints nothing behind it", () => {
    const harness = buildHarness();
    startBackgroundField(harness.doc);

    const fillsBefore = harness.canvas.fills;
    harness.setHidden(true);
    expect(harness.frames.cancelled).toBeGreaterThan(0);
    expect(harness.canvas.fills, "the field painted into a hidden tab").toBe(fillsBefore);

    const requestedWhileHidden = harness.frames.requested;
    harness.runFrame();
    expect(harness.frames.requested).toBe(requestedWhileHidden);
  });
});

describe("the field's bitmap", () => {
  it("sizes itself at the capped device pixel ratio", () => {
    const harness = buildHarness();
    startBackgroundField(harness.doc);
    // The harness reports a ratio of 3; the field must size at 2 (1280 × 2).
    const canvas = harness.doc.querySelector("[data-background-field]") as unknown as { width: number };
    expect(canvas.width).toBe(2560);
  });

  it("paints nothing when the page declares no colour token, and still returns", () => {
    const harness = buildHarness({ token: "" });
    // No token means no theme to draw in: the field reports that it did not
    // start rather than painting an ink nobody declared.
    expect(startBackgroundField(harness.doc)).toBe(false);
    expect(harness.canvas.fills).toBe(0);
    expect(harness.frames.requested).toBe(0);
  });
});

describe("the field paints dots and never a line", () => {
  it("draws exactly the declared particles in one fill, and strokes nothing", () => {
    const harness = buildHarness();
    startBackgroundField(harness.doc);

    // One path, one fill: the field's whole frame is the dot pass.
    expect(harness.canvas.fills).toBe(1);
    expect(harness.canvas.arcs).toBe(themeParams("dark").nodeCount);
    // The rule this file exists to keep: no stroke of any kind reaches the canvas.
    expect(harness.canvas.strokes, "the field stroked the canvas").toBe(0);
    expect(harness.canvas.strokeProperties, "the field set up a stroke").toEqual([]);
  });

  it("still strokes nothing across frames, a theme change, a resize and pointer input", () => {
    const harness = buildHarness();
    startBackgroundField(harness.doc);

    for (let frame = 0; frame < 5; frame += 1) harness.runFrame();
    harness.pointerMove(320, 240);
    for (let frame = 0; frame < 5; frame += 1) harness.runFrame();
    harness.setLightTheme(true);
    harness.resize();
    for (let frame = 0; frame < 5; frame += 1) harness.runFrame();

    // Ten loop frames, a repaint in the other theme and a re-measure, and the
    // field drew dots every time — the light theme changes the ink, not the shape
    // of the drawing.
    expect(harness.canvas.fills).toBeGreaterThan(5);
    expect(harness.canvas.strokes, "the field stroked the canvas").toBe(0);
    expect(harness.canvas.strokeProperties, "the field set up a stroke").toEqual([]);
    // A theme change repaints the same composition rather than moving it.
    expect(harness.canvas.arcs).toBe(themeParams("light").nodeCount * harness.canvas.fills);
  });

  it("seeds the declared particle count into the bitmap", () => {
    // A smoke check on the parameter path: the count the module declares is the
    // count the runtime draws (backgroundField.test.ts owns the 40–60 range).
    const harness = buildHarness();
    startBackgroundField(harness.doc);
    expect(harness.canvas.arcs).toBe(BACKGROUND_FIELD.nodeCount);
  });
});
