import type { PanelId, PanelSource } from "../../tour/types";
import HomePanel from "./HomePanel";

/**
 * The panel registry: the only place a stop's `panel` id is joined to a
 * component.
 *
 * A new panel is a new module plus one line here; the tour's layout, its caption
 * bar and its navigation never change. The record is total over `PanelId`, so a
 * stop that names a panel nobody wrote fails to compile rather than rendering
 * nothing.
 *
 * **Each entry says how its panel reaches the browser** (`PanelSource`). Only the
 * first painted stop's panel is `eager`, because only that panel's markup is in
 * the served HTML: the hero must not be blank for a visitor whose script is
 * blocked (`tour/first-paint.test.ts`). Every other panel is `deferred` — one
 * dynamic `import()` — so the browser fetches it when its stop is first shown
 * and never before. That is what keeps the page's first-party JavaScript inside
 * its 90 KB gzip budget, and `lib/panel-payload.test.ts` measures the built site
 * rather than trusting the intent.
 *
 * A panel whose own weight is real — the schema visualizer's diagram, which
 * carries React Flow — keeps that behind a second `React.lazy` inside the panel
 * module, so the panel's chunk stays small and its library is fetched on its
 * first display. The two seams compose: this registry decides whether the panel
 * is fetched at all, the panel decides what it fetches. So what this map holds is
 * always a shell, and `hero/panels/visualizer/lazy-chunk.test.ts` measures the
 * shell-plus-diagram graph against the panel's amended budget.
 */
export const PANELS: Record<PanelId, PanelSource> = {
  home: { kind: "eager", Component: HomePanel },
  explorer: { kind: "deferred", load: () => import("./ExplorerPanel") },
  query: { kind: "deferred", load: () => import("./QueryPanel") },
  changes: { kind: "deferred", load: () => import("./ChangesPanel") },
  visualizer: { kind: "deferred", load: () => import("./VisualizerPanel") },
  objects: { kind: "deferred", load: () => import("./ObjectsPanel") },
  tools: { kind: "deferred", load: () => import("./ToolsPanel") },
};

/** The panel the first painted stop shows: the only one in the served HTML. */
export const EAGER_PANEL_IDS: readonly PanelId[] = (Object.keys(PANELS) as PanelId[]).filter(
  (id) => PANELS[id].kind === "eager",
);

/** The panels the page does not load until their stop is shown. */
export const DEFERRED_PANEL_IDS: readonly PanelId[] = (Object.keys(PANELS) as PanelId[]).filter(
  (id) => PANELS[id].kind === "deferred",
);
