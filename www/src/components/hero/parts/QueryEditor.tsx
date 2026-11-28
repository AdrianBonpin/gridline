import { useRef } from "react";
import { CircleAlert, Loader2, Play } from "lucide-react";
import { isDestructiveStatement } from "../demoData";
import type { QueryTab, Workspace } from "../../tour/types";
import DataGrid from "./DataGrid";

/**
 * One query tab: the statement, the run, and the answer.
 *
 * The editor is code, not a form field — a line-number gutter, one grid line per
 * statement line, and the application's run shortcut — because the panel's job
 * is to show what Gridline's editor is like. It is a `<textarea>` beside a
 * gutter rather than an embedded Monaco: the site's JavaScript budget rules out
 * the real editor, and a 700 KB code editor behind a hero would be a worse lie
 * than a plain one drawn honestly.
 *
 * Three states, never two at once:
 *
 * - **nothing run yet**, which says what the demo can answer;
 * - **running**, which says the statement is in flight and blocks a second run;
 * - **answered**, which is either the demo catalogue's rows for the statement or
 *   an explicit refusal, worded differently when the statement was destructive so
 *   `DROP TABLE users;` cannot look like something that worked.
 *
 * Every one of those says so in the same status line, which is in the DOM before
 * the state changes — a live region that is inserted together with its text is
 * announced unreliably, and the run/answer transition is exactly the change a
 * screen-reader user needs to hear.
 *
 * What it never says is that a database was queried. The answer comes from the
 * demo catalogue, the panel says so, and an answer belongs to the statement that
 * was run rather than to whatever the editor holds now.
 */

/** The one class every line of the editor shares, so the gutter lines up. */
const EDITOR_TEXT = "font-mono text-[11px] leading-relaxed";

/** What the status line says in each state; the same node, different text. */
function statusText(tab: QueryTab): string {
  if (tab.status === "running") return "Running the statement…";
  if (tab.outcome === null) return "No statement run yet";
  if (tab.outcome.kind === "rows") return "Answered from the demo catalogue";
  return "This statement is not part of this demo.";
}

export default function QueryEditor({ tab, workspace }: { tab: QueryTab; workspace: Workspace }) {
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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] px-2 py-1.5">
        <button
          type="button"
          onClick={run}
          disabled={!canRun}
          aria-busy={running}
          className="flex items-center gap-1 rounded bg-[var(--accent)] px-2 py-1 text-[10px] font-medium text-[var(--bg)] enabled:hover:opacity-90 disabled:opacity-50"
        >
          {running ? (
            <Loader2 size={9} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Play size={9} aria-hidden="true" className="fill-current" />
          )}
          Run query
          <span aria-hidden="true" className="ml-1 opacity-60">
            ⌘↵
          </span>
        </button>
        <span className="tabular-nums text-[9px] text-[var(--text-subtle)]">
          {lines.length} {lines.length === 1 ? "line" : "lines"}
        </span>
        <span className="ml-auto truncate font-mono text-[9px] uppercase tracking-wide text-[var(--text-subtle)]">
          demo replica · no database
        </span>
      </div>

      <div
        role="group"
        aria-label="SQL editor"
        className="flex h-24 shrink-0 overflow-hidden focus-within:ring-1 focus-within:ring-inset focus-within:ring-[var(--accent)] md:h-28"
      >
        <div
          ref={gutter}
          aria-hidden="true"
          className="w-9 shrink-0 overflow-hidden border-r border-[var(--border)] bg-[var(--surface)] text-right"
        >
          <pre className={`m-0 py-2.5 pr-1.5 tabular-nums text-[var(--text-subtle)] ${EDITOR_TEXT}`}>
            {lines.map((_, index) => index + 1).join("\n")}
          </pre>
        </div>
        <textarea
          aria-label="SQL query"
          value={tab.sql}
          spellCheck={false}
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
          className={`min-h-0 flex-1 resize-none bg-transparent px-2.5 py-2.5 text-[var(--text)] outline-none ${EDITOR_TEXT}`}
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col border-t border-[var(--border)]">
        <p
          role="status"
          className="flex shrink-0 items-center gap-1.5 border-b border-[var(--border)] px-3 py-1.5 text-[10px] text-[var(--text-muted)]"
        >
          {running && (
            <Loader2
              size={10}
              aria-hidden="true"
              className="shrink-0 animate-spin text-[var(--accent)] motion-reduce:animate-none"
            />
          )}
          {tab.outcome?.kind === "unsupported" && !running && (
            <CircleAlert size={10} aria-hidden="true" className="shrink-0 text-[var(--accent)]" />
          )}
          <span
            className={
              !running && tab.outcome?.kind === "rows" ? "text-[var(--accent)]" : undefined
            }
          >
            {statusText(tab)}
          </span>
          {stale && (
            <span className="ml-auto truncate text-[var(--text-subtle)]">
              {tab.outcome?.kind === "rows"
                ? "This answer belongs to the statement you ran; the editor text has changed since."
                : "The statement refused above is the one you ran; the editor text has changed since."}
            </span>
          )}
        </p>

        {running ? (
          <div aria-hidden="true" className="px-3 py-3">
            <div className="h-0.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
              <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)] motion-reduce:animate-none" />
            </div>
          </div>
        ) : tab.outcome === null ? (
          <p className="px-3 py-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Run the statement to see the answer the demo has for it. Only the statements in History
            have one; anything else is refused rather than invented.
          </p>
        ) : tab.outcome.kind === "rows" ? (
          <DataGrid
            label="Query result"
            columns={tab.outcome.columns}
            rows={tab.outcome.rows}
            selectedRows={tab.view.rows}
            activeCell={tab.view.cell}
            sort={tab.view.sort}
            staged={() => undefined}
            editable={false}
            onSelectCell={(cell) => workspace.selectCell(tab.id, cell)}
            onToggleRow={(rowKey) => workspace.toggleRow(tab.id, rowKey)}
            onSelectAll={(rowKeys) => workspace.setRowsSelected(tab.id, rowKeys)}
            onSort={(col) => workspace.sortBy(tab.id, col)}
            onCommitEdit={() => undefined}
          />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <pre className="overflow-x-auto rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-[10px] text-[var(--text-muted)]">
              {tab.outcome.sql}
            </pre>
            {isDestructiveStatement(tab.outcome.sql) && (
              <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
                It would change the database, so nothing here was changed: the replica has no
                database to write to. In the application, a statement like this asks you to confirm
                before it runs.
              </p>
            )}
            <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
              The replica carries no SQL engine, so it will not invent an answer. These are the
              statements it has one for:
            </p>
            <ul className="mt-1.5 space-y-0.5">
              {tab.outcome.supported.map((sql) => (
                <li key={sql} className="font-mono text-[10px] text-[var(--text-muted)]">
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
