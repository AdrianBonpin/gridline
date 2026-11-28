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
 * types, in the title position the application puts it: changing it switches
 * the list *and* the detail, because the detail renders the selected object of
 * the selected type — never the previous type's object.
 *
 * The detail's structure follows `desktop/src/components/db-viewer/objects/
 * ObjectDetail.tsx`: the type's own section heading ("Signature" for a
 * function, "Sequence Values" for a sequence), its `label: value` rows, a
 * function's numbered arguments, an enum's numbered labels, and the source or
 * definition the type has. The replica's window is narrower than the app's, so
 * the rows are one column instead of the app's paired columns; the field set
 * and the labels are the app's.
 *
 * Everything the panel renders works: the type control, the search field and
 * the list all change the view. The application's create/edit/drop (staged
 * through the changes queue) and dependency view are not reproduced here —
 * they need a queue and a server, and a stub for them would be the inert
 * control this ticket removed.
 */

/** The heading each type's field rows sit under, as the application labels it. */
const FIELD_SECTION: Record<ObjectType, string> = {
  functions: "Signature",
  triggers: "Details",
  sequences: "Sequence Values",
  enums: "Details",
  extensions: "Extension",
};

const SINGULAR: Record<ObjectType, string> = {
  functions: "function",
  triggers: "trigger",
  sequences: "sequence",
  enums: "enum",
  extensions: "extension",
};

function SectionHeading({ children, aside }: { children: string; aside?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-y border-[var(--border)] px-3 py-1.5">
      <span className="text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {children}
      </span>
      {aside && <span className="shrink-0 text-[9px] text-[var(--text-subtle)]">{aside}</span>}
    </div>
  );
}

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

function NumberedRows({ rows }: { rows: string[] }) {
  return (
    <ol>
      {rows.map((row, index) => (
        <li
          key={`${index}-${row}`}
          className="flex items-baseline gap-2 border-b border-[var(--border)] px-3 py-1.5"
        >
          <span className="w-4 shrink-0 font-mono text-[9px] text-[var(--text-subtle)]">
            #{index + 1}
          </span>
          <span className="min-w-0 truncate font-mono text-[11px] text-[var(--accent)]">{row}</span>
        </li>
      ))}
    </ol>
  );
}

function ObjectDetail({ type, item }: { type: ObjectType; item: DemoObjectItem }) {
  // A trigger has a definition; a function has a source. The application draws
  // the same distinction, and so does its label.
  const definition = type === "triggers" ? "Definition" : "Source";

  return (
    <div
      role="group"
      aria-label="Object detail"
      // The detail scrolls; a scroll region a keyboard cannot enter hides its
      // own content from a visitor who does not use a pointer.
      tabIndex={0}
      className="min-h-0 flex-1 overflow-y-auto outline-none"
    >
      <div className="flex items-baseline gap-1.5 border-b border-[var(--border)] px-3 py-1.5">
        <span className="min-w-0 truncate font-mono text-[11px] text-[var(--text)]">
          {item.name}
        </span>
        {item.signature && (
          <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
            {item.signature}
          </span>
        )}
      </div>

      <SectionHeading>{FIELD_SECTION[type]}</SectionHeading>
      {item.detail.map((row) => (
        <DetailRow key={row.label} label={row.label} value={row.value} accent={row.accent} />
      ))}

      {item.arguments && item.arguments.length > 0 && (
        <>
          <SectionHeading aside={`${item.arguments.length} total`}>Arguments</SectionHeading>
          {item.arguments.map((argument, index) => (
            <div
              key={argument.name}
              className="flex items-baseline gap-2 border-b border-[var(--border)] px-3 py-1.5"
            >
              <span className="w-4 shrink-0 font-mono text-[9px] text-[var(--text-subtle)]">
                #{index + 1}
              </span>
              <span className="font-mono text-[11px] text-[var(--accent)]">{argument.name}</span>
              <span className="text-[10px] text-[var(--text-subtle)]">:</span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                {argument.type}
              </span>
            </div>
          ))}
        </>
      )}

      {item.labels && item.labels.length > 0 && (
        <>
          <SectionHeading aside={`${item.labels.length} labels`}>Values</SectionHeading>
          <NumberedRows rows={item.labels} />
        </>
      )}

      {item.note && (
        <div className="border-b border-[var(--border)] px-3 py-2">
          <p className="mb-1 text-[10px] text-[var(--text-muted)]">Comment</p>
          <p className="text-[11px] leading-relaxed text-[var(--text)]">{item.note}</p>
        </div>
      )}

      {item.source && (
        <>
          <SectionHeading aside={item.language ?? "SQL"}>{definition}</SectionHeading>
          <pre className="whitespace-pre-wrap break-words p-3 font-mono text-[10px] leading-relaxed text-[var(--text)]">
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
        <div className="flex shrink-0 items-center gap-1 border-b border-[var(--border)] px-2 py-1.5">
          <select
            aria-label="Object type"
            value={type}
            onChange={(event) => {
              const next = event.target.value as ObjectType;
              setType(next);
              // A new type is a new list, so the selection starts on its first
              // object rather than on a name the list no longer contains.
              setSelected(demoObjects[next][0]?.name ?? "");
              setFilter("");
            }}
            className="min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-1 text-[10px] font-medium text-[var(--text)] outline-none"
          >
            {objectTypes.map((option) => (
              <option key={option} value={option}>
                {objectTypeLabels[option]}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label={searching ? "Close object search" : "Search objects"}
            aria-pressed={searching}
            onClick={() => {
              setSearching((previous) => !previous);
              setFilter("");
            }}
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${
              searching
                ? "text-[var(--accent)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <Search size={11} />
          </button>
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

        <ul
          role="list"
          aria-label={`${objectTypeLabels[type]} in the demo`}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {shown.length === 0 && (
            <li className="px-3 py-2 text-[11px] text-[var(--text-muted)]">No object matches.</li>
          )}
          {shown.map((item) => (
            <li key={item.name}>
              <button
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
            </li>
          ))}
        </ul>

        {/* What the visitor just selected, announced rather than silently moved. */}
        <p role="status" aria-live="polite" className="sr-only">
          {current ? `${SINGULAR[type]} ${current.name} selected` : "No object selected"}
        </p>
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
