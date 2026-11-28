import { lazy, type ComponentType } from "react";
import type { PanelProps } from "../../tour/types";

/** A deferred panel's module loader: the dynamic `import()` in the registry. */
export type DeferredLoad = () => Promise<{ default: ComponentType<PanelProps> }>;

/**
 * The `lazy` component for a panel loader, remembered at module scope.
 *
 * This cannot be `useMemo` in the panel slot, and that is not a style choice: a
 * component that suspends has its render **discarded**, hook state included. A
 * memoised `lazy` inside the suspending component is therefore rebuilt on every
 * retry, which suspends again, forever — the panel never appears. The cache is
 * keyed by the loader, which is a stable module-level function, so every render
 * sees the same component.
 *
 * `forgetPanelChunk` is what a retry calls: React caches a rejected `lazy`
 * permanently, so the only way to fetch a chunk that failed again is to drop that
 * component and let the next render build a new one.
 */
const cache = new WeakMap<DeferredLoad, ComponentType<PanelProps>>();

export function lazyPanel(load: DeferredLoad): ComponentType<PanelProps> {
  const existing = cache.get(load);
  if (existing) return existing;
  const created = lazy(load);
  cache.set(load, created);
  return created;
}

export function forgetPanelChunk(load: DeferredLoad): void {
  cache.delete(load);
}
