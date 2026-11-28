/**
 * The tour's stop list, as data.
 *
 * A stop is an id, the label a visitor reads, the caption that explains the
 * panel, and the panel it shows. The Guided Tour renders this array in order —
 * it has no per-stop code anywhere — so adding, removing or reordering a stop is
 * an edit here plus, for a brand-new panel, one line in the panel registry.
 *
 * Two stops sharing one panel, or a panel shown by no stop, are both representable;
 * neither is used today.
 */
import type { StopId, TourStop } from "./types";

export const TOUR_STOPS: readonly TourStop[] = [
  {
    id: "home",
    label: "Home",
    panel: "home",
    caption:
      "Every connection you have saved, grouped by folder, with the ones you star kept at the top.",
  },
  {
    id: "explorer",
    label: "Explorer",
    panel: "explorer",
    caption:
      "The schema tree, tables opened as tabs, and the rows a table actually holds.",
  },
  {
    id: "query",
    label: "Query editor",
    panel: "query",
    caption:
      "Write SQL, run it, and read the result in the same grid the table view uses.",
  },
  {
    id: "changes",
    label: "Changes",
    panel: "changes",
    caption:
      "An edit waits in a queue until you apply it, so nothing is written by accident.",
  },
  {
    id: "visualizer",
    label: "Schema visualizer",
    panel: "visualizer",
    caption:
      "The demo schema's tables and foreign keys, drawn from the same data the tree reads.",
  },
  {
    id: "objects",
    label: "Objects",
    panel: "objects",
    caption:
      "Functions, triggers, sequences, enums and extensions, each with its definition.",
  },
  {
    id: "tools",
    label: "Tools",
    panel: "tools",
    caption:
      "Backup, restore and sync, with the command Gridline would run shown before it runs.",
  },
];

/**
 * The stops the replica's own navigation rail offers, in rail order. The
 * changes queue is reached from the tab bar, as it is in the application, so it
 * is not a rail destination.
 */
export const REPLICA_NAV: readonly StopId[] = [
  "home",
  "explorer",
  "query",
  "visualizer",
  "objects",
  "tools",
];

export function stopById(id: StopId): TourStop {
  const stop = TOUR_STOPS.find((candidate) => candidate.id === id);
  if (!stop) throw new Error(`the Guided Tour has no stop with id "${id}"`);
  return stop;
}

export function stopIndex(id: StopId): number {
  return TOUR_STOPS.findIndex((candidate) => candidate.id === id);
}

/** The scripted next stop. It wraps, so the last stop's step is not inert. */
export function nextStopOf(id: StopId): TourStop | null {
  if (TOUR_STOPS.length === 0) return null;
  const index = stopIndex(id);
  if (index === -1) return TOUR_STOPS[0];
  return TOUR_STOPS[(index + 1) % TOUR_STOPS.length];
}

/** The stop before this one, or `null` at the start of the tour. */
export function previousStopOf(id: StopId): TourStop | null {
  const index = stopIndex(id);
  return index > 0 ? TOUR_STOPS[index - 1] : null;
}
