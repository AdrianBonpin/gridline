/**
 * A stand-in layout engine for the diagram's jsdom tests.
 *
 * jsdom has no layout: every `getBoundingClientRect()` is a zero rectangle, every
 * `offsetWidth` is 0, and neither `ResizeObserver` nor `DOMMatrixReadOnly`
 * exists. React Flow measures nodes and handles to route edges, so without those
 * three things it renders the cards and no edges at all — and a test that
 * asserted "one edge per relationship" would be asserting a rendering failure.
 *
 * This file supplies the measurements React Flow asks for, derived from the
 * inline geometry the diagram itself sets (each node's `translate(x, y)` and
 * width/height, each handle's `data-handlepos`). That makes the *structure*
 * assertable: one rendered card per demo table, one rendered edge per demo
 * relationship, each edge attached to the FK and PK columns that carry it.
 *
 * What it must not be read as: a claim about geometry. The pixel positions
 * React Flow computes from these synthetic boxes are invented, so the tests do
 * not assert path coordinates; the real geometry is `layout.ts`'s (asserted
 * directly) and the rendering is confirmed in a real browser in ticket 16.
 */

/** The `translate(x, y)` a React Flow node carries in its inline style. */
function translation(style: string): { x: number; y: number } {
  const match = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/.exec(style);
  return match ? { x: Number(match[1]), y: Number(match[2]) } : { x: 0, y: 0 };
}

const ZERO_RECT = {
  x: 0,
  y: 0,
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
  width: 0,
  height: 0,
  toJSON: () => ({}),
} as DOMRect;

function rectOf(element: Element): DOMRect {
  const node = element.closest(".react-flow__node") as HTMLElement | null;
  if (!node) return ZERO_RECT;

  const { x, y } = translation(node.style.transform);
  const width = Number.parseFloat(node.style.width) || 0;
  const height = Number.parseFloat(node.style.height) || 0;

  if (element === node) {
    return {
      x,
      y,
      left: x,
      top: y,
      right: x + width,
      bottom: y + height,
      width,
      height,
      toJSON: () => ({}),
    } as DOMRect;
  }

  const position = element.getAttribute("data-handlepos") ?? "right";
  const handleX = position === "left" ? x : x + width;
  const handleY = position === "top" ? y : y + height / 2;
  return {
    x: handleX,
    y: handleY,
    left: handleX,
    top: handleY,
    right: handleX,
    bottom: handleY,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  } as DOMRect;
}

/** Install the three shims. Idempotent, and only for a jsdom test file. */
export function installLayoutEngine(): void {
  const scope = globalThis as unknown as Record<string, unknown>;

  scope.ResizeObserver ??= class {
    constructor(private readonly callback: (entries: unknown[]) => void) {}
    observe(target: Element): void {
      // Asynchronously, as a browser delivers it: React Flow measures in the
      // effect that registers the observer, and a browser's first callback
      // always lands after that commit.
      setTimeout(() => this.callback([{ target, contentRect: rectOf(target) }]), 0);
    }
    unobserve(): void {}
    disconnect(): void {}
  };

  scope.DOMMatrixReadOnly ??= class {
    readonly m22 = 1;
    constructor(_transform?: string) {}
  };

  Object.defineProperty(Element.prototype, "getBoundingClientRect", {
    configurable: true,
    writable: true,
    value(this: Element) {
      return rectOf(this);
    },
  });

  const size = (axis: "width" | "height") => ({
    configurable: true,
    get(this: HTMLElement) {
      const node = this.closest(".react-flow__node") as HTMLElement | null;
      return Number.parseFloat((node ?? this).style[axis]) || 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", size("width"));
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", size("height"));
}
