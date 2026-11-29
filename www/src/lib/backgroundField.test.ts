import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as field from "./backgroundField";
import {
  BACKGROUND_FIELD,
  capDevicePixelRatio,
  driftSpeedPxPerSecond,
  fieldTheme,
  seedNodes,
  shouldAnimate,
  stepNodes,
  themeParams,
  type FieldBounds,
  type FieldNode,
  type FieldPointer,
} from "./backgroundField";
import { WWW_ROOT } from "./builtSite";
import { parseDesignDocument } from "./designScale";

/**
 * The Background Field's decisions, as pure functions.
 *
 * The field itself is a canvas and a loop, which no test in this suite can run
 * (there is no 2D context in `node`, and the browser proof belongs to the
 * reviewed browser flow — ticket 16). What *can* be pinned without a browser is
 * every decision that would otherwise drift: how many particles exist, how the
 * device pixel ratio is capped, how fast they drift and where that speed comes
 * from, and when a loop is allowed to run at all. Those are the questions the
 * ticket asks; the runtime module (`backgroundFieldRuntime.ts`) only wires them
 * to a canvas.
 *
 * The field is a **particle field: dots, no connecting lines**. That rule is
 * asserted here as well as on the canvas and on the shipped chunk, because a
 * line-pair computation is exactly the kind of thing that reappears as "just a
 * little depth" — so the last block in this file fails the moment the module
 * grows line or edge machinery back.
 *
 * The motion assertions read `DESIGN.md` rather than restating it, so an
 * invented duration fails here instead of being noticed by nobody.
 */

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
  it("seeds ~40–60 particles, the same composition in both themes", () => {
    for (const theme of ["dark", "light"] as const) {
      const { nodeCount } = themeParams(theme);
      expect(nodeCount, `the ${theme} theme's particle count is outside ~40–60`).toBeGreaterThanOrEqual(40);
      expect(nodeCount, `the ${theme} theme's particle count is outside ~40–60`).toBeLessThanOrEqual(60);
    }
    // The composition is one decision, not a per-theme one: with the connecting
    // lines gone there is no second layer to thin out, so both themes seed the
    // same field and the only value that differs is the ink.
    expect(themeParams("light").nodeCount).toBe(themeParams("dark").nodeCount);
  });

  it("stays a background: peak alpha is low enough to leave body text far above AA", () => {
    // 0.3 of the muted token over the page surface lightens the darkest case to
    // roughly #303030 in the dark theme — body text still clears 10:1. A field
    // that needed more than this would be a glow, not a background.
    for (const theme of ["dark", "light"] as const) {
      const params = themeParams(theme);
      expect(params.dotAlpha, `${theme} dots are too strong to sit behind text`).toBeLessThanOrEqual(0.3);
    }
    // A dark mark on #fafafa costs more contrast than a light mark on #0a0a0a, so
    // light is the same field drawn quieter.
    expect(themeParams("light").dotAlpha).toBeLessThan(themeParams("dark").dotAlpha);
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

describe("the particles' drift", () => {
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

    stepNodes(nodes, 16, BOUNDS, null);
    expect(nodes.some((node, index) => node.x !== before[index].x || node.y !== before[index].y)).toBe(true);

    // A long run with oversized frames: every particle is still on screen, so a
    // drifting dot can never widen the page or leave a smear outside the field.
    for (let frame = 0; frame < 500; frame += 1) {
      stepNodes(nodes, 250, BOUNDS, null);
    }
    for (const node of nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.x).toBeLessThanOrEqual(BOUNDS.w);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeLessThanOrEqual(BOUNDS.h);
    }
  });

  it("caps an oversized frame instead of teleporting particles", () => {
    // A backgrounded tab hands back one huge timestamp on resume. Capping the
    // frame keeps the drift continuous rather than jumping across the screen.
    const fromZero: FieldNode[] = [{ x: 640, y: 400, vx: 8, vy: 0, ix: 0, iy: 0 }];
    const fromHuge: FieldNode[] = [{ x: 640, y: 400, vx: 8, vy: 0, ix: 0, iy: 0 }];
    stepNodes(fromZero, BACKGROUND_FIELD.maxFrameMs, BOUNDS, null);
    stepNodes(fromHuge, 60_000, BOUNDS, null);
    expect(fromHuge[0].x).toBe(fromZero[0].x);
    // Uncapped, a minute would have carried it right off the screen.
    expect(fromHuge[0].x).toBeLessThan(640 + 8 * 60);
  });

  it("is nudged by the pointer and settles back on its own", () => {
    const nodes: FieldNode[] = [{ x: 400, y: 400, vx: 0, vy: 0, ix: 0, iy: 0 }];
    const inside: FieldPointer = { x: 380, y: 400, active: true };

    stepNodes(nodes, 16, BOUNDS, inside);
    // Subtle: one frame of influence is a couple of pixels per second of pull,
    // and it pushes away from the pointer rather than dragging the particle onto it.
    expect(nodes[0].ix).toBeGreaterThan(0);
    expect(Math.abs(nodes[0].ix)).toBeLessThan(4);
    expect(nodes[0].x).toBeGreaterThan(400);

    const offsetAfterOneFrame = nodes[0].ix;
    // Influence decays with the declared `base` duration: gone well before a second.
    for (let frame = 0; frame < 60; frame += 1) stepNodes(nodes, 16, BOUNDS, null);
    expect(Math.abs(nodes[0].ix)).toBeLessThan(offsetAfterOneFrame / 8);

    // A pointer far away changes nothing.
    const far: FieldNode[] = [{ x: 10, y: 10, vx: 0, vy: 0, ix: 0, iy: 0 }];
    stepNodes(far, 16, BOUNDS, { x: 1000, y: 700, active: true });
    expect(far[0].ix).toBe(0);
    expect(far[0].iy).toBe(0);

    // An inactive pointer (mouse left the window) changes nothing either.
    const idle: FieldNode[] = [{ x: 400, y: 400, vx: 0, vy: 0, ix: 0, iy: 0 }];
    stepNodes(idle, 16, BOUNDS, { x: 380, y: 400, active: false });
    expect(idle[0].ix).toBe(0);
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

describe("the field is a particle field, not a graph", () => {
  /**
   * Every key in a value, at any depth — the parameter block is where a link
   * distance or a line alpha would be declared, so the check reads the whole
   * block rather than its first level.
   */
  function keysDeep(value: unknown): string[] {
    if (value === null || typeof value !== "object") return [];
    if (Array.isArray(value)) return value.flatMap(keysDeep);
    return Object.entries(value).flatMap(([key, nested]) => [key, ...keysDeep(nested)]);
  }

  const LINE_WORDS = /link|line|edge|stroke|graph|connect/i;

  it("declares no line, edge or link parameter at any depth", () => {
    const offenders = keysDeep(BACKGROUND_FIELD).filter((key) => LINE_WORDS.test(key));
    expect(
      offenders,
      "the Background Field declares line/edge parameters again; it is a particle field of dots with no " +
        "connecting lines, so a link distance, a line alpha or an edge list has nothing to describe",
    ).toEqual([]);
  });

  it("exports no function that computes a connection", () => {
    // `linkPairs`/`linkAlpha` and their types lived here until the field lost its
    // lines. A module-level guard (rather than only a rendering guard) is what
    // stops the pair computation coming back "just for depth": it would have to
    // be named, and this fails on the name.
    const offenders = Object.keys(field).filter((name) => LINE_WORDS.test(name));
    expect(
      offenders,
      "the Background Field module exports line/edge machinery again",
    ).toEqual([]);
  });
});
