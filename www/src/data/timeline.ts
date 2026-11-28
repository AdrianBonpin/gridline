/**
 * The feature timeline, as data.
 *
 * A step names **a Guided Tour stop**, not a panel and not a caption: the panel,
 * the label and the one-line caption are read from `TOUR_STOPS` when this table
 * is built, so the timeline cannot drift from the tour it illustrates and cannot
 * grow a second copy of a panel's markup. A step adds only what the tour does not
 * have — its own heading, and which static state of the replica to show.
 *
 * `scene` is presentation state for the **served** panel, not interactivity: the
 * timeline's panels are server-rendered (see `components/timeline/`), so the
 * query step shows an answer and the changes step shows a staged edit without a
 * script having to run first.
 *
 * The visualizer is deliberately absent. Its diagram is a client-only render
 * (`@xyflow/react` behind `React.lazy`), so a static step would serve the
 * loading sentence rather than the panel. The Guided Tour keeps the visualizer;
 * the timeline walks the panels that are real in the served HTML.
 */
import { stopById } from "../components/tour/stops";
import type { PanelId, StopId } from "../components/tour/types";

/** The replica state a served step illustrates. */
export type TimelineScene = "default" | "query" | "staged";

export interface TimelineStep {
  /** Stable step identity, also the tour stop it reuses. */
  id: StopId;
  /** The Guided Tour stop whose panel and caption this step borrows. */
  stop: StopId;
  /** The stop's panel, read from the tour rather than restated here. */
  panel: PanelId;
  /** The stop's label, read from the tour. */
  label: string;
  /** The step's heading — the one line the timeline adds. */
  title: string;
  /** The stop's caption, read from the tour. */
  caption: string;
  /** Which state of the demo replica the served panel shows. */
  scene: TimelineScene;
}

/** The walk, in order: browse, query, protect, inspect, operate. */
const WALK: ReadonlyArray<{ stop: StopId; title: string; scene?: TimelineScene }> = [
  { stop: "home", title: "Every connection in one place" },
  { stop: "explorer", title: "A schema tree that opens its rows" },
  { stop: "query", title: "Run a statement, read its own answer", scene: "query" },
  { stop: "changes", title: "Nothing is written by accident", scene: "staged" },
  { stop: "objects", title: "Every object, with its definition" },
  { stop: "tools", title: "Backup, restore, and sync" },
];

export const TIMELINE_STEPS: readonly TimelineStep[] = WALK.map((step) => {
  const stop = stopById(step.stop);
  return {
    id: step.stop,
    stop: step.stop,
    panel: stop.panel,
    label: stop.label,
    title: step.title,
    caption: stop.caption,
    scene: step.scene ?? "default",
  };
});
