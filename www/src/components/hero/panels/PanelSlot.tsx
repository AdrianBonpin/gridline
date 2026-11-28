import { Suspense, useCallback, useState } from "react";
import { PanelBoundary } from "./PanelBoundary";
import { forgetPanelChunk, lazyPanel, type DeferredLoad } from "./panelLazy";
import type { PanelProps, PanelSource } from "../../tour/types";

/**
 * Renders the panel of the current stop, from its registry entry.
 *
 * An `eager` panel (the first painted stop, and only it) is rendered directly:
 * it is in the island's chunk and its markup is in the served HTML.
 *
 * A `deferred` panel is fetched on first display. This module is the seam, and it
 * owns three things a panel cannot own for itself:
 *
 * 1. **The pending state.** The chunk is a network request, so there is a moment
 *    with no panel to show. It is a `role="status"` naming what is loading —
 *    announced, not silently blank — carrying `data-panel-pending`, which is the
 *    hook the tests that walk the tour wait on rather than racing the fetch.
 * 2. **The failure.** `PanelBoundary` contains an error thrown while loading, so
 *    a chunk that does not arrive costs the panel a sentence and a retry, not the
 *    island.
 * 3. **The retry.** React caches a rejected `lazy` forever, so the retry drops it
 *    (`forgetPanelChunk`) and lets the next render build a new one — which fetches
 *    again.
 */
export interface PanelSlotProps extends PanelProps {
  source: PanelSource;
  /** The stop's label, so the pending and failure states name the panel. */
  label: string;
}

export default function PanelSlot({ source, label, ...panelProps }: PanelSlotProps) {
  if (source.kind === "eager") {
    const { Component } = source;
    return <Component {...panelProps} />;
  }
  return <DeferredPanel load={source.load} label={label} {...panelProps} />;
}

function DeferredPanel({
  load,
  label,
  ...panelProps
}: PanelProps & { load: DeferredLoad; label: string }) {
  // Only a re-render trigger, and it is load-bearing: the boundary's retry drops
  // the rejected component from `panelLazy`'s cache, and this render is what comes
  // back and picks up a fresh one. (The component has to live in that cache rather
  // than in a `useMemo` here, because this component's own render is discarded
  // while the chunk is in flight.)
  const [, setAttempt] = useState(0);
  const Panel = lazyPanel(load);
  const retry = useCallback(() => {
    forgetPanelChunk(load);
    setAttempt((current) => current + 1);
  }, [load]);

  return (
    <PanelBoundary label={label} onRetry={retry}>
      <Suspense
        fallback={
          <div
            role="status"
            data-panel-pending={label}
            className="flex min-h-0 flex-1 items-center justify-center p-3"
          >
            <span className="text-[10px] text-[var(--text-subtle)]">Loading {label}…</span>
          </div>
        }
      >
        <Panel {...panelProps} />
      </Suspense>
    </PanelBoundary>
  );
}
