/**
 * The panels the served page can render without a browser.
 *
 * The Guided Tour's registry (`hero/panels/index.ts`) is the browser's map: the
 * first stop's panel is in the island's chunk and every other one is a dynamic
 * import. That is the right map for an island and the wrong one for a static
 * page, which cannot await a dynamic import while rendering.
 *
 * So this is the **server-side** registry: the same panel components, imported
 * statically so Astro can render their HTML at build time. It adds no browser
 * JavaScript — these modules are reached only by the build's server bundle — and
 * it introduces no second copy of any panel's markup: `TimelineStep.astro`
 * renders these components exactly as the tour does.
 *
 * The Features section is deliberately not a caller: it states the argument and
 * points at the Guided Tour for the demonstration, so the page serves the demo
 * twice — once live in the hero, once per capability in the timeline — and no
 * third time.
 *
 * The schema visualizer is the one panel intentionally missing. Its diagram is
 * behind `React.lazy` and would render a loading placeholder in a static step,
 * which is not the panel's content. The tour keeps it; the timeline does not
 * claim it.
 */
import type { ComponentType } from "react";
import ChangesPanel from "../hero/panels/ChangesPanel";
import ExplorerPanel from "../hero/panels/ExplorerPanel";
import HomePanel from "../hero/panels/HomePanel";
import ObjectsPanel from "../hero/panels/ObjectsPanel";
import QueryPanel from "../hero/panels/QueryPanel";
import ToolsPanel from "../hero/panels/ToolsPanel";
import type { PanelId, PanelProps } from "../tour/types";

export const STATIC_PANELS: Readonly<Partial<Record<PanelId, ComponentType<PanelProps>>>> = {
  home: HomePanel,
  explorer: ExplorerPanel,
  query: QueryPanel,
  changes: ChangesPanel,
  objects: ObjectsPanel,
  tools: ToolsPanel,
};

/** The component for one panel, or a build-time failure naming the missing step. */
export function staticPanelOf(id: PanelId): ComponentType<PanelProps> {
  const Panel = STATIC_PANELS[id];
  if (!Panel) {
    throw new Error(
      `the "${id}" panel has no static renderer: the timeline can only serve panels that render without a browser`,
    );
  }
  return Panel;
}
