import { useState } from "react";
import { ArrowUpRight, Database, Folder, Home, Star } from "lucide-react";
import {
  dbTypeLabels,
  demoConnections,
  demoFolders,
  type DemoConnection,
} from "../demoData";
import type { PanelProps } from "../../tour/types";

/**
 * Home: the saved connections, grouped by folder, with the starred ones kept
 * at the top. This is the stop that used to be unreachable, and the reason the
 * rail has a Home destination at all.
 *
 * Real here: the filter, the folder drill-down, the star toggles, and opening a
 * connection (it labels the replica's window and shows the demo schema). Ticket
 * 13 and the connection-form work add the parts the application has and this
 * does not: drag-to-folder, tag filters, the ⋮ actions menu, and per-card
 * connection tests.
 */

export default function HomePanel({ workspace, onSelectStop }: PanelProps) {
  const [folder, setFolder] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [starred, setStarred] = useState<string[]>(
    demoConnections.filter((connection) => connection.favorite).map((connection) => connection.id),
  );

  const wanted = filter.trim().toLowerCase();
  const matches = (connection: DemoConnection) =>
    !wanted ||
    connection.name.toLowerCase().includes(wanted) ||
    connection.host.toLowerCase().includes(wanted) ||
    connection.tags.some((tag) => tag.includes(wanted));

  const visible = demoConnections.filter(matches);
  const toggleStar = (id: string) =>
    setStarred((previous) =>
      previous.includes(id) ? previous.filter((entry) => entry !== id) : [...previous, id],
    );

  const open = (connection: DemoConnection) => {
    workspace.openConnection(connection.name);
    onSelectStop("explorer");
  };

  const cards = (connections: DemoConnection[]) => (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {connections.map((connection) => {
        const isStarred = starred.includes(connection.id);
        return (
          <article
            key={connection.id}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2"
          >
            <div className="flex items-start gap-2">
              <Database size={12} className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] text-[var(--text)]">{connection.name}</p>
                <p className="truncate text-[9px] text-[var(--text-muted)]">
                  {dbTypeLabels[connection.db_type]} · {connection.host}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <span className="rounded border border-[var(--border)] px-1 text-[9px] text-[var(--text-muted)]">
                    {connection.environment}
                  </span>
                  {connection.tags.map((tag) => (
                    <span key={tag} className="text-[9px] text-[var(--text-subtle)]">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                aria-label={`${isStarred ? "Unstar" : "Star"} ${connection.name}`}
                aria-pressed={isStarred}
                onClick={() => toggleStar(connection.id)}
                className={`shrink-0 rounded p-0.5 ${
                  isStarred ? "text-[var(--accent)]" : "text-[var(--text-subtle)] hover:text-[var(--text)]"
                }`}
              >
                <Star size={11} fill={isStarred ? "currentColor" : "none"} />
              </button>
            </div>
            <button
              type="button"
              aria-label={`Open ${connection.name}`}
              onClick={() => open(connection)}
              className="mt-2 flex w-full items-center justify-between rounded border border-[var(--border)] px-1.5 py-1 text-[9px] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
            >
              Open in Explorer
              <ArrowUpRight size={9} />
            </button>
          </article>
        );
      })}
    </div>
  );

  return (
    <section
      role="region"
      aria-label="Home panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] px-3 py-2">
        <Home size={12} className="text-[var(--text-muted)]" />
        <span className="text-[11px] text-[var(--text-muted)]">Connections</span>
        <input
          aria-label="Search connections"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Search connections…"
          className="ml-auto w-32 rounded border border-[var(--border)] bg-transparent px-2 py-1 text-[10px] text-[var(--text)] outline-none placeholder:text-[var(--text-subtle)] focus:border-[var(--accent)] md:w-48"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {folder ? (
          <div className="space-y-2">
            <button
              type="button"
              aria-label="Back to all connections"
              onClick={() => setFolder(null)}
              className="flex items-center gap-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              ← All connections
            </button>
            <p className="flex items-center gap-1.5 text-[11px] text-[var(--text)]">
              <Folder size={11} className="text-[var(--text-muted)]" />
              {folder}
            </p>
            {visible.filter((connection) => connection.folder === folder).length === 0 ? (
              <p className="text-[10px] text-[var(--text-muted)]">No connection matches here.</p>
            ) : (
              cards(visible.filter((connection) => connection.folder === folder))
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {visible.filter((connection) => starred.includes(connection.id)).length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-medium text-[var(--text-muted)]">Starred</p>
                {cards(visible.filter((connection) => starred.includes(connection.id)))}
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-[10px] font-medium text-[var(--text-muted)]">Folders</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {demoFolders.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-label={`Open ${name} folder`}
                    onClick={() => setFolder(name)}
                    className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <span className="flex items-center gap-1.5">
                      <Folder size={11} className="text-[var(--text-muted)]" />
                      {name}
                    </span>
                    <span className="text-[9px] text-[var(--text-subtle)]">
                      {demoConnections.filter((connection) => connection.folder === name).length}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {visible.filter((connection) => connection.folder === null).length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-medium text-[var(--text-muted)]">Unfiled</p>
                {cards(visible.filter((connection) => connection.folder === null))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
