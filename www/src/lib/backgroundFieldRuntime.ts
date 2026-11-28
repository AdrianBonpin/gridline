import {
  BACKGROUND_FIELD,
  capDevicePixelRatio,
  fieldTheme,
  linkPairs,
  seedNodes,
  shouldAnimate,
  stepNodes,
  themeParams,
  type FieldBounds,
  type FieldNode,
  type FieldPointer,
  type FieldTheme,
} from "./backgroundField";

/**
 * The Background Field's runtime: the thin layer that turns the decisions in
 * `backgroundField.ts` into pixels.
 *
 * Everything here is decoration, so the module is written to fail quietly: no
 * canvas, no 2D context, no CSS token, no `IntersectionObserver`, or an
 * exception anywhere in the wiring, and the field simply is not there. Nothing
 * on the page depends on it, so a blocked, failed or unsupported script costs
 * the visitor nothing but the decoration (spec → Background Field; ticket 15).
 *
 * What it does own:
 *
 * - **Sizing.** The bitmap is `viewport × devicePixelRatio`, capped at 2, and
 *   the drawing transform scales CSS pixels so the rest of the module never
 *   thinks in device pixels.
 * - **The pause contract.** `shouldAnimate` decides whether a frame may be
 *   scheduled. Off screen (`IntersectionObserver` on the field's own container),
 *   tab hidden (`visibilitychange`) and reduced motion (`matchMedia`) all stop
 *   the loop; the field then holds a static frame rather than disappearing.
 * - **The one static frame.** Under `prefers-reduced-motion: reduce` the loop
 *   never starts: the field draws once and is repainted only when something it
 *   depends on changes (a resize, or the theme). This is not a shortened
 *   animation — it is the same field, not moving.
 */

/** The canvas the component serves. The script is inert if this is absent. */
const CANVAS_SELECTOR = "[data-background-field]";

/** A 2D context, or `null` when the browser refuses one (which is not an error worth logging). */
function readContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext("2d");
  } catch {
    return null;
  }
}

/**
 * Start the field. Returns `false` when there is nothing to draw, so the caller
 * (and a test) can tell "the field is not on this page" from "the field is
 * running" without the module ever throwing.
 */
export function startBackgroundField(doc: Document = document): boolean {
  try {
    return start(doc);
  } catch {
    // Decoration must never surface as a console error on a page whose content
    // is already served: a browser that cannot do this simply has no field.
    return false;
  }
}

function start(doc: Document): boolean {
  const canvas = doc.querySelector<HTMLCanvasElement>(CANVAS_SELECTOR);
  if (!canvas) return false;
  const context = readContext(canvas);
  if (!context) return false;

  const host = canvas.parentElement ?? canvas;
  const view = doc.defaultView;
  if (!view) return false;

  /** The colour the field draws in, read from the page's own tokens. */
  const readPaint = (): string | null => {
    const value =
      view.getComputedStyle(doc.documentElement).getPropertyValue("--text-muted").trim() || "";
    // No token means no theme to draw in: the canvas would fall back to the
    // browser's default ink, which nobody chose for this surface, so the field
    // stays empty instead of painting a mark that is not part of the page.
    return value === "" ? null : value;
  };

  const motionQuery = (() => {
    try {
      return view.matchMedia("(prefers-reduced-motion: reduce)");
    } catch {
      return null;
    }
  })();

  let theme: FieldTheme = fieldTheme(doc.documentElement.classList.contains("light"));
  let paint = readPaint();
  let reducedMotion = motionQuery?.matches === true;
  let hidden = doc.hidden;
  let onScreen = true;
  let nodes: FieldNode[] = [];
  let bounds: FieldBounds = { w: 0, h: 0 };
  let origin = { x: 0, y: 0 };
  let pointer: FieldPointer | null = null;
  let frame = 0;
  let lastTime = 0;

  const animate = () =>
    shouldAnimate({ reducedMotion, hidden, onScreen }) && paint !== null && bounds.w > 0;

  /** Size the bitmap to the container, cap the ratio, and keep the nodes' count current. */
  const measure = (): void => {
    const box = host.getBoundingClientRect();
    bounds = { w: Math.max(0, Math.round(box.width)), h: Math.max(0, Math.round(box.height)) };
    origin = { x: box.left, y: box.top };

    const ratio = capDevicePixelRatio(view.devicePixelRatio || 1);
    const bitmapW = Math.round(bounds.w * ratio);
    const bitmapH = Math.round(bounds.h * ratio);
    if (canvas.width !== bitmapW) canvas.width = bitmapW;
    if (canvas.height !== bitmapH) canvas.height = bitmapH;
    // Assigning width/height resets the context, so the scale is set after.
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const count = themeParams(theme).nodeCount;
    if (nodes.length !== count) {
      nodes = seedNodes(bounds, count, Math.random);
    } else {
      // Keep the field continuous across a resize: wrap the nodes into the new
      // box instead of re-seeding them, so a rotated phone does not shuffle.
      for (const node of nodes) {
        node.x = bounds.w > 0 ? node.x % bounds.w : 0;
        node.y = bounds.h > 0 ? node.y % bounds.h : 0;
      }
    }
  };

  const draw = (): void => {
    if (paint === null || bounds.w <= 0 || bounds.h <= 0) return;
    const params = themeParams(theme);

    context.clearRect(0, 0, bounds.w, bounds.h);

    const links = linkPairs(nodes, theme);
    if (links.length > 0) {
      context.strokeStyle = paint;
      // The site's one hairline (DESIGN.md → Shapes): connecting lines are a
      // stroke width, not a drawn thickness.
      context.lineWidth = 1;
      for (const link of links) {
        // One stroke per line: at these alphas a shared path would need a single
        // alpha for every line, and the distance falloff is what makes the field
        // read as depth rather than a mesh.
        context.globalAlpha = link.alpha;
        context.beginPath();
        context.moveTo(nodes[link.from].x, nodes[link.from].y);
        context.lineTo(nodes[link.to].x, nodes[link.to].y);
        context.stroke();
      }
    }

    context.fillStyle = paint;
    context.globalAlpha = params.dotAlpha;
    context.beginPath();
    for (const node of nodes) {
      context.moveTo(node.x + BACKGROUND_FIELD.dotRadiusPx, node.y);
      context.arc(node.x, node.y, BACKGROUND_FIELD.dotRadiusPx, 0, Math.PI * 2);
    }
    context.fill();
    context.globalAlpha = 1;
  };

  const schedule = (): void => {
    if (!animate()) {
      lastTime = 0;
      return;
    }
    if (frame !== 0) return;
    frame = view.requestAnimationFrame(tick);
  };

  const stopLoop = (): void => {
    if (frame !== 0) {
      view.cancelAnimationFrame(frame);
      frame = 0;
    }
    lastTime = 0;
  };

  const tick = (time: number): void => {
    frame = 0;
    const delta = lastTime === 0 ? 0 : time - lastTime;
    lastTime = time;
    stepNodes(nodes, delta, bounds, pointer, theme);
    draw();
    schedule();
  };

  /**
   * Reconcile the loop with the current conditions. When the loop may not run,
   * the field is left holding a single frame: under reduced motion that frame
   * *is* the field, and off screen it is the last thing the visitor saw.
   */
  const sync = (): void => {
    stopLoop();
    // Never paint into a hidden tab; the frame it already holds is still valid.
    if (!hidden) draw();
    schedule();
  };

  measure();
  if (paint === null) return false;
  draw();
  schedule();

  // Off screen: the field is a viewport-tall layer at the top of the document, so
  // scrolling past it stops the loop rather than leaving it running for a
  // visitor who is reading the FAQ.
  if ("IntersectionObserver" in view) {
    const observer = new view.IntersectionObserver((entries) => {
      for (const entry of entries) onScreen = entry.isIntersecting;
      sync();
    });
    observer.observe(host);
  }

  doc.addEventListener("visibilitychange", () => {
    hidden = doc.hidden;
    sync();
  });

  if (motionQuery) {
    const onMotionPreference = (): void => {
      reducedMotion = motionQuery.matches;
      sync();
    };
    if ("addEventListener" in motionQuery) motionQuery.addEventListener("change", onMotionPreference);
  }

  // A theme toggle repaints the field in the new theme's token, paused or not:
  // the two themes declare their own alphas, so this is a parameter change, not
  // a recolour of the same drawing.
  try {
    const themeWatcher = new view.MutationObserver(() => {
      const next = fieldTheme(doc.documentElement.classList.contains("light"));
      if (next === theme) return;
      theme = next;
      paint = readPaint();
      const count = themeParams(theme).nodeCount;
      if (nodes.length !== count) nodes = seedNodes(bounds, count, Math.random);
      draw();
    });
    themeWatcher.observe(doc.documentElement, { attributeFilter: ["class"] });
  } catch {
    /* no MutationObserver: the field keeps the theme it started in */
  }

  // Resizing re-measures and repaints once, animated or not. The canvas is out
  // of flow, so this can never reflow the page.
  if ("ResizeObserver" in view) {
    const resizeObserver = new view.ResizeObserver(() => {
      measure();
      draw();
    });
    resizeObserver.observe(host);
  } else {
    view.addEventListener("resize", () => {
      measure();
      draw();
    });
  }

  // Pointer influence is subtle and one-way: nodes lean away from the cursor
  // while the loop is running. It is read from `window` because the field is
  // `pointer-events: none` and must never intercept a click meant for the page.
  view.addEventListener(
    "pointermove",
    (event) => {
      if (!animate()) return;
      pointer = { x: event.clientX - origin.x, y: event.clientY - origin.y, active: true };
    },
    { passive: true },
  );
  view.addEventListener("pointerleave", () => {
    pointer = null;
  });
  view.addEventListener("blur", () => {
    pointer = null;
  });

  return true;
}
