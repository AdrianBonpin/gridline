import { useState, type ComponentType } from "react";
import {
  ChevronRight,
  FunctionSquare,
  GitBranch,
  ListOrdered,
  Puzzle,
  X,
} from "lucide-react";
import { PanelGlyph } from "./panelGlyphs";
// The object definitions live in their own module so they reach the browser with
// this deferred panel's chunk, not with the page's initial graph.
import {
  demoObjects,
  objectTypeLabels,
  objectTypes,
  type DemoObjectItem,
  type ObjectType,
} from "../demoObjects";

/**
 * Objects: functions, triggers, sequences, enums and extensions.
 *
 * **This is a port of `desktop/src/components/db-viewer/ObjectExplorerPage.tsx`
 * and its detail view, `objects/ObjectDetail.tsx`** — the first version of this
 * panel was styled from the site's palette instead, which is exactly what the
 * maintainer rejected.
 *
 * Kept from the app, class string for class string:
 *
 * - the app's `flex flex-1 min-h-0 overflow-hidden` two-pane frame: the list panel
 *   `border-r border-border flex flex-col shrink-0` at the app's 280px, and the
 *   detail pane `flex-1 w-0 flex flex-col min-w-0`;
 * - the list panel's header block (`p-3 border-b border-border space-y-2`), the
 *   ghost object-type control with its `ChevronDown`, the `w-7 h-7` search toggle
 *   (accent-tinted while open), the `pl-8 pr-7 py-1.5 text-xs` filter field with
 *   its leading `Search` glyph and trailing `X`, and the list rows
 *   (`group flex items-center gap-1 px-3 py-1`) with the type's icon, a
 *   `text-sm truncate` name, and the `ChevronRight` that rotates 90° on the
 *   selected row — `bg-accent/10 text-accent-muted`;
 * - the detail pane's header (`px-4 py-2 … border-b border-border`, an
 *   `text-lg font-semibold font-mono` name, and the `text-xs text-text-muted
 *   capitalize` type · schema line), and every section of `ObjectDetail.tsx`: the
 *   `text-[11px] font-semibold uppercase tracking-wider` section bands, the paired
 *   `flex-2` field cells with their `border-r` and `w-24`/`w-28` labels
 *   (`text-xs text-text-muted`) against `text-sm` values
 *   (`text-accent-muted font-mono` where the app accents them — the accent **as
 *   text**, `--color-accent-muted`, not the fill), the function's numbered argument rows with their
 *   `#1` gutter and `text-border` colon, the enum's numbered value rows, the
 *   extension's comment block, and the `Source`/`Definition` block — the app's
 *   own SQL highlighter, line numbers included.
 *
 * The differences, each with its reason:
 *
 * - **The object-type control is a native `<select>`.** The app renders a custom
 *   `SelectDropdown` (a button and a menu). A native select keeps the control a
 *   keyboard-reachable combobox whose value a visitor changes directly — which is
 *   what the tour's own tests drive — and it is styled as the app's ghost variant
 *   (`text-sm text-text-muted`, no chrome, the app's `ChevronDown`).
 * - **Create, refresh and the row context menu are absent.** Each needs a
 *   connection, a queue or a server; a button that renders and does nothing is the
 *   inert control this demo must not ship. The search toggle is kept because it
 *   filters the real list.
 * - **The pane resize handle is absent.** It cannot resize in a static replica; the
 *   app's `border-r border-border` is what draws the separator either way.
 * - **Below `md` the two panes stack** (list above detail), because the replica's
 *   viewport is narrower than any window the app runs in.
 * - **The `Show all N lines…` control is absent** because the demo's sources are
 *   shorter than the app's 60-line window, so the app would not render it either.
 * - **The detail's field pairs stack below `sm`.** The app's paired `flex-2` cells
 *   assume a desktop window; at a phone width the same two cells would each be
 *   narrower than the `Min / Max` value they hold.
 */

/** The heading each type's field rows sit under, as the application labels it. */
const FIELD_SECTION: Record<ObjectType, string> = {
  functions: "Signature",
  triggers: "Details",
  sequences: "Sequence Values",
  enums: "Details",
  extensions: "Extension",
};

/** `SINGULAR_LABELS` from the app's `ObjectDetail.tsx`. */
const SINGULAR: Record<ObjectType, string> = {
  functions: "function",
  triggers: "trigger",
  sequences: "sequence",
  enums: "enum",
  extensions: "extension",
};

/**
 * `OBJECT_ICONS` from the app's `ObjectDetail.tsx`.
 *
 * The enum's `Tag` is `PanelGlyph`, not lucide's module: the Home screen draws
 * that same icon eagerly, so importing it here would split it into a chunk the
 * initial graph pays for. See `./panelGlyphs.tsx` — the geometry and the class
 * string are the application's either way.
 */
type PanelIcon = ComponentType<{ size?: number; className?: string }>;

const EnumIcon: PanelIcon = ({ size = 14, className }) => (
  <PanelGlyph name="tag" size={size ?? 14} className={className} />
);

const TYPE_ICONS: Record<ObjectType, PanelIcon> = {
  functions: FunctionSquare,
  triggers: GitBranch,
  sequences: ListOrdered,
  enums: EnumIcon,
  extensions: Puzzle,
};

// ─── the app's SQL highlighter ────────────────────────────

const SQL_KEYWORDS = new Set([
  "ADD","ALL","ALTER","AND","ANY","AS","ASC","BEGIN","BETWEEN","BY","CALL","CASCADE","CASE","CAST",
  "CHECK","CLOSE","COLLATE","COLUMN","COMMIT","CONSTRAINT","CONTINUE","CREATE","CROSS","CURRENT",
  "CURSOR","DECLARE","DEFAULT","DELETE","DESC","DISTINCT","DO","DROP","ELSE","ELSIF","END",
  "EXCEPTION","EXECUTE","EXISTS","EXIT","FETCH","FOR","FOREIGN","FROM","FULL","FUNCTION","GRANT",
  "GROUP","HAVING","IF","IN","INDEX","INNER","INSERT","INTO","IS","JOIN","KEY","LANGUAGE","LEFT",
  "LIMIT","LOOP","NOT","NULL","OF","OFFSET","ON","OPEN","OR","ORDER","OUTER","OVER","PERFORM",
  "PLPGSQL","PRIMARY","PROCEDURE","QUERY","RAISE","REFERENCES","REPLACE","RETURN","RETURNS",
  "REVOKE","RIGHT","ROLLBACK","ROW","ROWS","SCHEMA","SELECT","SET","STRICT","TABLE","THEN","TO",
  "TRIGGER","UNION","UPDATE","USING","VALUES","VIEW","WHEN","WHERE","WHILE","WITH",
]);

const SQL_TYPES = new Set([
  "BIGINT","BIGSERIAL","BIT","BOOL","BOOLEAN","BPCHAR","BYTEA","CHAR","CHARACTER","DATE","DECIMAL",
  "DOUBLE","FLOAT","FLOAT4","FLOAT8","INT","INT2","INT4","INT8","INTEGER","INTERVAL","JSON",
  "JSONB","MONEY","NAME","NUMERIC","OID","REAL","SERIAL","SMALLINT","TEXT","TIME","TIMESTAMP",
  "TIMESTAMPTZ","UUID","VARBIT","VARCHAR","VOID","XML",
]);

type Token = {
  text: string;
  kind: "keyword" | "type" | "string" | "comment" | "number" | "operator" | "plain";
};

/** The app's per-character tokenizer, unchanged. */
function tokenizeLine(line: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < line.length) {
    if (/\s/.test(line[i])) {
      let ws = "";
      while (i < line.length && /\s/.test(line[i])) {
        ws += line[i];
        i++;
      }
      tokens.push({ text: ws, kind: "plain" });
      continue;
    }
    if (line[i] === "-" && line[i + 1] === "-") {
      tokens.push({ text: line.slice(i), kind: "comment" });
      return tokens;
    }
    if (line[i] === "/" && line[i + 1] === "*") {
      const end = line.indexOf("*/", i + 2);
      if (end !== -1) {
        tokens.push({ text: line.slice(i, end + 2), kind: "comment" });
        i = end + 2;
      } else {
        tokens.push({ text: line.slice(i), kind: "comment" });
        return tokens;
      }
      continue;
    }
    if (line[i] === "$") {
      let dollar = "";
      const start = i;
      while (i < line.length && line[i] === "$") {
        dollar += "$";
        i++;
      }
      let tag = "";
      if (dollar.length === 1 && i < line.length && line[i] !== "$") {
        while (i < line.length && line[i] !== "$") {
          tag += line[i];
          i++;
        }
        if (line[i] === "$") {
          i++;
          dollar = `$${tag}$`;
        }
      }
      const endTag = dollar;
      const endIdx = line.indexOf(endTag, i);
      if (endIdx !== -1) {
        tokens.push({ text: line.slice(start, endIdx + endTag.length), kind: "string" });
        i = endIdx + endTag.length;
      } else {
        tokens.push({ text: line.slice(start), kind: "string" });
        return tokens;
      }
      continue;
    }
    if (line[i] === "'") {
      let str = "'";
      i++;
      while (i < line.length) {
        if (line[i] === "'" && line[i + 1] === "'") {
          str += "''";
          i += 2;
          continue;
        }
        if (line[i] === "'") {
          str += "'";
          i++;
          break;
        }
        str += line[i];
        i++;
      }
      tokens.push({ text: str, kind: "string" });
      continue;
    }
    if (/[0-9]/.test(line[i])) {
      let num = "";
      while (i < line.length && /[0-9.]/.test(line[i])) {
        num += line[i];
        i++;
      }
      tokens.push({ text: num, kind: "number" });
      continue;
    }
    if (/[=<>!+\-*/%&|^~@#;,.[\](){}]/.test(line[i])) {
      let op = line[i];
      i++;
      if (i < line.length) {
        const pair = op + line[i];
        if ([":=", "=>", "<=", ">=", "<>", "||", "::"].includes(pair)) {
          op = pair;
          i++;
        }
      }
      tokens.push({ text: op, kind: "operator" });
      continue;
    }
    let word = "";
    while (i < line.length && /[a-zA-Z_]/.test(line[i])) {
      word += line[i];
      i++;
    }
    if (word) {
      const upper = word.toUpperCase();
      if (SQL_KEYWORDS.has(upper)) tokens.push({ text: word, kind: "keyword" });
      else if (SQL_TYPES.has(upper)) tokens.push({ text: word, kind: "type" });
      else tokens.push({ text: word, kind: "plain" });
    } else {
      tokens.push({ text: line[i], kind: "plain" });
      i++;
    }
  }
  return tokens;
}

/** `TOKEN_COLORS` from the app's `ObjectDetail.tsx`. */
const TOKEN_COLORS: Record<Token["kind"], string> = {
  keyword: "text-blue-400",
  type: "text-emerald-400",
  string: "text-amber-300",
  comment: "text-text-subtle italic",
  number: "text-purple-400",
  operator: "text-text-muted",
  plain: "text-text",
};

/** The app's `SyntaxCode`: a numbered, highlighted SQL block. */
function SyntaxCode({ source }: { source: string }) {
  const lines = source.split("\n");
  const gutter = String(lines.length).length;

  return (
    // In the app the source scrolls sideways, and in the live replica it still
    // does — a scroller is a control a visitor uses. A served copy cannot (it is
    // `inert`), so two marker classes say what the block is and `global.css` gives
    // them a rule that applies *only* inside a copy:
    //
    // - `replica-scroller` on the frame — "this is the app's horizontal
    //   scroller". A served copy (the timeline card, the Features evidence) is
    //   `inert` and therefore cannot scroll, so the 205px this frame held past
    //   its edge at 390px were simply cut. In a copy the frame stops scrolling.
    // - `replica-wraps` on the block — "this text may break to fit". A copy wraps
    //   the line instead of hiding its end, which is the readable half of the
    //   trade: 12 numbered lines stay 12 numbered lines.
    //
    // Both classes do nothing in the replica itself, where the block is the
    // app's: `w-max` inside `whitespace-pre`, scrolled.
    <div className="replica-scroller overflow-x-auto overscroll-x-none">
      <pre className="replica-wraps text-xs leading-6 font-mono whitespace-pre w-max min-w-full">
        {lines.map((line, index) => (
          <div key={index} className="flex hover:bg-surface/30">
            <span
              className="inline-block text-right select-none text-text-subtle border-r border-border pr-3 mx-3 shrink-0"
              style={{ minWidth: `${gutter + 2}ch` }}
            >
              {String(index + 1).padStart(gutter, " ")}
            </span>
            <span className="flex-1 whitespace-pre">
              {tokenizeLine(line).map((token, position) =>
                token.text.trim() === "" && position === 0 ? (
                  "\u00A0"
                ) : (
                  <span key={position} className={TOKEN_COLORS[token.kind]}>
                    {token.text}
                  </span>
                ),
              )}
            </span>
          </div>
        ))}
      </pre>
    </div>
  );
}

// ─── detail ───────────────────────────────────────────────

/** The app's section band: a label, and an optional right-hand count or language. */
function SectionHeader({ label, aside }: { label: string; aside?: string }) {
  return (
    <div className="border-b border-border px-4 py-2 flex items-center justify-between">
      <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
        {label}
      </span>
      {aside !== undefined && <span className="text-[10px] text-text-subtle">{aside}</span>}
    </div>
  );
}

/** One `label: value` cell of the app's paired field row. */
function Field({
  label,
  value,
  mono,
  accent,
  labelWidth,
  divided,
}: {
  label: string;
  value: string;
  mono?: boolean;
  accent?: boolean;
  labelWidth: string;
  divided?: boolean;
}) {
  return (
    <div className={`px-4 py-2 flex items-center sm:@xs:flex-2 min-w-0 ${divided ? "sm:@xs:border-r border-border" : ""}`}>
      <span className={`text-xs text-text-muted ${labelWidth} shrink-0`}>{label}</span>
      <span
        className={`text-sm ${accent ? "text-accent-muted" : "text-text"} ${mono ? "font-mono" : ""} min-w-0`}
      >
        {value}
      </span>
    </div>
  );
}

/** The app's field rows, paired two per line exactly as `ObjectDetail.tsx` writes them. */
function FieldRows({
  rows,
  labelWidth,
}: {
  rows: DemoObjectItem["detail"];
  labelWidth: string;
}) {
  const pairs: (typeof rows)[] = [];
  for (let index = 0; index < rows.length; index += 2) pairs.push(rows.slice(index, index + 2));

  return (
    <>
      {pairs.map((pair, index) => (
        <div key={index} className="border-b border-border sm:@xs:flex sm:@xs:flex-row">
          {pair.map((row, position) => (
            <Field
              key={row.label}
              label={row.label}
              value={row.value}
              mono={row.mono}
              accent={row.accent}
              labelWidth={labelWidth}
              divided={pair.length > 1 && position === 0}
            />
          ))}
        </div>
      ))}
    </>
  );
}

function ObjectDetail({ type, item }: { type: ObjectType; item: DemoObjectItem }) {
  // The app's label column: `w-28` for a sequence's longer labels, `w-24` otherwise.
  const labelWidth = type === "sequences" ? "w-28" : "w-24";
  // A trigger has a definition; a function has a source. The app draws the same
  // distinction, and so does its label.
  const sourceLabel = type === "triggers" ? "Definition" : "Source";

  return (
    <div
      role="group"
      aria-label="Object detail"
      // The detail scrolls; a scroll region a keyboard cannot enter hides its
      // own content from a visitor who does not use a pointer.
      tabIndex={0}
      className="min-h-0 flex-1 overflow-y-auto outline-none"
    >
      {/* Header */}
      <div className="px-4 py-2 flex flex-col items-start gap-1 border-b border-border sm:@xs:flex-row sm:@xs:items-center sm:@xs:justify-between sm:@xs:gap-0">
        {/* A `div`, not an `<h2>`: the app's object header is the app's markup,
            and a heading here would join the *page's* outline — a replica of
            `get_user_orders(uid int4)` is not a section of the landing page. The
            classes are the app's, so it looks the same. */}
        {/* The signature wraps below `md` instead of truncating: a phone window
            is 342px wide, and `get_user_orders(uid int4, …)` cut at the comma
            says nothing about the object it is naming. Above `md` the app's
            single-line truncation is kept. `w-full` is the one addition, and it
            is what makes `truncate` a truncation rather than an overflow: with a
            width of `auto` this box is its own text's min-content width, and a
            nowrap signature longer than the pane (a served copy's detail pane is
            280px at a 768px viewport) grew the header 11px past it — a horizontal
            overflow in a region that only a pointer can scroll. At its own size
            the two forms draw the same glyphs; narrower, this one ellipsises. */}
        <div className="replica-breaks text-lg font-semibold text-text font-mono min-w-0 w-full truncate max-md:whitespace-normal max-md:overflow-visible">
          {item.name}
          {item.signature}
        </div>
        <p className="text-xs text-text-muted capitalize shrink-0">
          {SINGULAR[type]}
          {item.schema ? ` · ${item.schema}` : ""}
        </p>
      </div>

      {/* The detail's content column: the app's horizontal scroller, because a
          field row or a long signature can be wider than the pane. It is a class
          rather than the inline `style` it used to be (`overflow-x: auto` in an
          attribute no stylesheet can outrank) so that a served copy can be told
          what it actually is: `replica-scroller`, a scroller an `inert` copy
          cannot scroll, which `global.css` turns back into a fitting box. The
          computed style in the live replica is unchanged. */}
      <div className="replica-scroller overflow-x-auto w-full">
        <SectionHeader label={FIELD_SECTION[type]} />
        <FieldRows rows={item.detail} labelWidth={labelWidth} />

        {item.arguments && item.arguments.length > 0 && (
          <>
            <SectionHeader label="Arguments" aside={`${item.arguments.length} total`} />
            {item.arguments.map((argument, index) => (
              <div key={argument.name} className="border-b border-border px-4 py-2 flex items-center">
                <div className="w-24 shrink-0">
                  <span className="text-xs text-text-muted">#{index + 1}</span>
                </div>
                <span className="text-sm text-accent-muted font-mono">{argument.name}</span>
                <span className="mx-2 text-border">:</span>
                <span className="text-sm text-text-muted font-mono">{argument.type}</span>
              </div>
            ))}
          </>
        )}

        {item.labels && item.labels.length > 0 && (
          <>
            <SectionHeader label="Values" aside={`${item.labels.length} labels`} />
            <ol>
              {item.labels.map((label, index) => (
                <li key={label} className="border-b border-border px-4 py-2 flex items-center">
                  <span className="text-xs text-text-muted w-12 shrink-0 font-mono">
                    #{index + 1}
                  </span>
                  <span className="text-sm text-accent-muted font-mono">{label}</span>
                </li>
              ))}
            </ol>
          </>
        )}

        {item.note && (
          <div className="border-b border-border px-4 py-2.5">
            <span className="text-xs text-text-muted block mb-1">Comment</span>
            <p className="text-sm text-text leading-relaxed">{item.note}</p>
          </div>
        )}

        {item.source && (
          <>
            <SectionHeader label={sourceLabel} aside={item.language ?? "SQL"} />
            <SyntaxCode source={item.source} />
          </>
        )}
      </div>
    </div>
  );
}

// ─── the page ─────────────────────────────────────────────

export default function ObjectsPanel() {
  const [type, setType] = useState<ObjectType>("functions");
  const [selected, setSelected] = useState(demoObjects.functions[0]?.name ?? "");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const label = objectTypeLabels[type];
  const Icon = TYPE_ICONS[type];
  const items = demoObjects[type];
  const wanted = query.toLowerCase().trim();
  const shown = items.filter(
    (item) => !wanted || `${item.name}${item.signature ?? ""}`.toLowerCase().includes(wanted),
  );
  const current = items.find((item) => item.name === selected) ?? items[0];

  /** The app's `handleTypeChange`: a new type is a new list, so the selection resets. */
  const changeType = (next: ObjectType) => {
    setType(next);
    setQuery("");
    setSelected(demoObjects[next][0]?.name ?? "");
  };

  return (
    // The split is the **container's**, not the viewport's.
    //
    // `md:` alone is a statement about the window, and the panel is not always
    // as wide as the window: the feature timeline serves this same panel inside
    // a two-column card, where it gets **546px** at a 1440px viewport. A `md:`
    // split there gave the 280px list its column and left the detail pane 256px
    // — narrower than one field pair (a `w-24` label and its `px-4` padding are
    // 128px), so every value in the detail's SIGNATURE rows collapsed to 0px
    // and overlapped its neighbour's label, and the object's name was cut to
    // `get_user_or…`.
    //
    // So the split additionally requires the panel's **own** box to clear the
    // container step `@xl` (576px), declared by whatever serves the panel: the
    // replica window, the timeline card, the feature section's evidence. 576 is
    // past the 546 a timeline card gives it (so a card gets the panel's narrow
    // layout) and below the narrowest the split can ever be in the replica
    // window (662px at a 768px viewport), so the hero keeps exactly the layout
    // it had at every width.
    //
    // The detail's own rows get the same treatment one level down, against the
    // **detail pane's** container (`@xs`, 320px): two cells need 2 × (`px-4` +
    // a `w-24` label) = 256px before a value has any room, and below 320 the
    // pair stacks so the label and value each get the full width. 320 is under
    // the 382px the hero's narrowest detail pane is at (a 768px viewport), so
    // the hero's rows sit side by side exactly where they always did.
    <section
      role="region"
      aria-label="Objects panel"
      className="replica-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas md:@xl:flex-row"
    >
      {/* Left panel: toolbar + object list */}
      <div className="flex max-h-56 shrink-0 flex-col overflow-hidden border-b border-border md:@xl:max-h-none md:@xl:w-[280px] md:@xl:border-b-0 md:@xl:border-r">
        <div className="p-3 border-b border-border space-y-2">
          <div className="flex items-center justify-between">
            {/* The app's ghost SelectDropdown, as a native select. */}
            <div className="relative flex min-w-0 items-center">
              <select
                aria-label="Object type"
                value={type}
                onChange={(event) => changeType(event.target.value as ObjectType)}
                className="appearance-none bg-transparent pr-5 text-sm text-text-muted hover:text-text transition-colors outline-none cursor-pointer [&_option]:bg-surface [&_option]:text-text"
              >
                {objectTypes.map((option) => (
                  <option key={option} value={option}>
                    {objectTypeLabels[option]}
                  </option>
                ))}
              </select>
              <PanelGlyph
                name="chevron-down"
                size={14}
                className="pointer-events-none absolute right-0 text-text-muted"
              />
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={searchOpen ? "Close object search" : "Search objects"}
                aria-pressed={searchOpen}
                onClick={() => {
                  setSearchOpen((open) => !open);
                  setQuery("");
                }}
                className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer ${
                  searchOpen
                    ? "text-accent bg-accent/10"
                    : "text-text-muted hover:text-text hover:bg-surface-raised"
                }`}
              >
                <PanelGlyph name="search" size={14} />
              </button>
            </div>
          </div>

          {/* Search input — the app's row, rendered only while it is open, so a
              field nobody can see is never in the tab order. */}
          {searchOpen && (
            <div className="relative flex items-center">
              <PanelGlyph
                name="search"
                size={12}
                className="absolute left-2.5 text-text-muted pointer-events-none"
              />
              <input
                autoFocus
                type="text"
                aria-label="Filter objects"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Filter ${label.toLowerCase()}…`}
                className="w-full bg-transparent border-0 border-b border-border pl-8 pr-7 py-1.5 text-xs text-text placeholder:text-text-muted/60 outline-none focus:border-accent/50 transition-colors"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear filter"
                  onClick={() => setQuery("")}
                  className="absolute right-1 flex items-center justify-center w-5 h-5 rounded text-text-muted hover:text-text cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Object list */}
        <ul
          role="list"
          aria-label={`${label} in the demo`}
          className="min-h-0 flex-1 overflow-y-auto"
          style={{ overscrollBehavior: "none" }}
        >
          {shown.length === 0 && (
            <li className="px-3 py-2 text-sm text-text-muted">No object matches.</li>
          )}
          {shown.map((item) => {
            const isSelected = current?.name === item.name;
            return (
              <li key={item.name}>
                <button
                  type="button"
                  aria-label={item.name}
                  aria-current={isSelected ? "true" : undefined}
                  onClick={() => setSelected(item.name)}
                  className={`w-full group flex items-center gap-1 px-3 py-1 cursor-pointer transition-colors text-left ${
                    isSelected
                      ? "bg-accent/10 text-accent-muted"
                      : "text-text hover:bg-surface-raised"
                  }`}
                >
                  <Icon size={14} className="text-text-muted shrink-0" />
                  <span className="flex-1 text-sm truncate">
                    {item.name}
                    {item.signature}
                  </span>
                  <ChevronRight
                    size={14}
                    aria-hidden="true"
                    className={`text-text-muted shrink-0 transition-transform ${
                      isSelected ? "rotate-90" : ""
                    }`}
                  />
                </button>
              </li>
            );
          })}
        </ul>

        {/* What the visitor just selected, announced rather than silently moved. */}
        <p role="status" aria-live="polite" className="sr-only">
          {current ? `${SINGULAR[type]} ${current.name} selected` : "No object selected"}
        </p>
      </div>

      {/* Right panel: detail view.
          `@container` here, not on the panel: its rows are two cells *within the
          detail*, so their own width — not the whole panel's — is what decides
          whether two cells can sit side by side. */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden @container">
        {current ? (
          <ObjectDetail type={type} item={current} />
        ) : (
          <p className="p-4 text-sm text-text-muted">No object selected.</p>
        )}
      </div>
    </section>
  );
}
