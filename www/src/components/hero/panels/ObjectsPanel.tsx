import { useState } from "react";
import { Search } from "lucide-react";
import {
  demoObjects,
  objectTypeLabels,
  objectTypes,
  type DemoObjectItem,
  type ObjectType,
} from "../demoData";

/**
 * Objects: functions, triggers, sequences, enums and extensions.
 *
 * The object-type control is a real `<select>` over the demo's own object
 * types — the defect this replaces was a dropdown-shaped button that could not
 * change the list. The search field filters the list, and the detail view shows
 * the definition the application shows.
 *
 * Ticket 13 adds what the application has beyond this: create/edit/drop staged
 * through the changes queue, DDL copy, and the dependency view.
 */

function DetailRow({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline gap-2 border-b border-[var(--border)] px-3 py-1.5">
      <span className="w-24 shrink-0 text-[10px] text-[var(--text-muted)]">{label}</span>
      <span
        className={`min-w-0 truncate font-mono text-[11px] ${
          accent ? "text-[var(--accent)]" : "text-[var(--text)]"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function ObjectDetail({ type, item }: { type: ObjectType; item: DemoObjectItem }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="border-b border-[var(--border)] px-3 py-1.5">
        <span className="font-mono text-[11px] text-[var(--text)]">{item.name}</span>
        {item.signature && (
          <span className="ml-1 font-mono text-[10px] text-[var(--text-muted)]">
            {item.signature}
          </span>
        )}
      </div>

      {item.detail.map((row) => (
        <DetailRow
          key={row.label}
          label={row.label}
          value={row.value}
          accent={row.accent}
        />
      ))}

      {item.labels && item.labels.length > 0 && (
        <div className="px-3 py-2">
          <p className="text-[9px] uppercase tracking-wide text-[var(--text-subtle)]">
            Labels · {item.labels.length}
          </p>
          <ol className="mt-1 space-y-0.5">
            {item.labels.map((label, index) => (
              <li key={label} className="flex gap-2 text-[11px]">
                <span className="w-4 text-[9px] text-[var(--text-subtle)]">#{index + 1}</span>
                <span className="font-mono text-[var(--text)]">{label}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {item.source && (
        <>
          <div className="border-y border-[var(--border)] px-3 py-1.5">
            <span className="text-[9px] uppercase tracking-wide text-[var(--text-subtle)]">
              Source · {objectTypeLabels[type]}
            </span>
          </div>
          <pre className="whitespace-pre-wrap break-all p-3 font-mono text-[10px] leading-relaxed text-[var(--text)]">
            {item.source}
          </pre>
        </>
      )}
    </div>
  );
}

export default function ObjectsPanel() {
  const [type, setType] = useState<ObjectType>("functions");
  const [selected, setSelected] = useState(demoObjects.functions[0]?.name ?? "");
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState("");

  const items = demoObjects[type];
  const wanted = filter.trim().toLowerCase();
  const shown = items.filter((item) => !wanted || item.name.toLowerCase().includes(wanted));
  const current = items.find((item) => item.name === selected) ?? items[0];

  return (
    <section
      role="region"
      aria-label="Objects panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row"
    >
      <div className="flex max-h-48 shrink-0 flex-col overflow-hidden border-b border-[var(--border)] md:max-h-none md:w-56 md:border-b-0 md:border-r">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
          <span className="text-[11px] font-medium text-[var(--text-muted)]">Objects</span>
          <button
            type="button"
            aria-label={searching ? "Close object search" : "Search objects"}
            aria-pressed={searching}
            onClick={() => {
              setSearching((previous) => !previous);
              setFilter("");
            }}
            className={`flex h-5 w-5 items-center justify-center rounded ${
              searching
                ? "text-[var(--accent)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <Search size={11} />
          </button>
        </div>

        <div className="shrink-0 border-b border-[var(--border)] px-3 py-1.5">
          <select
            aria-label="Object type"
            value={type}
            onChange={(event) => {
              const next = event.target.value as ObjectType;
              setType(next);
              setSelected(demoObjects[next][0]?.name ?? "");
            }}
            className="w-full rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-1 text-[10px] text-[var(--text)] outline-none"
          >
            {objectTypes.map((option) => (
              <option key={option} value={option}>
                {objectTypeLabels[option]}
              </option>
            ))}
          </select>
        </div>

        {searching && (
          <div className="shrink-0 border-b border-[var(--border)] px-3 py-1">
            <input
              autoFocus
              aria-label="Filter objects"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter objects…"
              className="w-full bg-transparent text-[11px] text-[var(--text)] outline-none placeholder:text-[var(--text-subtle)]"
            />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {shown.length === 0 && (
            <p className="px-3 py-2 text-[11px] text-[var(--text-muted)]">No object matches.</p>
          )}
          {shown.map((item) => (
            <button
              key={item.name}
              type="button"
              aria-label={item.name}
              aria-current={current?.name === item.name ? "true" : undefined}
              onClick={() => setSelected(item.name)}
              className={`flex w-full items-baseline gap-1.5 px-3 py-1 text-left ${
                current?.name === item.name
                  ? "bg-[var(--surface-raised)] text-[var(--accent)]"
                  : "text-[var(--text)] hover:bg-[var(--surface-raised)]"
              }`}
            >
              <span className="min-w-0 flex-1 truncate font-mono text-[10px]">{item.name}</span>
              {item.signature && (
                <span className="shrink-0 text-[9px] text-[var(--text-subtle)]">
                  {item.signature}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {current ? (
          <ObjectDetail type={type} item={current} />
        ) : (
          <p className="p-3 text-[11px] text-[var(--text-muted)]">No object selected.</p>
        )}
      </div>
    </section>
  );
}
