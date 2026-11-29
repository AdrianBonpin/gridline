import { useRef } from "react";
import { CircleAlert, Loader2, Play } from "lucide-react";
import { isDestructiveStatement } from "../demoData";
import type { QueryTab, Workspace } from "../../tour/types";
import DataGrid from "./DataGrid";

/**
 * One query tab: the statement, the run, and the answer. Ported from the app's
 * query workspace — `desktop/src/components/editor/QueryToolbar.tsx`,
 * `editor/QueryEditor.tsx` and `db-viewer/ResultSetPanels.tsx`.
 *
 * The toolbar is the app's: a `border-b` strip at `px-3 py-1.5 text-xs`, the
 * accent **Run Query** button, then the statement's line count, then the right
 * side of the bar — the connection's engine in a bordered mono badge and the
 * statement that this is the demonstration, not a database.
 *
 * The editor area is the app's geometry with a plain textarea in place of
 * Monaco: `.editorLineNumber.foreground` `#5b5b5e` for the gutter, Space Mono at
 * 13px for the code, a transparent background over the canvas, one gutter line
 * per statement line that scrolls with the text. Monaco itself is ~700 KB of
 * JavaScript behind a hero, so the replica draws the app's editor honestly
 * instead of loading the real one — the copy is the same, the keyboard shortcut
 * is the same (`⌘⏎` / `Ctrl+Enter`), the line structure is the same.
 *
 * The result is the app's `Result 1 — N rows` header over the same grid the
 * table view uses. Three states, never two at once:
 *
 * - **nothing run yet**, which says what the demo can answer;
 * - **running**, which says the statement is in flight and blocks a second run;
 * - **answered**, which is either the demo catalogue's rows for the statement or
 *   an explicit refusal, worded differently when the statement was destructive so
 *   `DROP TABLE users;` cannot look like something that worked.
 *
 * Every one of those says so in the same status line, which is in the DOM before
 * the state changes — a live region inserted together with its text is announced
 * unreliably, and the run/answer transition is exactly the change a
 * screen-reader user needs to hear.
 *
 * What it never says is that a database was queried. The answer comes from the
 * demo catalogue, the panel says so, and an answer belongs to the statement that
 * was run rather than to whatever the editor holds now.
 */

/** The app's editor metrics: `fontSize: 13`, `fontFamily: "Space Mono"`. */
const EDITOR_TEXT = "font-heading text-[13px] leading-relaxed";

/**
 * The app's `editorLineNumber.foreground` in its `gridline-sql` theme, as a token
 * rather than a literal: `--color-editor-line-number` (`replica.css`) keeps the
 * app's `#5b5b5e` in the light theme and raises it in dark, where the app's value
 * is 2.92:1 on the app's canvas. `src/lib/textContrast.test.ts` measures it.
 */
const GUTTER_TEXT = "text-editor-line-number";

/** What the status line says in each state; the same node, different text. */
function statusText(tab: QueryTab): string {
  if (tab.status === "running") return "Running the statement…";
  if (tab.outcome === null) return "No statement run yet";
  if (tab.outcome.kind === "rows") return "Answered from the demo catalogue";
  return "This statement is not part of this demo.";
}

export default function QueryEditor({
  tab,
  workspace,
  engine = "POSTGRESQL",
}: {
  tab: QueryTab;
  workspace: Workspace;
  engine?: string;
}) {
  const gutter = useRef<HTMLDivElement>(null);
  const lines = tab.sql.split("\n");
  const running = tab.status === "running";
  const canRun = !running && tab.sql.trim().length > 0;
  const stale = tab.outcome !== null && tab.ranSql !== null && tab.ranSql !== tab.sql;

  const run = () => {
    if (!canRun) return;
    workspace.runQuery(tab.id);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* QueryToolbar */}
      <div className="relative flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5 text-xs text-text-muted">
        <div className="flex items-center gap-1" aria-label="Query toolbar actions">
          <button
            type="button"
            onClick={run}
            disabled={!canRun}
            aria-busy={running}
            aria-label="Run query"
            title="Run query — ⌘⏎"
            className="group shrink-0 whitespace-nowrap flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 font-medium text-white transition-colors hover:bg-accent-hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Play
                className="h-3.5 w-3.5 transition-[fill] duration-150 group-hover:fill-current"
                aria-hidden="true"
              />
            )}
            <span>Run Query</span>
          </button>
        </div>

        <span className="tabular-nums text-[10px]">
          {lines.length} {lines.length === 1 ? "line" : "lines"}
        </span>

        <div className="ml-auto flex items-center gap-2 replica-shrinks">
          <span className="rounded-md border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-text-muted">
            {engine}
          </span>
          <span className="truncate font-mono text-[10px] uppercase tracking-wide text-text-muted">
            demo replica · no database
          </span>
        </div>
      </div>

      {/* The editor: the app's gutter + code area, with a textarea where Monaco is.
          `h-16` on a phone, `md:h-28` above it: below `md` the window is 34rem
          tall (`ReplicaWindow.tsx`) and the toolbar above this wraps to two lines,
          so the app's 96px editor plus its toolbar, tab bar and status line did
          not fit the panel — the result area was pushed past the window's edge. */}
      <div
        role="group"
        aria-label="SQL editor"
        className="replica-editor flex h-16 shrink-0 overflow-hidden focus-within:ring-1 focus-within:ring-inset focus-within:ring-accent md:h-28"
      >
        <div
          ref={gutter}
          aria-hidden="true"
          className={`w-10 shrink-0 overflow-hidden border-r border-border bg-canvas text-right ${GUTTER_TEXT}`}
        >
          <pre className={`m-0 py-2 pr-2 tabular-nums ${EDITOR_TEXT}`}>
            {lines.map((_, index) => index + 1).join("\n")}
          </pre>
        </div>
        <textarea
          aria-label="SQL query"
          value={tab.sql}
          spellCheck={false}
          placeholder="Enter your SQL query…"
          onChange={(event) => workspace.setSql(tab.id, event.target.value)}
          onScroll={(event) => {
            // The gutter is the statement's line structure, so it scrolls with
            // the text it numbers rather than staying where it started.
            if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop;
          }}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              run();
            }
          }}
          className={`min-h-0 flex-1 resize-none bg-transparent px-2.5 py-2 text-text outline-none ${EDITOR_TEXT}`}
        />
      </div>

      <div className="flex flex-col flex-1 min-h-0 border-t border-border">
        <p
          role="status"
          className="flex shrink-0 items-center gap-1.5 border-b border-border px-3 py-1.5 text-xs text-text-muted"
        >
          {running && (
            <Loader2
              size={12}
              aria-hidden="true"
              className="shrink-0 animate-spin text-accent motion-reduce:animate-none"
            />
          )}
          {tab.outcome?.kind === "unsupported" && !running && (
            <CircleAlert size={12} aria-hidden="true" className="shrink-0 text-amber-400" />
          )}
          <span className={!running && tab.outcome?.kind === "rows" ? "text-accent-muted" : undefined}>
            {statusText(tab)}
          </span>
          {stale && (
            <span className="ml-auto truncate text-text-muted">
              {tab.outcome?.kind === "rows"
                ? "This answer belongs to the statement you ran; the editor text has changed since."
                : "The statement refused above is the one you ran; the editor text has changed since."}
            </span>
          )}
        </p>

        {/* Every state here that is text rather than a grid scrolls inside the
            space the window leaves it. On a phone the window is 34rem tall, so
            this region is only a few lines high: without a scroll region the
            window's own `overflow-hidden` cut the sentence off mid-line, which is
            what "clipped" meant here. */}
        {running ? (
          <div aria-hidden="true" className="px-3 py-3">
            <div className="h-0.5 w-full overflow-hidden rounded-full bg-border">
              <div className="h-full w-1/3 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
            </div>
          </div>
        ) : tab.outcome === null ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            <p className="text-xs leading-relaxed text-text-muted">
              Run the statement to see the answer the demo has for it. Only the statements in History
              have one; anything else is refused rather than invented.
            </p>
          </div>
        ) : tab.outcome.kind === "rows" ? (
          <>
            {/* ResultSetPanels' header, verbatim: the app labels every result set. */}
            <header className="px-3 py-1.5 text-xs text-text-muted bg-surface-raised border-b border-border flex items-center gap-2 shrink-0">
              <span className="font-medium text-text">Result 1</span>
              <span>
                — {tab.outcome.rows.length} row{tab.outcome.rows.length === 1 ? "" : "s"}
              </span>
            </header>
            <DataGrid
              label="Query result"
              columns={tab.outcome.columns}
              rows={tab.outcome.rows}
              selectedRows={tab.view.rows}
              activeCell={tab.view.cell}
              sort={tab.view.sort}
              staged={() => undefined}
              editable={false}
              readOnlyNote="A query result has no row identity to write back to."
              onSelectCell={(cell) => workspace.selectCell(tab.id, cell)}
              onToggleRow={(rowKey) => workspace.toggleRow(tab.id, rowKey)}
              onSelectAll={(rowKeys) => workspace.setRowsSelected(tab.id, rowKeys)}
              onSort={(col) => workspace.sortBy(tab.id, col)}
              onCommitEdit={() => undefined}
            />
          </>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <pre className="overflow-x-auto rounded-md bg-canvas border border-border px-3 py-2 font-mono text-xs text-text-muted">
              {tab.outcome.sql}
            </pre>
            {isDestructiveStatement(tab.outcome.sql) && (
              <p className="mt-1.5 text-xs leading-relaxed text-text-muted">
                It would change the database, so nothing here was changed: the replica has no
                database to write to. In the application, a statement like this asks you to confirm
                before it runs.
              </p>
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-text-muted">
              The replica carries no SQL engine, so it will not invent an answer. These are the
              statements it has one for:
            </p>
            <ul className="mt-1.5 space-y-0.5">
              {tab.outcome.supported.map((sql) => (
                <li key={sql} className="font-mono text-xs text-text-muted">
                  {sql}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
