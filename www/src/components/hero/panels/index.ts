import type { ComponentType } from "react";
import type { PanelId, PanelProps } from "../../tour/types";
import HomePanel from "./HomePanel";
import ExplorerPanel from "./ExplorerPanel";
import QueryPanel from "./QueryPanel";
import ChangesPanel from "./ChangesPanel";
import VisualizerPanel from "./VisualizerPanel";
import ObjectsPanel from "./ObjectsPanel";
import ToolsPanel from "./ToolsPanel";

/**
 * The panel registry: the only place a stop's `panel` id is joined to a
 * component.
 *
 * A new panel is a new module plus one line here; the tour's layout, its caption
 * bar and its navigation never change. The record is total over `PanelId`, so a
 * stop that names a panel nobody wrote fails to compile rather than rendering
 * nothing.
 *
 * What this map holds is always a panel's *shell*. A panel whose own weight is
 * real — the schema visualizer's diagram is the only one today — keeps it behind
 * a `React.lazy` import inside the panel module, so the shell is in the island's
 * initial JavaScript (it must be: the registry is synchronous) while the library
 * is fetched on the panel's first display. `hero/panels/visualizer/
 * lazy-chunk.test.ts` measures that against the built site.
 */
export const PANELS: Record<PanelId, ComponentType<PanelProps>> = {
  home: HomePanel,
  explorer: ExplorerPanel,
  query: QueryPanel,
  changes: ChangesPanel,
  visualizer: VisualizerPanel,
  objects: ObjectsPanel,
  tools: ToolsPanel,
};
