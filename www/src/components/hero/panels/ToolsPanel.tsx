import { useState, type ReactNode } from "react";
import { ArrowLeftRight, Check, Copy, DatabaseBackup } from "lucide-react";
import { demoConnections, type DemoConnection } from "../demoData";

/**
 * Tools: backup, restore and database-to-database sync, as three surfaces.
 *
 * The panel is the application's Tools view (`ToolsPage` + `BackupPage` +
 * `RestorePage` + `SyncPage`) at the width the replica has: an operation
 * switcher in the title position, then that operation's own option rows, then
 * the plan it would execute. The options are real state and the plan is
 * generated from them, against the demo connections the rest of the tour
 * shows — `shop production` and `shop staging`, not a string invented here.
 *
 * What is deliberately absent: the Start/Restore/Sync button. The application
 * shells out to the user's own `pg_dump`/`pg_restore` and writes a file the
 * visitor chooses in a native dialog; a marketing page can do neither, and a
 * button that does nothing is the inert control this ticket removes. What
 * replaces it is the honest one: the exact command, its options and the note
 * that the replica writes nothing.
 *
 * The plain-SQL restore rule is the application's, not a simplification: psql
 * runs a script as written, so it cannot drop objects before recreating them.
 * The clean option is therefore not rendered for that format — the reason is
 * on screen instead of a disabled checkbox.
 */

type Tool = "backup" | "restore" | "sync";
type Format = "custom" | "plain" | "tar" | "directory";

const TOOL_LABELS: Record<Tool, string> = {
  backup: "Backup",
  restore: "Restore",
  sync: "DB sync",
};

const TOOL_DESCRIPTIONS: Record<Tool, string> = {
  backup: "Create a database backup via pg_dump",
  restore: "Restore a database from a backup file",
  sync: "Transfer data between databases via pipe",
};

const FORMATS: { value: Format; label: string; file: string }[] = [
  { value: "custom", label: "Custom archive", file: "shop.dump" },
  { value: "plain", label: "Plain SQL", file: "shop.sql" },
  { value: "tar", label: "Tarball", file: "shop.tar" },
  { value: "directory", label: "Directory", file: "shop.dir" },
];

const SCHEMAS = [
  { value: "public", label: "public" },
  { value: "all", label: "All schemas" },
];

/** The demo connections these tools can address: the application's PG tools. */
const POSTGRES = demoConnections.filter((connection) => connection.db_type === "postgresql");
const DEFAULT_SOURCE = POSTGRES[0];
const DEFAULT_TARGET = POSTGRES[1] ?? POSTGRES[0];

const address = (connection: DemoConnection) =>
  `postgresql://demo@${connection.host}:5432/${connection.database}`;

const CONTROL =
  "rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-[10px] text-[var(--text)] outline-none";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-1.5">
      <span className="shrink-0 text-[10px] text-[var(--text-muted)]">{label}</span>
      <span className="min-w-0 truncate text-right text-[10px] text-[var(--text)]">{children}</span>
    </div>
  );
}

function Toggle({
  label,
  flag,
  checked,
  onChange,
}: {
  label: string;
  flag: string;
  checked: boolean;
  onChange(checked: boolean): void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-1.5">
      <span className="flex min-w-0 items-baseline gap-1.5 text-[10px] text-[var(--text-muted)]">
        <span className="truncate">{label}</span>
        <code className="shrink-0 text-[9px] text-[var(--text-subtle)]">{flag}</code>
      </span>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-3 w-3 shrink-0 accent-[var(--accent)]"
      />
    </label>
  );
}

function Note({ children }: { children: string }) {
  return (
    <p className="border-b border-[var(--border)] px-3 py-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
      {children}
    </p>
  );
}

export default function ToolsPanel() {
  const [tool, setTool] = useState<Tool>("backup");
  const [format, setFormat] = useState<Format>("custom");
  const [schema, setSchema] = useState("public");
  const [noOwner, setNoOwner] = useState(true);
  const [clean, setClean] = useState(false);
  const [sourceId, setSourceId] = useState(DEFAULT_SOURCE.id);
  const [targetId, setTargetId] = useState(DEFAULT_TARGET.id);
  /** The command the button copied, so the feedback cannot describe a plan that changed. */
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null);

  const source = POSTGRES.find((connection) => connection.id === sourceId) ?? DEFAULT_SOURCE;
  // The application never offers the source as its own target, so neither does
  // the picker: the list follows whichever end was chosen last.
  const targets = POSTGRES.filter((connection) => connection.id !== source.id);
  const target =
    targets.find((connection) => connection.id === targetId) ?? targets[0] ?? DEFAULT_TARGET;
  const chosenFormat = FORMATS.find((candidate) => candidate.value === format) ?? FORMATS[0];
  const file = chosenFormat.file;
  const schemaFlag = schema === "all" ? "" : ` --schema=${schema}`;
  const plain = format === "plain";

  const backup = `pg_dump --format=${format}${schemaFlag}${
    noOwner ? " --no-owner" : ""
  } --file=${file} "${address(source)}"`;
  const restore = plain
    ? `psql --single-transaction --dbname="${address(target)}" -f ${file}`
    : `pg_restore --dbname="${address(target)}"${
        clean ? " --clean --if-exists" : ""
      } --single-transaction ${file}`;
  // A sync always replaces the target in one transaction — the application
  // passes both flags unconditionally, which is why there is no formula here.
  const sync = `pg_dump --format=custom${schemaFlag} "${address(source)}" | pg_restore --dbname="${address(
    target,
  )}" --clean --if-exists --single-transaction`;

  const command = tool === "backup" ? backup : tool === "restore" ? restore : sync;
  const copied = copiedCommand === command;
  const from = tool === "backup" ? source : target;
  const announcement =
    tool === "sync"
      ? `Sync plan: ${source.name} into ${target.name}`
      : `${TOOL_LABELS[tool]} plan: ${from.name}, ${chosenFormat.label.toLowerCase()}`;

  const copy = () => {
    // The clipboard is not available in every context (an insecure origin, a
    // test), so the feedback cannot wait on the write: the button reports what
    // it attempted, and falls back to "Copy" if the write is refused.
    const clipboard = navigator.clipboard;
    if (clipboard) void clipboard.writeText(command).catch(() => setCopiedCommand(null));
    setCopiedCommand(command);
  };

  const formatPicker = (
    <select
      aria-label="Format"
      value={format}
      onChange={(event) => setFormat(event.target.value as Format)}
      className={CONTROL}
    >
      {FORMATS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );

  const schemaPicker = (
    <select
      aria-label="Schema"
      value={schema}
      onChange={(event) => setSchema(event.target.value)}
      className={CONTROL}
    >
      {SCHEMAS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );

  return (
    <section
      role="region"
      aria-label="Tools panel"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] px-3 py-2">
        <DatabaseBackup size={12} className="shrink-0 text-[var(--accent)]" />
        <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-[var(--text)]">
          {TOOL_LABELS[tool]}
        </span>
        <select
          aria-label="Tool"
          value={tool}
          onChange={(event) => setTool(event.target.value as Tool)}
          className={`${CONTROL} shrink-0`}
        >
          {(Object.keys(TOOL_LABELS) as Tool[]).map((option) => (
            <option key={option} value={option}>
              {TOOL_LABELS[option]}
            </option>
          ))}
        </select>
      </div>

      <p className="shrink-0 border-b border-[var(--border)] px-3 py-1.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
        {TOOL_DESCRIPTIONS[tool]}
      </p>

      <div className="shrink-0">
        {tool === "backup" && (
          <>
            <Row label="Format">{formatPicker}</Row>
            <Row label="Output file">
              <span className="font-mono">{file}</span>
            </Row>
            <Row label="Schema">{schemaPicker}</Row>
            <Toggle label="No owner" flag="--no-owner" checked={noOwner} onChange={setNoOwner} />
            <Row label="Connection">
              <span className="font-mono">
                {source.name} · {source.host}/{source.database}
              </span>
            </Row>
          </>
        )}

        {tool === "restore" && (
          <>
            <Row label="Format">{formatPicker}</Row>
            <Row label="Backup file">
              <span className="font-mono">{file}</span>
            </Row>
            <Row label="Schema">{schemaPicker}</Row>
            {plain ? (
              <Note>
                Plain SQL runs as written, so psql cannot drop objects before it recreates them:
                cleaning the target first is unavailable for this format. Use a custom archive.
              </Note>
            ) : (
              <>
                <Toggle
                  label="Clean the target first"
                  flag="--clean --if-exists"
                  checked={clean}
                  onChange={setClean}
                />
                <Note>
                  A restore runs as one transaction, so a failure rolls the target back instead of
                  leaving it half-restored.
                </Note>
              </>
            )}
            <Row label="Connection">
              <span className="font-mono">
                {target.name} · {target.host}/{target.database}
              </span>
            </Row>
          </>
        )}

        {tool === "sync" && (
          <>
            <Row label="Source">
              <select
                aria-label="Source"
                value={source.id}
                onChange={(event) => setSourceId(event.target.value)}
                className={CONTROL}
              >
                {POSTGRES.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.name}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Target">
              <select
                aria-label="Target"
                value={target.id}
                onChange={(event) => setTargetId(event.target.value)}
                className={CONTROL}
              >
                {targets.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.name}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Flow">
              <span className="flex items-center gap-1.5 font-mono">
                <span className="truncate">{source.name}</span>
                <ArrowLeftRight size={9} className="shrink-0 text-[var(--accent)]" />
                <span className="truncate">{target.name}</span>
              </span>
            </Row>
            <Row label="Schema">{schemaPicker}</Row>
            <Note>
              A sync restores into the target in one transaction: if it fails, everything it applied
              is rolled back. The application asks you to confirm the overwrite first.
            </Note>
          </>
        )}
      </div>

      <div className="min-h-0 flex-1 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px] uppercase tracking-wide text-[var(--text-subtle)]">
            Command Gridline would run
          </span>
          <button
            type="button"
            aria-label="Copy command"
            onClick={copy}
            className="flex items-center gap-1 rounded px-1 text-[9px] text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            {copied ? <Check size={9} className="text-[var(--accent)]" /> : <Copy size={9} />}
            <span aria-hidden="true">{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>

        <div role="group" aria-label="Command">
          <pre className="mt-1 whitespace-pre-wrap break-all rounded border border-[var(--border)] bg-[var(--surface)] p-2 font-mono text-[10px] leading-relaxed text-[var(--text)]">
            {command}
          </pre>
        </div>

        <p className="mt-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
          This is the demonstration: the application runs these tools on your machine, against your
          own connections. The replica shows the plan it would execute, and writes nothing.
        </p>

        {/* The plan in words, so a screen reader hears the change a pointer user sees. */}
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>
    </section>
  );
}
