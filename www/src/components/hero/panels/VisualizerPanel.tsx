import { Suspense, lazy, useCallback, useMemo, useState } from "react";
import { DiagramBoundary } from "./visualizer/DiagramBoundary";
import type { PanelProps } from "../../tour/types";

/**
 * Schema visualizer: the demo schema's tables and foreign keys, drawn by the
 * libraries the application draws with.
 *
 * This module is the panel's shell and it stays this small on purpose. Everything
 * the stop costs — `@xyflow/react`, React Flow's stylesheet, the card and
 * crow's-foot edge components, the toolbar the app draws above the canvas and even
 * the summary line that counts the relationships — lives behind the `lazy()` below,
 * so it is fetched the first time this panel is displayed and never with the hero.
 * The hero's first-party JavaScript is within a few kilobytes of its budget; a
 * static import of the library would break it, which is why
 * `visualizer/lazy-chunk.test.ts` measures the built site rather than trusting the
 * intent.
 *
 * The shell itself is the app's canvas: `bg-canvas`, the panel's own scroll frame,
 * and the app's `text-sm text-text-muted` loading sentence. The chrome that needs
 * the diagram (the toolbar, the legend, the canvas) is in the deferred chunk, so
 * the two states a visitor can see — "loading schema…" and the diagram — are both
 * drawn in the application's own type and colour.
 *
 * Two failure paths are handled here rather than left to chance:
 *
 * - **A slow or failed chunk.** `DiagramBoundary` contains an error thrown while
 *   loading the library, so a chunk that does not arrive costs the panel a
 *   sentence and a retry button — not the whole Guided Tour island. The retry
 *   mounts a fresh `lazy` component, because React caches a rejected one.
 * - **A missing layout.** `layout.ts` throws if the generated positions do not
 *   cover the demo schema; the same boundary turns that into a visible message
 *   instead of a blank panel, and `layout.test.ts` fails CI before it gets that
 *   far.
 */

export default function VisualizerPanel(_props: PanelProps) {
  // A new `lazy` per attempt: React caches a dynamic import's rejection, so a
  // retry that reused the same component would fail without fetching anything.
  const [attempt, setAttempt] = useState(0);
  const Diagram = useMemo(() => lazy(() => import("./visualizer/SchemaDiagram")), [attempt]);
  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  return (
    <section
      role="region"
      aria-label="Schema visualizer panel"
      className="replica-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas"
    >
      <DiagramBoundary onRetry={retry}>
        <Suspense
          fallback={
            // The app's own loading state, in the app's own words and type:
            // `text-text-muted text-sm` in the middle of the canvas.
            <div
              role="status"
              data-schema-diagram-loading="true"
              className="flex min-h-56 flex-1 items-center justify-center bg-canvas"
            >
              <span className="text-text-muted text-sm">Loading schema...</span>
            </div>
          }
        >
          <Diagram />
        </Suspense>
      </DiagramBoundary>
    </section>
  );
}
