import { ListChecks, Play, Table2, X } from "lucide-react";
import type { WorkspaceTab } from "../../tour/types";

/**
 * The replica's tab bar: opened tables and query tabs, the way to open a new
 * query, and the way in and out of the changes queue.
 *
 * Every tab carries its own selection, active cell and sort (see `TabView`), so
 * clicking between two tabs never shows one tab's selection inside the other.
 * The queue control is here rather than in the rail because that is where the
 * application puts it: it is the workspace's own control, it reports whether the
 * queue is open (`aria-expanded`, and the `changes-queue` region it controls),
 * and it is a plain button, so it is in the tab order and Enter/Space work.
 * The panel that shows the queue renders this same bar with `changesOpen`, which
 * is what makes the same control close the queue it opened.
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
    <div className="flex shrink-0 items-stretch border-b border-[var(--border)]">
      <div
        role="tablist"
        aria-label="Open tabs"
        className="flex min-w-0 flex-1 items-stretch overflow-x-auto"
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          const Icon = tab.kind === "query" ? Play : Table2;
          return (
            <div
              key={tab.id}
              className={`flex shrink-0 items-center border-r border-[var(--border)] ${
                active ? "bg-[var(--surface-raised)]" : ""
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelect(tab.id)}
                className={`flex items-center gap-1.5 py-2 pl-3 pr-1 text-[11px] ${
                  active ? "text-[var(--text)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <Icon size={10} className="shrink-0" />
                <span className="max-w-32 truncate">{tab.title}</span>
              </button>
              <button
                type="button"
                aria-label={`Close ${tab.title}`}
                onClick={() => onClose(tab.id)}
                className="mr-1.5 flex h-4 w-4 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              >
                <X size={10} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center gap-1 border-l border-[var(--border)] px-1.5">
        <button
          type="button"
          aria-label="New query tab"
          onClick={onNewQuery}
          className="flex items-center gap-1 rounded px-1.5 py-1 text-[10px] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
        >
          <Play size={10} />
          <span aria-hidden="true">Query</span>
        </button>
        <button
          type="button"
          aria-label={changesOpen ? "Close the changes queue" : "Open the changes queue"}
          aria-expanded={changesOpen}
          aria-controls={changesQueueId}
          title="Changes"
          onClick={onOpenChanges}
          className={`flex items-center gap-1 rounded px-1.5 py-1 text-[10px] ${
            changes > 0
              ? "text-[var(--accent)]"
              : "text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text)]"
          }`}
        >
          <ListChecks size={10} />
          <span aria-hidden="true">{changes}</span>
        </button>
      </div>
    </div>
  );
}
