import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronRight,
  Command,
  Database,
  Download,
  Filter,
  Folder as FolderIcon,
  FolderPlus,
  Home,
  Plus,
  Search,
  Settings as SettingsIcon,
  Tag as TagIcon,
  Upload,
} from "lucide-react";
import {
  dbTypeLabels,
  demoConnections,
  demoFolders,
  demoRecent,
  demoTags,
  environmentStyles,
  tagByName,
  type DemoConnection,
  type DemoDbType,
} from "../demoData";
import type { PanelProps } from "../../tour/types";

/**
 * Home: the saved connections, ported from the app's `HomeScreen`, `ActionRow`,
 * `SearchBar`, `RecentConnectionsStrip`, `FolderBreadcrumb`, `ConnectionGrid`,
 * `ConnectionCard`, `TagBadge` and `DbIcon`.
 *
 * The layout is the app's, top to bottom: the centred `max-w-xl` pill search with
 * its ⌘K badge, the action row (**Saved Connections** in `font-heading text-lg`;
 * the outlined Tags and Filters pills with their count badges; a plain New Folder
 * button; then Import / Export ⌄ and Settings on the right), the **RECENT** strip
 * of rounded-full chips, the breadcrumb that starts at **All Connections**, and
 * the grid — folder cards and connection cards on `repeat(auto-fill, minmax(260px,
 * 1fr))` — the app's own rule, so it is 4-up across the replica's 1102px Home
 * screen (the app shows 4-up in a 1280px window) and collapses to one column on a
 * phone. The replica writes the minimum as `min(260px, 100%)`, the one departure in
 * that rule: a served copy's content box can be narrower than 260px (234px at a
 * 390px viewport), and a bare minimum there pushed 2px of a card's border past the
 * frame. The app's window is never that narrow, so the two forms agree everywhere
 * the app itself runs. Home also owns that width: it is the one stop the replica
 * draws no rail beside, exactly as `App.tsx` renders `HomeScreen` as a whole
 * screen.
 *
 * The cards are the app's cards: a rounded-xl `bg-surface` panel with a 1px
 * `border-border` that brightens to `border-border-hover`, a `w-9 h-9 rounded-lg
 * bg-surface-raised` icon well, a semibold name, the engine's label beside a
 * tinted environment pill, `host:port` in `font-mono text-xs text-text-muted`, and
 * tag pills tinted with each tag's own colour.
 *
 * What is real here: the search (which searches across folders, as the app's does,
 * and says so), the tag and engine filters with the app's OR semantics and count
 * badges, the folder drill-down and breadcrumb, the recent strip, the star filter
 * the app keeps in its tags menu, and opening a connection (it labels the
 * replica's window and shows the demo schema).
 *
 * **The replica carries no headings.** The app draws these labels with `<h2>`
 * and `<h3>`, and this component is the app's markup — but a heading inside the
 * replica is a heading in the *page's* outline: a screen reader's heading list
 * and a crawler's outline would see the app's internal "Saved Connections" and
 * "Recent" as structure of the landing page, directly under its one `<h1>`. So
 * both labels are `<div>`s carrying the identical classes and text — visually the
 * same, semantically absent. The same rule holds in the static timeline copies,
 * which render this component at build time. The hero replica is interactive, so
 * it is not hidden from assistive technology; the headings are simply demoted.
 *
 * Four departures, each stated:
 *
 * 1. **No card menu (⋮).** Its items — favourite, test connection, copy URL,
 *    edit / duplicate / delete — all act on a saved connection's stored record,
 *    which the replica does not have. A rendered menu whose every item does
 *    nothing is the defect the tour's own inert-control test exists to catch.
 * 2. **No bulk-selection checkbox per card, and no drag handle.** Both exist to
 *    drive actions the replica does not have (Move to folder, bulk delete,
 *    drag-to-file) — a checkbox or a grab handle that changes nothing is the same
 *    defect as a menu that does nothing. For the same reason an open folder shows
 *    no Edit / Delete controls: the app's edit the folder record.
 * 3. **New Connection, New Folder, Import / Export and Settings lead to screens
 *    the replica does not have** (a two-stage connection form, a folder dialog, a
 *    file picker, the settings screen). They render where the app renders them and
 *    each says, in one line, exactly what it does in Gridline — rather than
 *    pretending to do it.
 * 4. **The icon well holds a database glyph in the engine's brand colour** rather
 *    than simple-icons' brand mark: the three marks this demo needs are 9.9 KB of
 *    path data, and `Home` is the page's one eager chunk (see
 *    `lib/panel-payload.test.ts`). The well, its size, its rounding and the
 *    engine's colour are the app's; only the path is generic.
 */

/** The engine's brand colour, from the app's `DB_COLORS` (simple-icons' hex). */
const DB_COLORS: Record<DemoDbType, string> = {
  postgresql: "#4169E1",
  mysql: "#4479A1",
  sqlite: "#003B57",
};

/* The app's `ui/Button.tsx` and `ui/Input.tsx`, verbatim: a pill with a 1px
   border on every variant, and a `rounded-lg` field (pill inputs were retired in
   the app in v0.7.0). Local, because these two panels' worth of chrome is the only
   place the replica needs them. */
const BUTTON =
  "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all cursor-pointer border border-border hover:border-border-hover";
const VARIANT = {
  primary: "bg-accent text-white hover:bg-accent-hover",
  secondary: "bg-surface-raised text-text-muted hover:text-text",
  ghost: "bg-transparent text-text-muted hover:text-text",
};

function Button({
  variant = "primary",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; children: ReactNode }) {
  return (
    <button className={`${BUTTON} ${VARIANT[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

/** The app's card shell: `ConnectionCard` and the folder card share these classes. */
const CARD =
  "relative group rounded-xl border transition-colors bg-surface border-border hover:border-border-hover";

/** The app's dropdown surface (ActionRow's selection menu, ImportExportMenu, the filter menus). */
const MENU = "absolute mt-1 rounded-xl bg-surface border border-border py-1 z-20 shadow-lg";

/** One checkbox row in a filter menu. */
function FilterRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle(): void;
}) {
  return (
    <label
      className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
        checked ? "bg-accent/10" : "hover:bg-surface-raised"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="w-4 h-4 rounded border-border accent-accent cursor-pointer"
      />
      <span className={checked ? "text-accent-muted" : "text-text"}>{label}</span>
    </label>
  );
}

/** `TagBadge`: the tag's colour at full strength on its own 8% fill; a `<button>`
 * when it toggles a filter, exactly as the app renders it. */
function TagBadge({ name, onToggle }: { name: string; onToggle?: (name: string) => void }) {
  const tag = tagByName(name);
  const style = { borderColor: tag.color, color: tag.color, backgroundColor: `${tag.color}15` };
  const className = `text-xs px-2 py-0.5 rounded-full border ${onToggle ? "cursor-pointer hover:brightness-125" : ""}`;
  return onToggle ? (
    <button type="button" onClick={() => onToggle(name)} className={className} style={style}>
      {tag.name}
    </button>
  ) : (
    <span className={className} style={style}>
      {tag.name}
    </span>
  );
}

/**
 * `DbIcon`: the app's mark in the size the app asks for at each site — 20px in a
 * connection card's well (`ConnectionCard`), 14px in a recent-connections chip
 * (`RecentConnectionsStrip` passes `size={14}`). The app's default is 20.
 */
const DbIcon = ({ type, size = 20 }: { type: DemoDbType; size?: number }) => (
  <Database size={size} style={{ color: DB_COLORS[type] }} aria-hidden="true" />
);

export default function HomePanel({ workspace, onSelectStop }: PanelProps) {
  const [folder, setFolder] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [dbFilter, setDbFilter] = useState<DemoDbType[]>([]);
  const [menu, setMenu] = useState<null | "tags" | "filters" | "io">(null);
  const [notice, setNotice] = useState<string | null>(null);

  const wanted = filter.trim().toLowerCase();
  const searching = wanted.length > 0;
  const hasFilters = tagFilter.length > 0 || dbFilter.length > 0;

  const toggle = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];

  /** The app's filter rules: the search text, any selected tag, any selected engine. */
  const matches = (connection: DemoConnection) =>
    (!searching ||
      connection.name.toLowerCase().includes(wanted) ||
      connection.host.toLowerCase().includes(wanted) ||
      connection.tags.some((tag) => tag.includes(wanted))) &&
    (tagFilter.length === 0 || connection.tags.some((tag) => tagFilter.includes(tag))) &&
    (dbFilter.length === 0 || dbFilter.includes(connection.db_type));

  const visible = demoConnections.filter(matches);
  // A folder card is hidden when a filter excludes everything in it, unless the
  // folder itself carries a selected tag — the app's rule.
  const folders =
    searching || folder !== null
      ? []
      : demoFolders.filter(
          (candidate) =>
            !hasFilters ||
            candidate.tags.some((tag) => tagFilter.includes(tag)) ||
            demoConnections.some(
              (connection) => connection.folder === candidate.name && matches(connection),
            ),
        );
  const direct = searching ? visible : visible.filter((connection) => connection.folder === folder);
  const itemCount = (name: string) =>
    demoConnections.filter((connection) => connection.folder === name).length;
  /** The tags connections actually carry: a folder's own tags are not filters. */
  const connectionTags = demoTags.filter((tag) =>
    demoConnections.some((connection) => connection.tags.includes(tag.name)),
  );

  const open = (connection: DemoConnection) => {
    workspace.openConnection(connection.name);
    onSelectStop("explorer");
  };

  const pill = (active: boolean) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border transition-all cursor-pointer ${
      active
        ? "bg-accent/10 border-accent text-accent-muted"
        : "bg-transparent border-border text-text-muted hover:text-text hover:border-border-hover"
    }`;

  /**
   * One sentence for the five controls whose screens the replica does not have.
   * Each renders where the app renders it and says what it does in Gridline rather
   * than pretending to do it — and saying it once, naming the control, keeps this
   * the page's eager chunk.
   */
  const notHere = (label: string) =>
    setNotice(`${label} opens Gridline's own screen; the replica shows the tour's panels and demo data.`);

  const countBadge = (count: number) => (
    <span className="ml-0.5 flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 rounded-full text-[10px] bg-accent text-white">
      {count}
    </span>
  );

  return (
    <section
      role="region"
      aria-label="Home panel"
      className="replica-surface flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* The app's Home is the screen a window scrolls; the replica's window is a
          fixed-shape frame, so the screen scrolls inside the frame instead. */}
      <div className="flex-1 overflow-y-auto" style={{ overscrollBehavior: "none" }}>
        <div className="min-h-full p-6 bg-canvas select-none max-w-7xl mx-auto">
          {/* SearchBar */}
          <div className="mb-6 flex items-center justify-center w-full">
            <div className="relative w-full max-w-xl">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" size={16} />
              <input
                aria-label="Search connections"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Search connections, folders, tags... or paste a DB URL"
                className="w-full rounded-lg bg-surface border border-border px-4 py-2 text-sm text-text placeholder-text-muted/60 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/50 transition-colors cursor-pointer pl-10 pr-14"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-border bg-surface-raised text-text-muted text-xs pointer-events-none">
                <Command size={10} />
                <span>K</span>
              </div>
            </div>
          </div>

          {/* ActionRow */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              {/* A `div`, not an `<h2>`: see "the replica carries no headings" above. */}
              <div className="font-heading text-lg text-text">Saved Connections</div>
              <Button className="shrink-0 whitespace-nowrap" onClick={() => notHere("New Connection")}>
                <Plus size={14} /> New Connection
              </Button>
            </div>

            <div className="flex items-center gap-2">
              {/* TagFilterDropdown */}
              <div className="relative inline-block">
                <button
                  type="button"
                  aria-pressed={tagFilter.length > 0}
                  onClick={() => setMenu(menu === "tags" ? null : "tags")}
                  className={pill(tagFilter.length > 0)}
                >
                  <TagIcon size={14} />
                  <span>Tags</span>
                  {tagFilter.length > 0 && countBadge(tagFilter.length)}
                </button>
                {menu === "tags" && (
                  <div className={`${MENU} left-0 min-w-[12rem] p-1.5 max-h-48 overflow-y-auto`}>
                    {connectionTags.map((tag) => (
                      <FilterRow
                        key={tag.name}
                        label={tag.name}
                        checked={tagFilter.includes(tag.name)}
                        onToggle={() => setTagFilter((previous) => toggle(previous, tag.name))}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* DbTypeFilterDropdown */}
              <div className="relative inline-block">
                <button
                  type="button"
                  aria-pressed={dbFilter.length > 0}
                  onClick={() => setMenu(menu === "filters" ? null : "filters")}
                  className={pill(dbFilter.length > 0)}
                >
                  <Filter size={14} />
                  <span>Filters</span>
                  {dbFilter.length > 0 && countBadge(dbFilter.length)}
                </button>
                {menu === "filters" && (
                  <div className={`${MENU} left-0 min-w-[12rem] p-1.5`}>
                    {(["postgresql", "mysql", "sqlite"] as DemoDbType[]).map((dbType) => (
                      <FilterRow
                        key={dbType}
                        label={dbTypeLabels[dbType]}
                        checked={dbFilter.includes(dbType)}
                        onToggle={() => setDbFilter((previous) => toggle(previous, dbType))}
                      />
                    ))}
                    <div className="border-t border-border my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        setDbFilter([]);
                        setTagFilter([]);
                        setMenu(null);
                      }}
                      className="w-full text-left px-2 py-1.5 text-xs text-text-muted hover:text-text hover:bg-surface-raised rounded-lg transition-colors cursor-pointer"
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>

              <Button
                variant="ghost"
                className="text-xs border-0"
                onClick={() => notHere("New Folder")}
              >
                <FolderPlus size={14} /> New Folder
              </Button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <div className="relative">
                <Button
                  variant="secondary"
                  aria-expanded={menu === "io"}
                  onClick={() => setMenu(menu === "io" ? null : "io")}
                >
                  Import / Export <ChevronDown size={14} />
                </Button>
                {menu === "io" && (
                  <div className={`${MENU} right-0 mt-2 min-w-[160px]`}>
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(null);
                        notHere("Import Connections");
                      }}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-text-muted hover:text-text hover:bg-surface-raised w-full text-left transition-colors cursor-pointer"
                    >
                      <Upload size={14} /> Import Connections
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(null);
                        notHere("Export Connections");
                      }}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-text-muted hover:text-text hover:bg-surface-raised w-full text-left transition-colors cursor-pointer"
                    >
                      <Download size={14} /> Export Connections
                    </button>
                  </div>
                )}
              </div>
              <Button
                variant="ghost"
                className="text-xs"
                onClick={() => notHere("Settings")}
              >
                <SettingsIcon size={14} /> Settings
              </Button>
            </div>
          </div>

          {notice && (
            <p className="mb-4 rounded-lg border border-border bg-surface px-3 py-2 text-xs leading-relaxed text-text-muted">
              {notice}
            </p>
          )}

          {/* RecentConnectionsStrip — the app shows it at the root only. */}
          {folder === null && !searching && (
            <div className="mb-4">
              {/* A `div` for the same reason: this is the app's strip label, not
                  a section of the page. */}
              <div className="text-xs font-medium text-text-muted uppercase tracking-wide mb-2">
                Recent
              </div>
              {/* Below `md` the strip wraps instead of scrolling: at 342px the
                  scroll left a chip sliced in half at the panel's edge, which
                  reads as a broken row rather than as "there is more". Wrapping
                  costs two lines of height in a panel that already scrolls, and
                  loses nothing. */}
              {/* The row is marked for the served copies, where the same scroll
                  is unreachable: `replica-scroller` removes it and
                  `replica-wraps-row` puts the chips on a second line instead — at
                  a 546px card the `md:` scroller cut the fifth chip. Both markers
                  are inert outside a copy (`global.css`). */}
              <div className="replica-scroller replica-wraps-row flex flex-wrap items-center gap-2 pb-1 md:flex-nowrap md:overflow-x-auto">
                {demoRecent.map((id) => {
                  const connection = demoConnections.find((candidate) => candidate.id === id);
                  return connection ? (
                    <button
                      key={id}
                      type="button"
                      onClick={() => open(connection)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-border hover:border-border-hover text-sm text-text transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <DbIcon type={connection.db_type} size={14} />
                      <span className="truncate max-w-[180px]">{connection.name}</span>
                    </button>
                  ) : null;
                })}
              </div>
            </div>
          )}

          {/* FolderBreadcrumb */}
          <nav className="mb-4 flex items-center gap-1 text-sm text-text-muted">
            {searching ? (
              <>
                <span className="flex items-center gap-1 px-2 py-1 text-text">
                  <Search size={14} />
                  <span>Showing Search Results</span>
                </span>
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setFilter("")}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-text-muted hover:text-text hover:bg-surface-raised transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-current={folder === null ? "page" : undefined}
                  onClick={() => setFolder(null)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors ${
                    folder === null ? "text-text" : "hover:text-text hover:bg-surface-raised"
                  }`}
                >
                  <Home size={14} />
                  <span>All Connections</span>
                </button>
                {folder !== null && (
                  <>
                    <ChevronRight size={14} />
                    <button type="button" aria-current="page" className="px-2 py-1 rounded-md text-text">
                      {folder}
                    </button>
                  </>
                )}
              </>
            )}
          </nav>

          {/* ConnectionGrid */}
          {folders.length === 0 && direct.length === 0 ? (
            <div className="text-center w-full py-16 text-text-muted">
              {searching
                ? "No connections match your search."
                : folder !== null
                  ? "This folder is empty. Add a connection or subfolder."
                  : "No connections yet. Create one to get started."}
            </div>
          ) : (
            // `min(260px, 100%)`, not a bare `260px`: a card may not be wider than
            // the column it sits in. The app's rule is `minmax(260px, 1fr)`, which
            // holds where the app's own screen is 1280px wide; the replica's Home
            // is narrow — a served copy's content box is 234px at a 390px
            // viewport — and a 260px minimum there put 2px of the card's border
            // past the frame, a horizontal scroll in a region only a pointer can
            // scroll. Above 260px the two forms are the same number.
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(260px, 100%), 1fr))" }}
            >
              {folders.map((candidate) => {
                const count = itemCount(candidate.name);
                return (
                  <div
                    key={candidate.name}
                    className={CARD}
                  >
                    <button
                      type="button"
                      aria-label={`Open ${candidate.name} folder`}
                      onClick={() => setFolder(candidate.name)}
                      className="w-full p-3 text-left min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <FolderIcon size={18} className="text-text-muted" />
                        <span className="font-semibold text-sm truncate text-text">
                          {candidate.name}
                        </span>
                      </div>
                      <div className="text-xs text-text-muted mt-1">
                        {count > 0 ? `${count} item${count === 1 ? "" : "s"}` : "Empty folder"}
                      </div>
                      {candidate.tags.length > 0 && (
                        <div className="flex gap-1 flex-wrap mt-2">
                          {candidate.tags.map((tag) => (
                            <TagBadge key={tag} name={tag} />
                          ))}
                        </div>
                      )}
                    </button>
                  </div>
                );
              })}

              {direct.map((connection) => {
                const environment = environmentStyles[connection.environment.toLowerCase()];
                const host = connection.port
                  ? `${connection.host}:${connection.port}`
                  : connection.host;
                return (
                  <button
                    key={connection.id}
                    type="button"
                    aria-label={`Open ${connection.name}`}
                    onClick={() => open(connection)}
                    className={`${CARD} cursor-pointer text-left w-full`}
                  >
                    <span className="block p-4">
                      <span className="flex items-center gap-3 mb-2">
                        <span className="w-9 h-9 rounded-lg bg-surface-raised border border-border flex items-center justify-center overflow-hidden">
                          <DbIcon type={connection.db_type} />
                        </span>
                        <span className="flex-1 min-w-0 block">
                          <span className="block font-semibold truncate text-text">{connection.name}</span>
                          <span className="flex items-center gap-2">
                            <span className="text-xs text-text-muted">
                              {dbTypeLabels[connection.db_type]}
                            </span>
                            {environment && (
                              <span
                                className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none ${environment.className}`}
                              >
                                {environment.label}
                              </span>
                            )}
                          </span>
                        </span>
                      </span>
                      <span className="block text-xs text-text-muted mb-2 font-mono truncate">{host}</span>
                      <span className="flex gap-1 flex-wrap max-md:max-h-none max-h-7 whitespace-nowrap">
                        {connection.tags.map((tag) => (
                          <span key={tag} className="shrink-0 whitespace-nowrap">
                            <TagBadge
                              name={tag}
                              onToggle={(name) => setTagFilter((previous) => toggle(previous, name))}
                            />
                          </span>
                        ))}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
