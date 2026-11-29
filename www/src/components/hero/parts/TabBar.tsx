import { ListChecks, Play, Table2, X } from "lucide-react";
import type { WorkspaceTab } from "../../tour/types";

/**
 * The replica's tab bar, ported from `desktop/src/components/db-viewer/TabBar.tsx`.
 *
 * The app's tab strip is `h-9`, its tabs are `px-3 text-sm` with a 1px right
 * border, the active tab is drawn on the canvas colour (`bg-canvas text-text`)
 * so it reads as continuous with the content below it, and the two workspace
 * actions sit on the right behind `border-l`: **Query** as the one accent button
 * in the strip, and **Changes** as an outlined surface button that turns amber
 * (`text-amber-400 border-amber-500 bg-amber-500/10`) with an amber count pill
 * when the queue holds work.
 *
 * Every prop and every behaviour is the replica's own, unchanged: each tab keeps
 * its own selection, active cell and sort (see `TabWorkspace`), the queue control
 * reports what it toggles (`aria-expanded`, `aria-controls`), it is a native
 * button so Enter/Space work, and the panel that shows the queue renders this
 * same bar with `changesOpen` — which is what makes one control open and close
 * it. Two departing class strings, both stated:
 *
 * - the app puts `role="tab"` on the element that also holds the close button,
 *   which nests a button inside a tab; the replica keeps the label and the close
 *   control as siblings, because the tour's tests address them separately and a
 *   nested control inside a tab is not something to reproduce;
 * - the app's tabs are drag-reorderable (`@dnd-kit/sortable`). That is a library
 *   the page's budget has no room for, and reordering is not a claim the replica
 *   makes, so the strip is not draggable.
 *
 * **In a served copy the strip wraps, and it is marked to say so.** The bar and
 * its tab list carry `.replica-wraps-row`: `inert` takes the pointer, so the
 * strip's `overflow-x` scroll is a scroller nobody can use, and a copy would cut
 * a tab at the frame's edge. `global.css` gives the marker its meaning — the tab
 * list takes its own line (its `flex-1` basis would otherwise absorb the shrink
 * and slice a tab), the action group drops below it, and the bar gives up its
 * fixed height so the second line is a line and not an overflow. The marker is
 * inert outside a copy: the live replica keeps one 36px row and its scroller.
 */

interface TabBarProps {
  tabs: WorkspaceTab[];
  activeTabId: string;
  changes: number;
  /** Whether the changes queue this control toggles is on screen. */
  changesOpen?: boolean;
  /** The id of the queue region this control reports; the tour's own by default. */
  changesQueueId?: string;
  onSelect(tabId: string): void;
  onClose(tabId: string): void;
  onNewQuery(): void;
  /** Open the queue when it is closed, close it when it is open. */
  onOpenChanges(): void;
}

export default function TabBar({
  tabs,
  activeTabId,
  changes,
  changesOpen = false,
  changesQueueId = "changes-queue",
  onSelect,
  onClose,
  onNewQuery,
  onOpenChanges,
}: TabBarProps) {
  return (
    <div className="replica-wraps-row flex h-9 items-stretch border-b border-border">
      {/* Left: open tabs (scrollable) */}
      {/* Below `md` the strip wraps rather than scrolling. Two tabs and the two
          workspace actions do fit a 342px window, but not the 292px one the
          timeline's cards give a replica — and there the strip's own scroll cut a
          tab in half at the frame's edge. Wrapping keeps every tab whole, and the
          scroll stays for the one case wrapping cannot fix: a single tab wider
          than the strip. */}
      <div
        role="tablist"
        aria-label="Open tabs"
        className="replica-scroller replica-wraps-row flex flex-1 min-w-0 items-stretch overflow-x-auto max-md:flex-wrap"
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          const Icon = tab.kind === "query" ? Play : Table2;
          return (
            <div
              key={tab.id}
              className={`group flex shrink-0 items-center border-r border-border ${
                active ? "bg-canvas" : ""
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelect(tab.id)}
                className={`flex items-center py-1 pl-3 pr-1 text-sm transition-colors ${
                  active ? "text-text" : "text-text-muted hover:text-text"
                }`}
              >
                <Icon className="mr-1.5 inline h-3.5 w-3.5 -mt-0.5 text-current" />
                <span className="max-w-32 truncate">{tab.title}</span>
              </button>
              <button
                type="button"
                aria-label={`Close ${tab.title}`}
                onClick={() => onClose(tab.id)}
                className="mr-2 rounded p-0.5 opacity-60 transition-opacity hover:bg-surface-raised hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Right: fixed actions */}
      <div className="flex shrink-0 items-center gap-1.5 border-l border-border px-2">
        <button
          type="button"
          aria-label="New query tab"
          onClick={onNewQuery}
          className="flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover cursor-pointer"
        >
          <Play className="h-3 w-3 fill-current" />
          Query
        </button>
        <button
          type="button"
          aria-label={changesOpen ? "Close the changes queue" : "Open the changes queue"}
          aria-expanded={changesOpen}
          aria-controls={changesQueueId}
          title="Changes queue"
          onClick={onOpenChanges}
          className={`flex items-center gap-1.5 rounded-md border bg-surface px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
            changes > 0
              ? "text-amber-400 border-amber-500 bg-amber-500/10 hover:bg-amber-500/20"
              : "border-border text-text-muted hover:text-text hover:bg-surface-raised"
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          {changes > 0 && (
            <span className="inline-flex items-center justify-center min-w-[16px] h-4 rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
              {changes}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
