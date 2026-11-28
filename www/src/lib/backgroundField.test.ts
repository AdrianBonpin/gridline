import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BACKGROUND_FIELD,
  capDevicePixelRatio,
  driftSpeedPxPerSecond,
  fieldTheme,
  linkAlpha,
  linkPairs,
  seedNodes,
  shouldAnimate,
  stepNodes,
  themeParams,
  type FieldBounds,
  type FieldNode,
  type FieldPointer,
} from "./backgroundField";
import { parseDesignDocument } from "./designScale";

/**
 * The Background Field's decisions, as pure functions.
 *
 * The field itself is a canvas and a loop, which no test in this suite can run
 * (there is no 2D context in `node`, and the browser proof belongs to the
 * reviewed browser flow — ticket 16). What *can* be pinned without a browser is
 * every decision that would otherwise drift: how many nodes exist, how the
 * device pixel ratio is capped, how fast they drift and where that speed comes
 * from, when a loop is allowed to run at all, and what counts as a connecting
 * line. Those are the questions the ticket asks; the runtime module
 * (`backgroundFieldRuntime.ts`) only wires them to a canvas.
 *
 * The motion assertions read `DESIGN.md` rather than restating it, so an
 * invented duration fails here instead of being noticed by nobody.
 */

const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const { scale } = parseDesignDocument(readFileSync(join(WWW_ROOT, "DESIGN.md"), "utf8"));

const DECLARED_DURATIONS_MS = Object.values(scale.motion.durations).map((value) =>
  value.endsWith("ms") ? Number(value.replace("ms", "")) : Number(value.replace("s", "")) * 1000,
);

/** A deterministic stand-in for `Math.random`, so a seeded field is reproducible. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const BOUNDS: FieldBounds = { w: 1280, h: 800 };

describe("the field's declared parameters", () => {
  it("seeds ~40–60 nodes in both themes, and the light theme is the sparser one", () => {
    for (const theme of ["dark", "light"] as const) {
      const { nodeCount } = themeParams(theme);
      expect(nodeCount, `the ${theme} theme's node count is outside ~40–60`).toBeGreaterThanOrEqual(40);
      expect(nodeCount, `the ${theme} theme's node count is outside ~40–60`).toBeLessThanOrEqual(60);
    }
    // The light-theme decision (spec → Open Questions) is "lighter and sparser",
    // not "identical": on #fafafa a dark dot eats text contrast faster than a
    // light dot does on #0a0a0a, so light gets fewer nodes, shorter links and
    // lower peak alpha.
    const light = themeParams("light");
    const dark = themeParams("dark");
    expect(light.nodeCount).toBeLessThanOrEqual(dark.nodeCount);
    expect(light.linkDistancePx).toBeLessThan(dark.linkDistancePx);
    expect(light.dotAlpha).toBeLessThan(dark.dotAlpha);
    expect(light.lineAlpha).toBeLessThan(dark.lineAlpha);
  });

  it("stays a background: peak alpha is low enough to leave body text far above AA", () => {
    // 0.3 of the muted token over the page surface lightens the darkest case to
    // roughly #303030 in the dark theme — body text still clears 10:1. A field
    // that needed more than this would be a glow, not a background.
    for (const theme of ["dark", "light"] as const) {
      const params = themeParams(theme);
      expect(params.dotAlpha, `${theme} dots are too strong to sit behind text`).toBeLessThanOrEqual(0.3);
      expect(params.lineAlpha, `${theme} lines are too strong to sit behind text`).toBeLessThanOrEqual(0.3);
    }
  });

  it("caps the device pixel ratio at 2", () => {
    expect(BACKGROUND_FIELD.dprCap).toBe(2);
    expect(capDevicePixelRatio(3)).toBe(2);
    expect(capDevicePixelRatio(4)).toBe(2);
    expect(capDevicePixelRatio(2)).toBe(2);
    expect(capDevicePixelRatio(1.5)).toBe(1.5);
    // A hostile or absent ratio must not produce a zero-sized bitmap.
    expect(capDevicePixelRatio(0)).toBe(1);
    expect(capDevicePixelRatio(Number.NaN)).toBe(1);
    expect(capDevicePixelRatio(-2)).toBe(1);
  });

  it("takes every duration it uses from the declared motion set", () => {
    // The field runs a loop, so it is the one thing on the page with timings a
    // visitor watches continuously. Its two timings are Declared Scale steps —
    // `cinematic` for how long one drift step takes, `base` for how fast the
    // pointer influence decays — and nothing here is a number this file made up.
    for (const [name, value] of Object.entries(BACKGROUND_FIELD.motion)) {
      expect(
        DECLARED_DURATIONS_MS,
        `www/src/lib/backgroundField.ts uses the motion duration ${name} = ${value}ms, which www/DESIGN.md does not declare`,
      ).toContain(value);
    }
  });

  it("reads the theme from the page's own theme class", () => {
    expect(fieldTheme(true)).toBe("light");
    expect(fieldTheme(false)).toBe("dark");
  });
});

describe("the nodes' drift", () => {
  it("seeds the declared count, inside the viewport, drifting at the declared speed", () => {
    const random = seededRandom(7);
    const nodes = seedNodes(BOUNDS, themeParams("dark").nodeCount, random);

    expect(nodes).toHaveLength(themeParams("dark").nodeCount);
    for (const node of nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.x).toBeLessThanOrEqual(BOUNDS.w);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeLessThanOrEqual(BOUNDS.h);
      const speed = Math.hypot(node.vx, node.vy);
      expect(speed).toBeCloseTo(driftSpeedPxPerSecond(), 6);
      expect(node.ix).toBe(0);
      expect(node.iy).toBe(0);
    }

    // The same seed is the same field, so a resize that re-seeds is reproducible.
    expect(seedNodes(BOUNDS, 8, seededRandom(3))).toEqual(seedNodes(BOUNDS, 8, seededRandom(3)));
  });

  it("derives its speed from the declared cinematic duration, not from a frame rate", () => {
    // One declared spacing step (0.5rem) per cinematic (1000ms) = 8px/s.
    expect(BACKGROUND_FIELD.driftStepPx).toBe(8);
    expect(BACKGROUND_FIELD.motion.driftMs).toBe(1000);
    expect(driftSpeedPxPerSecond()).toBeCloseTo(8, 6);
  });

  it("moves, stays inside the viewport, and never leaves it", () => {
    const random = seededRandom(11);
    const nodes = seedNodes(BOUNDS, 24, random);
    const before = nodes.map((node) => ({ x: node.x, y: node.y }));

    stepNodes(nodes, 16, BOUNDS, null, "dark");
    expect(nodes.some((node, index) => node.x !== before[index].x || node.y !== before[index].y)).toBe(true);

    // A long run with oversized frames: every node is still on screen, so a
    // drifting dot can never widen the page or leave a smear outside the field.
    for (let frame = 0; frame < 500; frame += 1) {
      stepNodes(nodes, 250, BOUNDS, null, "dark");
    }
    for (const node of nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.x).toBeLessThanOrEqual(BOUNDS.w);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeLessThanOrEqual(BOUNDS.h);
    }
  });

  it("caps an oversized frame instead of teleporting nodes", () => {
    // A backgrounded tab hands back one huge timestamp on resume. Capping the
    // frame keeps the drift continuous rather than jumping across the screen.
    const fromZero: FieldNode[] = [{ x: 640, y: 400, vx: 8, vy: 0, ix: 0, iy: 0 }];
    const fromHuge: FieldNode[] = [{ x: 640, y: 400, vx: 8, vy: 0, ix: 0, iy: 0 }];
    stepNodes(fromZero, BACKGROUND_FIELD.maxFrameMs, BOUNDS, null, "dark");
    stepNodes(fromHuge, 60_000, BOUNDS, null, "dark");
    expect(fromHuge[0].x).toBe(fromZero[0].x);
    // Uncapped, a minute would have carried it right off the screen.
    expect(fromHuge[0].x).toBeLessThan(640 + 8 * 60);
  });

  it("is nudged by the pointer and settles back on its own", () => {
    const nodes: FieldNode[] = [{ x: 400, y: 400, vx: 0, vy: 0, ix: 0, iy: 0 }];
    const inside: FieldPointer = { x: 380, y: 400, active: true };

    stepNodes(nodes, 16, BOUNDS, inside, "dark");
    // Subtle: one frame of influence is a couple of pixels per second of pull,
    // and it pushes away from the pointer rather than dragging the node onto it.
    expect(nodes[0].ix).toBeGreaterThan(0);
    expect(Math.abs(nodes[0].ix)).toBeLessThan(4);
    expect(nodes[0].x).toBeGreaterThan(400);

    const offsetAfterOneFrame = nodes[0].ix;
    // Influence decays with the declared `base` duration: gone well before a second.
    for (let frame = 0; frame < 60; frame += 1) stepNodes(nodes, 16, BOUNDS, null, "dark");
    expect(Math.abs(nodes[0].ix)).toBeLessThan(offsetAfterOneFrame / 8);

    // A pointer far away changes nothing.
    const far: FieldNode[] = [{ x: 10, y: 10, vx: 0, vy: 0, ix: 0, iy: 0 }];
    stepNodes(far, 16, BOUNDS, { x: 1000, y: 700, active: true }, "dark");
    expect(far[0].ix).toBe(0);
    expect(far[0].iy).toBe(0);

    // An inactive pointer (mouse left the window) changes nothing either.
    const idle: FieldNode[] = [{ x: 400, y: 400, vx: 0, vy: 0, ix: 0, iy: 0 }];
    stepNodes(idle, 16, BOUNDS, { x: 380, y: 400, active: false }, "dark");
    expect(idle[0].ix).toBe(0);
  });
});

describe("the connecting lines are occasional", () => {
  it("draws a line only between neighbours, fading out with distance", () => {
    const peak = themeParams("dark").lineAlpha;
    expect(linkAlpha(0, "dark")).toBeCloseTo(peak, 6);
    expect(linkAlpha(10, "dark")).toBeLessThan(linkAlpha(0, "dark"));
    expect(linkAlpha(10, "dark")).toBeGreaterThan(linkAlpha(100, "dark"));
    expect(linkAlpha(themeParams("dark").linkDistancePx, "dark")).toBe(0);
    expect(linkAlpha(themeParams("dark").linkDistancePx + 1, "dark")).toBe(0);
    // Negative or non-finite distances are a bug, not a reason to paint.
    expect(linkAlpha(-5, "dark")).toBe(0);
    expect(linkAlpha(Number.NaN, "dark")).toBe(0);
  });

  it("links a small share of node pairs, never all of them", () => {
    const nodes = seedNodes(BOUNDS, themeParams("dark").nodeCount, seededRandom(23));
    const pairs = linkPairs(nodes, "dark");
    const possible = (nodes.length * (nodes.length - 1)) / 2;
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.length, "the field is drawing a mesh, not occasional lines").toBeLessThan(possible / 4);
    for (const pair of pairs) {
      const from = nodes[pair.from];
      const to = nodes[pair.to];
      const distance = Math.hypot(from.x - to.x, from.y - to.y);
      expect(distance).toBeLessThanOrEqual(themeParams("dark").linkDistancePx);
      expect(distance).toBeGreaterThan(0);
      expect(pair.alpha).toBeGreaterThan(0);
      expect(pair.alpha).toBeLessThanOrEqual(themeParams("dark").lineAlpha);
    }
  });

  it("links fewer pairs in the light theme than in the dark one", () => {
    const nodes = seedNodes(BOUNDS, themeParams("light").nodeCount, seededRandom(23));
    expect(linkPairs(nodes, "light").length).toBeLessThan(linkPairs(nodes, "dark").length);
  });
});

describe("when the loop may run", () => {
  it("runs only while the field is on screen, the tab is visible and motion is allowed", () => {
    expect(shouldAnimate({ reducedMotion: false, hidden: false, onScreen: true })).toBe(true);

    for (const hidden of [false, true]) {
      for (const onScreen of [false, true]) {
        expect(
          shouldAnimate({ reducedMotion: false, hidden, onScreen }),
          `the loop ran with hidden=${hidden} onScreen=${onScreen}`,
        ).toBe(!hidden && onScreen);
      }
    }
  });

  it("never runs a loop under reduced motion, whatever else is true", () => {
    for (const hidden of [false, true]) {
      for (const onScreen of [false, true]) {
        expect(
          shouldAnimate({ reducedMotion: true, hidden, onScreen }),
          `the loop ran under prefers-reduced-motion with hidden=${hidden} onScreen=${onScreen}`,
        ).toBe(false);
      }
    }
  });
});
