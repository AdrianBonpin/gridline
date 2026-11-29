import {
  Boxes,
  Clock,
  Database,
  DatabaseBackup,
  Home,
  Share2,
  type LucideIcon,
} from "lucide-react";
import { REPLICA_NAV } from "../tour/stops";
import type { StopId } from "../tour/types";

/**
 * The replica's navigation rail: the application's `DbViewerSidebar`.
 *
 * Two things about it are the app's, not the site's:
 *
 * 1. **It belongs to the DB viewer.** `App.tsx` renders `HomeScreen` as a whole
 *    screen — search, saved connections, folders, cards, no shell — and the rail
 *    is drawn only for the views inside the viewer. So `ReplicaWindow` renders
 *    this component on every stop *except* Home, where the Home panel takes the
 *    window's full width. The constraint lives there, because the window is what
 *    chooses whether it has a rail; this file is only the rail.
 * 2. **Its items are the app's.** `DbViewerSidebar` puts Explorer, Queries,
 *    Schema Visualizer, Objects and Tools in a top group and Home at the bottom,
 *    as a narrow `w-14` column of `w-8 h-8` icon buttons: the active one
 *    `text-accent`, the rest `text-text-muted` until hover, and the label reachable
 *    as the button's accessible name and tooltip (the app uses its own `Tooltip`
 *    component, which the replica does not ship — `title` and `aria-label` carry
 *    the same two jobs here).
 *
 * **Settings is deliberately absent.** The app's bottom group is Home, Settings;
 * the replica has no Settings screen, and a rail button that opens nothing is
 * exactly the inert control `TourIsland.test.tsx` fails the tour for. It comes
 * back with the screen, not before it.
 *
 * The destinations are *derived* from the tour's stops (`REPLICA_NAV`, itself
 * derived from each stop's `rail` flag), so the rail cannot offer a stop the tour
 * does not have. This file adds only the app's labels and grouping.
 *
 * **The rail turns on its side on a phone.** A 56px column of icons beside a
 * 342px window costs the panel one sixth of the width it has, and width is what a
 * narrow replica has least of; laid across the top instead (the same buttons, the
 * same order, the same accessible names) it costs 44px of height and gives the
 * panel the whole window. Nothing is dropped to make room: every destination the
 * app's rail offers is still one control, and the strip wraps nothing because six
 * 32px buttons fit 342px.
 */
export interface RailItem {
  /** The stop this rail button shows. */
  id: StopId;
  /** The application's own label for it, which is what a visitor reads. */
  label: string;
  icon: LucideIcon;
}

/**
 * The application's rail, in its order: `DbViewerSidebar`'s top group, then its
 * bottom group.
 *
 * The labels are the app's, which is why "Queries" opens the stop the tour calls
 * "Query editor" — the rail is the app's chrome and says what the app says.
 */
const APP_RAIL: readonly RailItem[] = [
  { id: "explorer", label: "Explorer", icon: Database },
  { id: "query", label: "Queries", icon: Clock },
  { id: "visualizer", label: "Schema Visualizer", icon: Share2 },
  { id: "objects", label: "Objects", icon: Boxes },
  { id: "tools", label: "Tools", icon: DatabaseBackup },
];

/** `DbViewerSidebar`'s bottom group, minus the Settings screen the replica lacks. */
const APP_RAIL_BOTTOM: readonly RailItem[] = [{ id: "home", label: "Home", icon: Home }];

const onRail = (item: RailItem) => REPLICA_NAV.includes(item.id);

/**
 * The rail as drawn: the app's top group above, its bottom group pinned under it.
 * Filtering both by the stop list is what keeps the two in step — a stop the tour
 * does not offer renders no button — and `ReplicaRail.test.tsx` fails if the app's
 * items stop matching the stops they point at.
 */
const RAIL_TOP: readonly RailItem[] = APP_RAIL.filter(onRail);
const RAIL_BOTTOM: readonly RailItem[] = APP_RAIL_BOTTOM.filter(onRail);

/** Every destination the rail offers, in the order it draws them. */
export const RAIL_ITEMS: readonly RailItem[] = [...RAIL_TOP, ...RAIL_BOTTOM];

/**
 * The rail's active destination is painted in the accent as **text**, so it reads
 * `--accent` (the value that clears WCAG AA) while its focus ring, which is a
 * shape rather than a letter, reads `--accent-decoration`.
 */
const ITEM_BASE =
  "w-8 h-8 flex items-center justify-center rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent-decoration)]/50";
const ITEM_ACTIVE = "text-[var(--accent)]";
const ITEM_INACTIVE =
  "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-raised)]";

export interface ReplicaRailProps {
  /** The stop on screen, so the rail can mark it. */
  stopId: StopId;
  onSelectStop(id: StopId): void;
}

export default function ReplicaRail({ stopId, onSelectStop }: ReplicaRailProps) {
  const item = (entry: RailItem) => {
    const active = entry.id === stopId;
    const Icon = entry.icon;
    return (
      <button
        key={entry.id}
        type="button"
        aria-label={entry.label}
        aria-current={active ? "page" : undefined}
        title={entry.label}
        onClick={() => onSelectStop(entry.id)}
        className={`${ITEM_BASE} ${active ? ITEM_ACTIVE : ITEM_INACTIVE}`}
      >
        <Icon size={16} aria-hidden="true" />
      </button>
    );
  };

  return (
    <nav
      aria-label="Demo replica navigation"
      className="flex w-full shrink-0 flex-row items-center gap-1 border-b border-[var(--border)] px-2 py-1.5 md:w-14 md:flex-col md:gap-2 md:border-b-0 md:border-r md:px-0 md:py-3"
    >
      <div className="flex flex-1 flex-row items-center gap-1 md:flex-none md:flex-col md:gap-2">
        {RAIL_TOP.map(item)}
      </div>
      <div className="flex flex-row items-center gap-1 md:flex-col md:gap-2">{RAIL_BOTTOM.map(item)}</div>
    </nav>
  );
}
