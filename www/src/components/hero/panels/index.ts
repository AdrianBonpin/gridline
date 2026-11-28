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
