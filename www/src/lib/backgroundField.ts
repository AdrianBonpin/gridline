/**
 * The Background Field: its parameters, and every decision about it that can be
 * made without a canvas.
 *
 * The field is one decorative canvas behind the page (spec → Implementation
 * Decisions → Background Field; ticket 15). It carries no information, so the
 * only things worth pinning in code are its *limits*: how many particles exist,
 * how far one drifts and over which declared duration, how a pointer may disturb
 * it, and when a loop is allowed to run at all. Those live here as pure
 * functions and constants, and `backgroundField.test.ts` pins them;
 * `backgroundFieldRuntime.ts` is the thin layer that turns them into pixels, and
 * `background-field-contract.test.ts` judges the served markup and the shipped
 * bytes.
 *
 * It is a **particle field: dots and nothing else.** There are no connecting
 * lines, no edges and no node graph — the field must never read as a network
 * diagram floating behind the copy. That is a hard rule, not a matter of taste,
 * and it is enforced three ways: this module exports no line machinery, the
 * runtime never strokes the canvas, and the contract test greps the shipped
 * chunk for a stroke call.
 *
 * Two further rules shape the numbers below:
 *
 * 1. **It is a background, never a glow.** Peak alpha stays low enough that body
 *    text above the field keeps far more contrast than WCAG AA asks for, in both
 *    themes (see `themes.<theme>.dotAlpha`).
 * 2. **It invents no durations.** The two timings it uses are Declared Scale
 *    steps from `DESIGN.md` → Motion: `cinematic` for how long one drift step
 *    takes, `base` for how quickly the pointer influence decays. The test reads
 *    `DESIGN.md` and fails on a duration the document does not declare.
 */

/** The two themes the site serves, as the field sees them. */
export type FieldTheme = "dark" | "light";

/**
 * How one theme is drawn. Both themes declare the same name, like the site's
 * tokens — and, since the field's composition is one, `dotAlpha` is the *only*
 * thing that differs between them.
 */
export interface FieldThemeParams {
  /**
   * How many particles the field seeds. The spec's range is ~40–60, and both
   * themes draw the same count.
   */
  nodeCount: number;
  /** Peak alpha of one particle. The themes' only difference. */
  dotAlpha: number;
}

/** The viewport the particles live in, in CSS pixels. */
export interface FieldBounds {
  w: number;
  h: number;
}

/**
 * One particle: a position, the constant drift velocity it was seeded with, and
 * the temporary influence velocity a passing pointer adds. Keeping the influence
 * as a second velocity is what lets it decay without disturbing the drift.
 */
export interface FieldNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ix: number;
  iy: number;
}

/** Where the pointer is, in CSS pixels relative to the field, and whether it is over the page. */
export interface FieldPointer {
  x: number;
  y: number;
  active: boolean;
}

/**
 * The field's whole parameter block. Every number here is a decision the ticket
 * asks for, so they are named rather than buried in the runtime.
 */
export const BACKGROUND_FIELD = {
  /**
   * How many particles the field seeds.
   *
   * 56 rather than the 48 the field seeded while it also drew connecting lines:
   * the lines were carrying half the field's visible density, so with them gone
   * the dots have to hold the surface on their own. 56 is still inside the
   * spec's ~40–60 rather than pushed to its ceiling, and it is one number for
   * both themes — the composition is not a contrast lever, the ink is.
   */
  nodeCount: 56,
  /**
   * The device pixel ratio is capped at 2: a 3× phone would otherwise paint a
   * 3× bitmap of decoration for no visible gain, and the field is the last
   * thing on the page that should cost memory.
   */
  dprCap: 2,
  /** Particle radius in CSS pixels. A dot, not a bubble. */
  dotRadiusPx: 1.5,
  /**
   * The longest frame the loop will integrate. A backgrounded tab hands back
   * one huge timestamp on resume; capping it keeps the drift continuous instead
   * of teleporting every particle across the screen in one step.
   */
  maxFrameMs: 32,
  /**
   * One declared spacing step (`DESIGN.md` → Layout, step 2 = 0.5rem = 8px) is
   * the field's unit of travel, so "how fast does it move" is answered in the
   * same vocabulary as the rest of the page.
   */
  driftStepPx: 8,
  /** How a pointer may disturb the field. Shared by both themes: it moves dots, it does not repaint them. */
  pointer: {
    /** How far the pointer's influence reaches. */
    radiusPx: 168,
    /** The drift velocity a pointer pushes into a nearby particle, in px per second. */
    strengthPxPerSecond: 48,
  },
  motion: {
    /** `DESIGN.md` → Motion `cinematic`: how long one drift step takes (8px/s). */
    driftMs: 1000,
    /** `DESIGN.md` → Motion `base`: the time constant of the pointer influence's decay. */
    influenceDecayMs: 300,
  },
  themes: {
    /**
     * Dark is the primary theme. Muted white at 0.3 of an already-translucent
     * token lifts the surface under text from #0a0a0a to roughly #303030 at its
     * brightest — body copy still clears 10:1 there, where AA asks for 4.5:1.
     */
    dark: {
      dotAlpha: 0.3,
    },
    /**
     * Light is the same field drawn quieter, not a different field. A dark mark
     * on #fafafa costs more contrast than a light mark on #0a0a0a, so the light
     * theme's ink is weaker: worst case under text is about #dcdcdc, leaving body
     * copy near 13:1. With the connecting lines gone there is no second layer to
     * thin out, so light now seeds the same 56 particles over the same geometry
     * and differs in exactly one value.
     */
    light: {
      dotAlpha: 0.2,
    },
  },
} as const;

/** The theme parameters for a theme, copied so a caller cannot mutate the block. */
export function themeParams(theme: FieldTheme): FieldThemeParams {
  return { nodeCount: BACKGROUND_FIELD.nodeCount, dotAlpha: BACKGROUND_FIELD.themes[theme].dotAlpha };
}

/**
 * The field follows the page's theme rather than the OS preference: the theme
 * script in `Layout.astro` has already decided which one is painted, and a field
 * that disagreed with the surface it sits on would be the only element on the
 * page that ignored the visitor's toggle.
 */
export function fieldTheme(isLightTheme: boolean): FieldTheme {
  return isLightTheme ? "light" : "dark";
}

/**
 * The device pixel ratio to size the bitmap at. Non-finite and non-positive
 * ratios fall back to 1 instead of producing a zero-sized canvas.
 */
export function capDevicePixelRatio(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 1;
  return Math.min(ratio, BACKGROUND_FIELD.dprCap);
}

/** The drift speed, in CSS pixels per second, derived from the declared duration. */
export function driftSpeedPxPerSecond(): number {
  return BACKGROUND_FIELD.driftStepPx / (BACKGROUND_FIELD.motion.driftMs / 1000);
}

/** Wrap a coordinate back into `[0, size)`, so a particle leaves one edge and enters the other. */
function wrap(value: number, size: number): number {
  if (!Number.isFinite(value)) return 0;
  if (size <= 0) return 0;
  const wrapped = value % size;
  return wrapped < 0 ? wrapped + size : wrapped;
}

/**
 * Seed `count` particles across the viewport: a random position and a drift in a
 * random direction at the declared speed. `random` is injected so a test can
 * reproduce a field exactly.
 */
export function seedNodes(bounds: FieldBounds, count: number, random: () => number): FieldNode[] {
  const speed = driftSpeedPxPerSecond();
  const nodes: FieldNode[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = random() * Math.PI * 2;
    nodes.push({
      x: wrap(random() * bounds.w, bounds.w),
      y: wrap(random() * bounds.h, bounds.h),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      ix: 0,
      iy: 0,
    });
  }
  return nodes;
}

/**
 * Advance the field by one frame.
 *
 * Three things happen per particle, in this order: the previous influence decays
 * (with the declared `base` time constant), a pointer inside its radius pushes
 * *away* from itself (never onto the particle — the field leans away from the
 * cursor, it does not chase it), and the particle moves by drift plus whatever
 * influence is left. Influence is capped to a small velocity, so a pointer
 * parked in one place makes a soft local ripple rather than a hole.
 */
export function stepNodes(
  nodes: FieldNode[],
  frameMs: number,
  bounds: FieldBounds,
  pointer: FieldPointer | null,
): void {
  const { radiusPx, strengthPxPerSecond } = BACKGROUND_FIELD.pointer;
  const frame = Number.isFinite(frameMs)
    ? Math.max(0, Math.min(frameMs, BACKGROUND_FIELD.maxFrameMs))
    : 0;
  const seconds = frame / 1000;
  const decay = Math.exp(-frame / BACKGROUND_FIELD.motion.influenceDecayMs);

  for (const node of nodes) {
    node.ix *= decay;
    node.iy *= decay;

    if (pointer?.active) {
      const dx = node.x - pointer.x;
      const dy = node.y - pointer.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0 && distance < radiusPx) {
        const proximity = 1 - distance / radiusPx;
        const push = strengthPxPerSecond * proximity * (1 - decay);
        node.ix += (dx / distance) * push;
        node.iy += (dy / distance) * push;
      }
    }

    node.x = wrap(node.x + (node.vx + node.ix) * seconds, bounds.w);
    node.y = wrap(node.y + (node.vy + node.iy) * seconds, bounds.h);
  }
}

/**
 * Whether the loop may run at all.
 *
 * This is the ticket's pause contract in one pure function: no loop while the
 * tab is hidden, no loop while the field is off screen, and no loop at all under
 * `prefers-reduced-motion` — that visitor gets a single static frame instead.
 * The runtime calls this for every start, so a missed condition is a test
 * failure here rather than a battery drain nobody notices.
 */
export function shouldAnimate(state: {
  reducedMotion: boolean;
  hidden: boolean;
  onScreen: boolean;
}): boolean {
  return !state.reducedMotion && !state.hidden && state.onScreen;
}
