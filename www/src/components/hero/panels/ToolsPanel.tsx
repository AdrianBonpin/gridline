import { useState } from "react";
import { Check, Copy, DatabaseBackup } from "lucide-react";

/**
 * Tools: backup, restore and sync, with the command Gridline would run.
 *
 * The honest version of this panel is not a form with a disabled Start button.
 * The options are real state, the command is generated from them and the demo
 * connection it names, and the panel says plainly that the replica shows the
 * plan and never writes a file — the application shells out to the user's own
 * `pg_dump` / `pg_restore`, which a marketing page cannot do.
 *
 * Ticket 13 adds the rest of the panel's fidelity (the real format/schema
 * pickers, progress rows, and the transactional-restore warnings).
 */

type Tool = "backup" | "restore" | "sync";
type Format = "custom" | "plain";

const TOOL_LABELS: Record<Tool, string> = {
  backup: "Backup",
  restore: "Restore",
  sync: "DB sync",
};

const SOURCE = "postgresql://demo@localhost:5432/shop";
const TARGET = "postgresql://demo@localhost:5432/shop_staging";

export default function ToolsPanel() {
  const [tool, setTool] = useState<Tool>("backup");
  const [format, setFormat] = useState<Format>("custom");
  const [schema, setSchema] = useState("public");
  const [noOwner, setNoOwner] = useState(true);
  const [clean, setClean] = useState(false);
  const [copied, setCopied] = useState(false);

  const formatFlag = format === "custom" ? "custom" : "plain";
  const backup = `pg_dump --format=${formatFlag} --schema=${schema}${
    noOwner ? " --no-owner" : ""
  } --file=shop.dump "${SOURCE}"`;
  const restore =
    format === "custom"
      ? `pg_restore --dbname="${TARGET}"${clean ? " --clean --if-exists" : ""} --single-transaction shop.dump`
      : `psql --single-transaction --dbname="${TARGET}" -f shop.sql`;
  const sync = `pg_dump --format=custom "${SOURCE}" | pg_restore --dbname="${TARGET}"${
    clean ? " --clean --if-exists" : ""
  } --single-transaction`;

  const command = tool === "backup" ? backup : tool === "restore" ? restore : sync;

  const copy = () => {
    // The clipboard is not available in every context (an insecure origin, a
    // test), so the feedback cannot wait on the write: the button reports what
    // it attempted, and falls back to "Copy" if the write is refused.
    const clipboard = navigator.clipboard;
    if (clipboard) void clipboard.writeText(command).catch(() => setCopied(false));
    setCopied(true);
  };

  return (
    <section
      role="region"
      aria-label="Tools panel"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--border)] px-3 py-2">
        <DatabaseBackup size={12} className="text-[var(--text-muted)]" />
        <span className="text-[11px] text-[var(--text-muted)]">Tools</span>
        <select
          aria-label="Tool"
          value={tool}
          onChange={(event) => setTool(event.target.value as Tool)}
          className="ml-auto rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-1 text-[10px] text-[var(--text)] outline-none"
        >
          {(Object.keys(TOOL_LABELS) as Tool[]).map((option) => (
            <option key={option} value={option}>
              {TOOL_LABELS[option]}
            </option>
          ))}
        </select>
      </div>

      <div className="shrink-0 space-y-2 px-3 py-2">
        {tool !== "sync" && (
          <label className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
            Format
            <select
              aria-label="Format"
              value={format}
              onChange={(event) => setFormat(event.target.value as Format)}
              className="rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-[10px] text-[var(--text)] outline-none"
            >
              <option value="custom">Custom archive</option>
              <option value="plain">Plain SQL</option>
            </select>
          </label>
        )}

        {tool !== "restore" && (
          <label className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
            Schema
            <select
              aria-label="Schema"
              value={schema}
              onChange={(event) => setSchema(event.target.value)}
              className="rounded border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 text-[10px] text-[var(--text)] outline-none"
            >
              <option value="public">public</option>
              <option value="all">every schema</option>
            </select>
          </label>
        )}

        {tool === "backup" && (
          <label className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
            Skip ownership
            <input
              type="checkbox"
              aria-label="Skip ownership"
              checked={noOwner}
              onChange={(event) => setNoOwner(event.target.checked)}
              className="h-3 w-3 accent-[var(--accent)]"
            />
          </label>
        )}

        {tool !== "backup" && (
          <label className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
            Clean the target first
            <input
              type="checkbox"
              aria-label="Clean the target first"
              checked={clean}
              onChange={(event) => setClean(event.target.checked)}
              className="h-3 w-3 accent-[var(--accent)]"
            />
          </label>
        )}
      </div>

      <div className="min-h-0 flex-1 px-3 pb-3">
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

        <pre className="mt-1 whitespace-pre-wrap break-all rounded border border-[var(--border)] bg-[var(--surface)] p-2 font-mono text-[10px] leading-relaxed text-[var(--text)]">
          {command}
        </pre>

        <p className="mt-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
          This is the demonstration: the application runs these tools on your machine, against your
          own connections. The replica shows the plan it would execute, and writes nothing.
        </p>
      </div>
    </section>
  );
}
