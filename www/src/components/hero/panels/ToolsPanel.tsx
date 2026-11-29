import { useState, type ComponentType, type ReactNode } from "react";
import { ArrowLeftRight, Check, Copy, HardDrive } from "lucide-react";
import { demoConnections, type DemoConnection } from "../demoData";
import { PanelGlyph } from "./panelGlyphs";

/**
 * Tools: backup, restore and database-to-database sync, as three surfaces.
 *
 * **A port of `desktop/src/components/db-viewer/ToolsPage.tsx` and the three
 * pages it switches between** (`BackupPage`, `RestorePage`, `SyncPage`), plus the
 * shared form chrome those pages are built from
 * (`objects/formRow.tsx`: `FormRow`, `FormSectionHeader`, `inputClass`,
 * `controlClass`). The previous version of this panel was styled from the site's
 * palette; this one keeps the app's class strings.
 *
 * Kept verbatim:
 *
 * - the operation switcher's toolbar (`px-3 pt-3 pb-3 border-b border-border
 *   shrink-0`) with the app's ghost control in the title position;
 * - each page's own header (`flex items-center justify-between border-b
 *   border-border px-4 py-2`) with its 14px accent icon, the `text-xs font-medium
 *   text-text` title and the `text-[11px] text-text-muted` description;
 * - the `FormRow` two-column layout — a `w-40` label cell in `text-[11px]
 *   font-semibold uppercase tracking-wider text-text-muted` behind a `border-r
 *   border-border`, and the control beside it — and `FormSectionHeader` for the
 *   `Options` / `Connections` bands;
 * - the app's `controlClass` on every select (`rounded bg-surface px-2 py-1
 *   font-heading text-xs text-text`), its checkbox treatment (`bg-surface
 *   border-border accent-accent w-4 h-4` beside a `--flag` code chip in
 *   `bg-surface-raised`), and its `text-[11px] … text-text-muted/70` note rows;
 * - the honesty rules the app encodes: plain SQL cannot be restored with
 *   `--clean` (the control is not offered and the reason is on screen), and a
 *   restore/sync runs in one transaction.
 *
 * What is absent, and why:
 *
 * - **Start / Restore / Sync.** They shell out to the visitor's own `pg_dump` /
 *   `pg_restore` and write a file chosen in a native dialog; a marketing page can
 *   do neither, and a button that does nothing is the inert control this demo must
 *   not ship. In its place is the honest one: the exact command, its flags, and
 *   the note that the replica writes nothing.
 * - **Browse, the file-path inputs and the tool probes.** The app's path field is
 *   read-only *because* a Rust File Grant authorizes the write; there is no grant
 *   here, so the row names the file the plan would use instead of showing a field
 *   the visitor cannot fill. `Using bundled pg_dump` is the state the app reports
 *   on a machine with no system client, which is the state this replica is in.
 * - **The destructive-confirmation block.** In the app it arms the Start button;
 *   with no Start it would be a checkbox whose only effect is on itself.
 * - **`Check again`** (the tool re-probe) — there is nothing to probe.
 *
 * The plain-SQL restore rule is the application's, not a simplification: psql runs
 * a script as written, so it cannot drop objects before recreating them. The clean
 * option is therefore not rendered for that format — the reason is on screen
 * instead of a disabled checkbox.
 */

type Tool = "backup" | "restore" | "sync";
type Format = "custom" | "plain" | "tar" | "directory";

const TOOL_LABELS: Record<Tool, string> = {
  backup: "Backup",
  restore: "Restore",
  sync: "DB Sync",
};

/** The app's own header descriptions. */
const TOOL_DESCRIPTIONS: Record<Tool, string> = {
  backup: "Create a database backup via pg_dump",
  restore: "Restore a database from a backup file",
  sync: "Transfer data between databases via pipe",
};

/**
 * The three operation icons. `Upload` is `PanelGlyph`, not lucide's module: the
 * Home screen's action row draws that icon eagerly, so importing it here would
 * split it into a chunk the initial graph pays for. See `./panelGlyphs.tsx`.
 */
type PanelIcon = ComponentType<{ size?: number; className?: string }>;

const RestoreIcon: PanelIcon = ({ size = 14, className }) => (
  <PanelGlyph name="upload" size={size ?? 14} className={className} />
);

const TOOL_ICONS: Record<Tool, PanelIcon> = {
  backup: HardDrive,
  restore: RestoreIcon,
  sync: ArrowLeftRight,
};

/** The app's `BackupPage` / `RestorePage` format options, verbatim. */
const FORMATS: { value: Format; label: string; file: string }[] = [
  { value: "custom", label: "Custom Archive", file: "shop.dump" },
  { value: "plain", label: "Plain SQL", file: "shop.sql" },
  { value: "tar", label: "Tarball", file: "shop.tar" },
  { value: "directory", label: "Directory", file: "shop.dir" },
];

/** The demo connections these tools can address: the application's PG tools. */
const POSTGRES = demoConnections.filter((connection) => connection.db_type === "postgresql");
const DEFAULT_SOURCE = POSTGRES[0];
const DEFAULT_TARGET = POSTGRES[1] ?? POSTGRES[0];

const address = (connection: DemoConnection) =>
  `postgresql://demo@${connection.host}:5432/${connection.database}`;

/** The app's `controlClass` (`objects/formRow.tsx`), unchanged. */
const CONTROL =
  "min-w-0 flex-1 rounded bg-surface px-2 py-1 font-heading text-xs text-text outline-none placeholder:text-text-muted";

/** The app's ghost `SelectDropdown` variant, as a native select. */
const GHOST =
  "appearance-none bg-transparent pr-5 text-sm text-text-muted hover:text-text transition-colors outline-none cursor-pointer [&_option]:bg-surface [&_option]:text-text";

/** `FormRow` from the app's `objects/formRow.tsx`. */
function FormRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="replica-form-row border-b border-border flex flex-row items-stretch">
      <div className="replica-form-label border-r border-border px-4 py-2 flex items-center w-32 shrink-0 @sm:w-40">
        <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
          {label}
        </span>
      </div>
      <div className="flex-1 min-w-0 flex flex-row items-center focus-within:outline focus-within:outline-2 focus-within:outline-amber-400/20 focus-within:outline-offset-[-2px]">
        {children}
      </div>
    </div>
  );
}

/** `FormSectionHeader` from the app's `objects/formRow.tsx`. */
function FormSectionHeader({ label }: { label: string }) {
  return (
    <div className="border-b border-border px-4 py-2 flex items-center justify-between">
      <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
        {label}
      </span>
    </div>
  );
}

/** The app's note row (`text-[11px] leading-relaxed text-text-muted/70`). */
function Note({ children }: { children: ReactNode }) {
  return (
    <div className="border-b border-border px-4 py-2 text-[11px] leading-relaxed text-text-muted/70">
      {children}
    </div>
  );
}

/** One option toggle, as the app renders it inside a `FormRow`. */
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
    <label className="flex w-full items-center gap-2.5 px-3 py-2 cursor-pointer group">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="bg-surface border-border accent-accent w-4 h-4 cursor-pointer"
      />
      <code className="text-[11px] text-text-muted/60 bg-surface-raised px-1.5 py-0.5">{flag}</code>
    </label>
  );
}

export default function ToolsPanel() {
  const [tool, setTool] = useState<Tool>("backup");
  const [format, setFormat] = useState<Format>("custom");
  const [schema, setSchema] = useState("public");
  const [noOwner, setNoOwner] = useState(true);
  const [clean, setClean] = useState(true);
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
  const Icon = TOOL_ICONS[tool];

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
      className={`${CONTROL} mr-3`}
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
      className={`${CONTROL} mr-3`}
    >
      <option value="">All schemas</option>
      <option value="public">public</option>
    </select>
  );

  return (
    <section
      role="region"
      aria-label="Tools panel"
      className="replica-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas"
    >
      {/* Operation switcher toolbar */}
      <div className="px-3 pt-3 pb-3 border-b border-border shrink-0">
        <div className="relative inline-flex items-center">
          <select
            aria-label="Tool"
            value={tool}
            onChange={(event) => setTool(event.target.value as Tool)}
            className={GHOST}
          >
            {(Object.keys(TOOL_LABELS) as Tool[]).map((option) => (
              <option key={option} value={option}>
                {TOOL_LABELS[option]}
              </option>
            ))}
          </select>
          <PanelGlyph
            name="chevron-down"
            size={14}
            className="pointer-events-none absolute right-0 text-text-muted"
          />
        </div>
      </div>

      {/* Content */}
      <div className="replica-scroller flex-1 overflow-auto">
        {/* Toolbar header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Icon size={14} className="text-accent shrink-0" />
            <span className="text-xs font-medium text-text">{TOOL_LABELS[tool]}</span>
            <span className="text-[11px] text-text-muted">{TOOL_DESCRIPTIONS[tool]}</span>
          </div>
        </div>

        {tool === "backup" && (
          <>
            <FormRow label="Tool">
              <span className="px-3 font-heading text-xs text-text">Using bundled pg_dump</span>
            </FormRow>
            <FormRow label="Format">{formatPicker}</FormRow>
            <FormRow label="Output file">
              <span className="px-3 font-heading text-xs text-text">{file}</span>
            </FormRow>
            <FormRow label="Schema">{schemaPicker}</FormRow>
            <FormSectionHeader label="Options" />
            <FormRow label="No owner">
              <Toggle label="No owner" flag="--no-owner" checked={noOwner} onChange={setNoOwner} />
            </FormRow>
          </>
        )}

        {tool === "restore" && (
          <>
            <FormRow label="Tool">
              <span className="px-3 font-heading text-xs text-text">
                Using bundled {plain ? "psql" : "pg_restore"}
              </span>
            </FormRow>
            <FormRow label="Format">{formatPicker}</FormRow>
            <Note>
              This restore runs in one transaction: if any statement fails, everything it applied is
              rolled back and the target database is left unchanged. A dump that cannot be restored in
              one transaction is refused first, and only runs after you accept that a failure can
              leave the target partially applied.
            </Note>
            <FormRow label="Backup file">
              <span className="px-3 font-heading text-xs text-text">{file}</span>
            </FormRow>
            <FormRow label="Schema">{schemaPicker}</FormRow>
            <FormSectionHeader label="Options" />
            {plain ? (
              <Note>
                Plain SQL restores run via psql, which cannot drop objects before it recreates them.
                Use Custom Archive for clean restores.
              </Note>
            ) : (
              <FormRow label="Clean">
                <Toggle
                  label="Clean the target first"
                  flag="DROP before CREATE"
                  checked={clean}
                  onChange={setClean}
                />
              </FormRow>
            )}
          </>
        )}

        {tool === "sync" && (
          <>
            <FormSectionHeader label="Connections" />
            <FormRow label="Source">
              <select
                aria-label="Source"
                value={source.id}
                onChange={(event) => setSourceId(event.target.value)}
                className={`${CONTROL} mr-3`}
              >
                {POSTGRES.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.name}
                  </option>
                ))}
              </select>
            </FormRow>
            <FormRow label="Target">
              <select
                aria-label="Target"
                value={target.id}
                onChange={(event) => setTargetId(event.target.value)}
                className={`${CONTROL} mr-3`}
              >
                {targets.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.name}
                  </option>
                ))}
              </select>
            </FormRow>
            <FormRow label="Flow">
              <div className="flex items-center gap-3 px-3 py-2 text-[11px] text-text-muted">
                <span className="font-medium text-text">{source.name}</span>
                <ArrowLeftRight size={12} className="text-accent shrink-0" />
                <span className="font-medium text-text">{target.name}</span>
              </div>
            </FormRow>
            <FormRow label="Schema">{schemaPicker}</FormRow>
            <Note>
              A PostgreSQL sync restores into the target in one transaction: if the restore fails,
              everything it applied is rolled back and the target is left unchanged. The application
              asks you to confirm the overwrite first.
            </Note>
          </>
        )}

        {/* The plan in words and in full, so the options are not a form that
            promises an action it cannot take. */}
        <div className="border-b border-border px-4 py-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
            Command Gridline would run
          </span>
          <button
            type="button"
            aria-label="Copy command"
            onClick={copy}
            className="flex items-center gap-1 text-[11px] text-text-muted hover:text-text transition-colors cursor-pointer"
          >
            {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
            <span aria-hidden="true">{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>

        <div role="group" aria-label="Command" className="px-4 py-3">
          {/* Wrapped by the word, never through one. `break-all` tore the command
              apart at whichever character filled the line (`--sche ma=public`,
              `--file=sh op.dump`); `break-words` still breaks after the hyphens
              inside a flag, because a hyphen is a soft wrap opportunity. So each
              whitespace-separated token is its own nowrap span: the command wraps
              at the gaps between flags, which is where a command is readable,
              and the only thing that can overflow a line is a token too long to
              fit one (the connection URL), which the `overflow-x-auto` underneath
              lets a reader scroll to instead of hiding. Copy still reads the
              whole string: the spaces between the tokens are text nodes.

              The two marker classes carry what a *served copy* has to do about
              that, and both are inert in the replica (`global.css`,
              `src/lib/inert-copies.test.ts`): `replica-scroller` on the frame,
              because a copy is `inert` and cannot scroll the 134px the URL held
              past its edge at 390px; `replica-wraps` on the URL token alone,
              because a copy breaks that one token rather than cutting it. The
              other tokens keep `whitespace-nowrap` in a copy too — they fit, and
              a flag that broke after its hyphens would read worse than it does. */}
          <pre className="replica-scroller overflow-x-auto text-xs text-text bg-surface-raised p-3 whitespace-pre-wrap break-words font-mono leading-relaxed">
            {command.split(" ").map((token, index) => (
              <span key={index}>
                <span
                  className={
                    token.includes("://")
                      ? "whitespace-nowrap replica-wraps"
                      : "whitespace-nowrap"
                  }
                >
                  {token}
                </span>{" "}
              </span>
            ))}
          </pre>
          <p className="mt-2 text-[11px] leading-relaxed text-text-muted/70">
            This is the demonstration: the application runs these tools on your machine, against your
            own connections. The replica shows the plan it would execute, and writes nothing.
          </p>
        </div>

        {/* The plan in words, so a screen reader hears the change a pointer user sees. */}
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>
    </section>
  );
}
