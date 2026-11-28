import {
  Boxes,
  Database,
  DatabaseBackup,
  Home,
  Share2,
  Terminal,
  type LucideIcon,
} from "lucide-react";
import { PANELS } from "./panels";
import PanelSlot from "./panels/PanelSlot";
import { REPLICA_NAV, stopById } from "../tour/stops";
import type { StopId, Workspace } from "../tour/types";

/**
 * The Demo Replica's window: title bar, navigation rail, and the panel the
 * current stop shows.
 *
 * The rail is the replica's own navigation, not the tour's — clicking Explorer
 * or Objects is a visitor exploring, and it is wired to the same stop state so
 * the caption under the window never describes a panel that is not on screen.
 *
 * Layout is one element for every viewport: the rail is a labelled strip above
 * the panel on a narrow screen and an icon column beside it from `md` up, and
 * the panel stacks the same way. There is no second, mobile-only copy of the
 * replica, which is what the old hero shipped (an island that never hydrated
 * under `md`, plus a screenshot).
 */

const RAIL_ICONS: Record<StopId, LucideIcon> = {
  home: Home,
  explorer: Database,
  query: Terminal,
  changes: DatabaseBackup,
  visualizer: Share2,
  objects: Boxes,
  tools: DatabaseBackup,
};

interface ReplicaWindowProps {
  stopId: StopId;
  workspace: Workspace;
  onSelectStop(id: StopId): void;
}

export default function ReplicaWindow({ stopId, workspace, onSelectStop }: ReplicaWindowProps) {
  const stop = stopById(stopId);

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--canvas)] text-left">
      <div className="flex h-8 items-center gap-1.5 border-b border-[var(--border)] px-3">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--border)]" />
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--border)]" />
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--border)]" />
        <span className="ml-1 min-w-0 truncate font-mono text-[10px] text-[var(--text-muted)]">
          gridline · {workspace.activeConnection}
        </span>
      </div>

      <div className="flex h-96 flex-col md:h-120 md:flex-row">
        <nav
          aria-label="Demo replica navigation"
          className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[var(--border)] p-1.5 md:w-12 md:flex-col md:flex-nowrap md:items-stretch md:border-b-0 md:border-r"
        >
          {REPLICA_NAV.map((id) => {
            const item = stopById(id);
            const Icon = RAIL_ICONS[id];
            const active = id === stopId;
            return (
              <button
                key={id}
                type="button"
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                title={item.label}
                onClick={() => onSelectStop(id)}
                className={`flex shrink-0 items-center gap-1.5 rounded px-2 py-1 text-[10px] md:justify-center ${
                  active
                    ? "bg-[var(--surface-raised)] text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                }`}
              >
                <Icon size={12} />
                <span className="md:hidden">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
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
