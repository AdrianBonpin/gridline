import { PANELS } from "./panels";
import PanelSlot from "./panels/PanelSlot";
import ReplicaRail from "./ReplicaRail";
import { stopById } from "../tour/stops";
import type { StopId, Workspace } from "../tour/types";

/**
 * The Demo Replica's window: a title bar, the application's navigation rail, and
 * the panel the current stop shows.
 *
 * **The shape is a ratio.** The window is a 16:9 screen — the shape of the
 * desktop window the replica is a picture of — driven by the width the section
 * already gives it (`max-w-6xl`), not by a pixel height that belonged to no
 * window. The ratio is the box's own CSS, so the space is reserved from the served
 * markup and nothing shifts when the island hydrates.
 *
 * **One stated deviation, on a narrow viewport.** 16:9 of a 342px-wide phone is
 * 192px — less than the 384px the replica already shipped as its compact height,
 * and too short to show a panel's own toolbar and a row of data at once. A taller
 * *ratio* below `md` cannot fix that either: the same rule would make the window
 * ~900px tall at 767px wide, and the jump at the breakpoint would be worse than
 * the problem. So the ratio keeps a **floor** instead: on a phone the window is
 * that tall, and the ratio takes over again as soon as the width gives that height
 * by itself.
 *
 * The floor is 34rem (544px), raised from the 24rem the compact window used to
 * be, and the number is measured rather than chosen. Below `md` the rail lies
 * across the top (`ReplicaRail.tsx`) and the panel is a column: a title bar
 * (32px), the rail strip (44px), then whatever the panel needs. The Explorer is
 * the tallest of them — a tree pane, the tab bar, the query toolbar, a 96px
 * editor and the result area — and at 24rem the result area was cut off by the
 * window's own `overflow-hidden`, which is the clipping this floor exists to
 * remove. 480px is the height at which every panel's chrome fits with its
 * scrolling region intact; below that, content scrolls *inside* a region instead
 * of being clipped by the frame. It is a floor, not a fixed height — nothing
 * about the shape is pinned above it.
 *
 * **The rail is the app's, and only where the app has one.** In `App.tsx` the Home
 * screen is the whole window — no shell, no rail — while every DB-viewer view is
 * drawn beside `DbViewerSidebar`. So the rail is rendered for every stop except
 * the Home panel, and on Home the panel takes the window's full width
 * (`ReplicaRail.tsx` is the rail itself; this is where the decision lives).
 *
 * The rail is also the replica's own navigation, not the tour's: clicking Explorer
 * or Home is a visitor exploring, wired to the same stop state so the caption
 * under the window never describes a panel that is not on screen. The tour's own
 * chrome — stop picker, caption, next step — stays outside the box, so a ratio can
 * never clip it.
 */

interface ReplicaWindowProps {
  stopId: StopId;
  workspace: Workspace;
  onSelectStop(id: StopId): void;
}

export default function ReplicaWindow({ stopId, workspace, onSelectStop }: ReplicaWindowProps) {
  const stop = stopById(stopId);
  // The Home panel is a whole screen in the application, so it gets the window to
  // itself. Derived from the panel rather than the stop id, so a second stop
  // showing Home would get the same treatment.
  const showsRail = stop.panel !== "home";

  return (
    <div
      // The hook the tours' own tests find the box by, since jsdom lays nothing
      // out: `tour/ReplicaWindow.test.tsx` holds the ratio, the scroll chain and
      // the "chrome is outside" rule on this element.
      data-replica-window=""
      className="flex w-full aspect-[16/9] min-h-96 max-md:min-h-[34rem] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--canvas)] text-left"
    >
      <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-[var(--border)] px-3">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--border)]" />
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--border)]" />
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--border)]" />
        <span className="ml-1 min-w-0 truncate font-mono text-[10px] text-[var(--text-muted)]">
          gridline · {workspace.activeConnection}
        </span>
      </div>

      {/* The body is a column on a phone (rail across the top, panel under it)
          and a row from `md` up (rail beside the panel), which is what
          `ReplicaRail.tsx`'s two layouts expect. */}
      <div className="flex min-h-0 flex-1 max-md:flex-col md:flex-row">
        {showsRail && <ReplicaRail stopId={stopId} onSelectStop={onSelectStop} />}

        {/* The panel's own width, declared for the panel's container queries.
            The panels split into panes only when their box is wide enough; in
            this window it always is (≥662px whenever `md` is on), so the
            replica keeps exactly the desktop layout it shows in the app. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col @container">
          {/* Keyed by panel: switching stops starts a fresh pending/failure state,
              so one panel's failed chunk is never reported for another. */}
          <PanelSlot
            key={stop.panel}
            label={stop.label}
            source={PANELS[stop.panel]}
            workspace={workspace}
            onSelectStop={onSelectStop}
          />
        </div>
      </div>
    </div>
  );
}
