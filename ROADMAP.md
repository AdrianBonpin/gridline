# Gridline Roadmap

Status legend: ✅ Shipped · 🏗️ In development · 🎯 Next up · 📋 In the queue · 🔮 Planned

This file is the **source of truth** for what Gridline is building. [AGENTS.md](./AGENTS.md) and [README.md](./README.md) link here — keep this current as priorities shift.

---

## ✅ Shipped (0.9.2)

- **SSH host trust before authentication** — a server's host key is verified before any password, key or passphrase is sent: known hosts connect silently, an unknown host blocks authentication until its fingerprint is accepted once and remembered, a changed key fails closed with both fingerprints, and replacing stale trust is a separate re-enrollment flow with no override in the authentication error path ([#72](https://github.com/AdrianBonpin/gridline/issues/72), [#98](https://github.com/AdrianBonpin/gridline/issues/98)).
- **TLS fails closed and verifies the real host** — unrecognised TLS modes are rejected at save, import and connect instead of silently connecting in plaintext, and certificate verification through an SSH tunnel validates the original database hostname rather than the loopback endpoint (MySQL refuses `verify-full` through a tunnel rather than weakening it) ([#73](https://github.com/AdrianBonpin/gridline/issues/73)).
- **File Grants** — every file-touching flow (backup output, restore input, streamed export, CSV/JSON import, settings import/export, connection transfer, diagram image export) consumes a backend-issued, intent-scoped, single-use grant that expires five minutes after selection; a renderer-supplied path authorizes nothing, output publishes through a temporary sibling, and an expired/used/wrong-intent grant produces a visible recovery state ([#79](https://github.com/AdrianBonpin/gridline/issues/79), [#99](https://github.com/AdrianBonpin/gridline/issues/99)).
- **Data safety** — SQLite rebuilds run in one transaction and either reproduce the table's schema metadata or refuse before mutating; single-row writes are transactional and conflict-aware over full Row Identity; PostgreSQL restores are transactional or require explicit risk acceptance; MySQL restores parse dialect escapes and clean only what the dump recreates; SQLite dumps are snapshot-consistent and lossless or refused ([#104](https://github.com/AdrianBonpin/gridline/issues/104), [#106](https://github.com/AdrianBonpin/gridline/issues/106), [#110](https://github.com/AdrianBonpin/gridline/issues/110), [#111](https://github.com/AdrianBonpin/gridline/issues/111), [#109](https://github.com/AdrianBonpin/gridline/issues/109)).
- **Query safety** — every Execution Entry Point (run, re-run, history/saved, pagination, refresh, export) shares one guard, classification reads the whole script and fails closed on uncertainty, export is validated and executed read-only in the backend, a confirmation is bound to its request, and each request executes once ([#96](https://github.com/AdrianBonpin/gridline/issues/96), [#69](https://github.com/AdrianBonpin/gridline/issues/69), [#97](https://github.com/AdrianBonpin/gridline/issues/97), [#107](https://github.com/AdrianBonpin/gridline/issues/107), [#70](https://github.com/AdrianBonpin/gridline/issues/70)).
- **Reliability** — tool jobs are owned and cancellable with process-tree termination on cancel and on quit, probes are bounded, connections and tabs are no longer blocked by another connection's slow work, and a disconnect closes pool, tunnel and cancellation state together while a failed reconnect keeps the working session ([#75](https://github.com/AdrianBonpin/gridline/issues/75), [#80](https://github.com/AdrianBonpin/gridline/issues/80), [#74](https://github.com/AdrianBonpin/gridline/issues/74)).
- **Release hardening** — one GitHub release pipeline with a release gate, pinned actions, job-scoped tokens, verified tool inputs, fail-closed macOS signing/notarization verification, validated cask rendering, dependency advisories remediated with governed exceptions, cross-platform compile/test coverage, and a version-consistency test that covers every manifest, the landing page, the changelog, the README and this file ([#88](https://github.com/AdrianBonpin/gridline/issues/88), [#101](https://github.com/AdrianBonpin/gridline/issues/101), [#102](https://github.com/AdrianBonpin/gridline/issues/102), [#91](https://github.com/AdrianBonpin/gridline/issues/91)).
- **Linux support language corrected; #62 still open** — releases are one Ubuntu 22.04 x86_64 build repackaged as `.deb`/`.rpm`/`.AppImage`, with no per-distribution certification and no ARM build. [Issue #62](https://github.com/AdrianBonpin/gridline/issues/62) (AppImage black window on Fedora) remains open with no root cause and no shipped fix; the README now carries a diagnostic checklist (exact Fedora release, session type, GPU/driver, terminal output, workaround ladder) so it can be reproduced from evidence ([#85](https://github.com/AdrianBonpin/gridline/issues/85)).
- **Version bump** 0.8.4 → **0.9.2**.

## ✅ Shipped (0.8.4)

- **Restore and sync report failures** — PostgreSQL plain restore/sync abort on the first failure (`psql --no-psqlrc -v ON_ERROR_STOP=1`, `pg_restore --exit-on-error`) ([#49](https://github.com/AdrianBonpin/gridline/issues/49)); SQLite clean restore is one atomic `BEGIN IMMEDIATE` that rolls back on a bad dump and rejects `VACUUM`/`ATTACH`/`DETACH` before mutating anything ([#48](https://github.com/AdrianBonpin/gridline/issues/48)); MySQL sync no longer emits `--databases` (so it cannot `CREATE DATABASE`/`USE` the source), checks the dump's exit status before the restore's, drains dump stderr on a thread, and derives TLS per endpoint — and MariaDB connections reach the MySQL Tools paths instead of the SQLite ones ([#47](https://github.com/AdrianBonpin/gridline/issues/47)).
- **The destructive-query guard reads the whole script** — every statement is classified before anything runs (`SELECT 1; DROP TABLE demo;` prompts), the dialog names the offending statement, unknown verbs fail closed, `WITH` chains are classified by their CTE bodies, and schema-changing scripts refresh the object tree ([#50](https://github.com/AdrianBonpin/gridline/issues/50)).
- **SSH tunnels no longer hang** — a tunnelled connection could stall right after SSH authentication (PostgreSQL *Test connection* spinning forever, pool clients hanging behind the tunnel), because the forwarder's read and write threads shared one blocking session mutex, so a waiting read blocked the client's first packet. A single nonblocking forwarding worker now drives the whole session, serves multiple concurrent pool clients, bounds SSH connect/handshake/auth at 10 s, and the PostgreSQL probe has a 10 s deadline instead of an unbounded wait. Reported and fixed by @Amikas (#57).
- **Security & release hardening** — `SECURITY.md` + GitHub private vulnerability reporting, a least-privilege pull-request CI gate (fmt, Rust tests, frontend tests, production build), and a checksum-verified Windows MariaDB archive (#51, #52).
- **Version bump** 0.8.3 → **0.8.4**.

## ✅ Shipped (0.8.0)

- **Schema diff / compare** — same-engine structural diff (PG↔PG, MySQL-family↔MySQL-family, SQLite↔SQLite) with per-object sync SQL; non-destructive items stage through the changes queue, destructive items are copy-only. Target = current connection; source = any saved same-family connection.
- **Query Workbench: multiple result sets** — stacked result panels per statement with DML/DDL affected-count notices and stop-at-first-error *(deferred from 0.7.0)*
- **Query Workbench: result streaming to file** — full-result CSV/JSONL/JSON export with progress + cancel, constant memory (PG cursor fetch, MySQL/SQLite native streams)
- **MariaDB support** — first-class `db_type` reusing the MySQL driver path; provider card, filter, URI schemes, backup via the already-bundled mariadb tools
- **TimescaleDB support** — runtime extension detection; hypertables in the Objects view (dimensions, compression, chunks, size), read-only
- **PlanetScale preset** — managed MySQL (Vitess) provider card + setup guide + `.psdb.cloud` host detection; persists as `db_type: mysql`
- **Version bump** 0.7.15 → **0.8.0**.

## ✅ Shipped (0.8.1)

- **Connection-string SSL mode is honored end to end** — pasting a provider URL now carries its `?sslmode=` (Neon/Supabase `require`, `verify-full`, MySQL `ssl-mode=`) into the saved connection instead of silently connecting with TLS off, and the SSH/SSL tab's mode + certificate paths are persisted on create/edit (they were previously dropped before reaching the backend). Save/Test also fall back to a URL-derived label, so a pasted URL can be saved without typing anything. Fixes managed-provider connections failing with *"connection is insecure (try using `sslmode=require`)"*.
- **Managed hosts default to TLS** — `*.neon.tech` / `*.supabase.co` / `*.psdb.cloud` resolve to `require` when a connection has no `ssl_mode`, so connections saved before the form persisted it (or imported without it) connect again without being re-saved. An explicit mode — including `disable` — always wins.
- **Managed presets preselect their TLS mode** — Supabase/NeonDB → Require, PlanetScale → Verify Full.

## 🏗️ In development

Merged into `prod`, **not yet in a release** — the next version bump makes these shipped, and no changelog entry exists for any of them until then.

- **Creating a new SQLite database goes through a File Grant** — the destination comes from the operating system's own save dialog, brokered by the backend, and the create-database command accepts only a grant identifier, so a path named by the webview cannot reach it. An unknown, expired, already-consumed or wrong-intent grant is refused and each case is distinguishable by its message, with a recovery action that picks the file again, while an existing destination and a missing parent directory are still refused before any file is touched and cancelling the dialog creates nothing and reports nothing. A created file is a real database a connection opens immediately, the form shows the created destination and continues to a connection, and the selected destination is never written to a log or diagnostic output ([#153](https://github.com/AdrianBonpin/gridline/issues/153)). Opening an *existing* SQLite file still accepts a renderer-supplied path — that is a separate decision, still open, and not covered by this change.
- **Settings are validated at the store, and an import is judged as a whole** — one declared rule per known settings key is now the single source of validity for writes, bulk imports and read-backs, replacing validation that had accumulated in three layers and drifted; an unknown key is refused rather than stored, an invalid value is refused with the key named and its valid range stated, and a value an older build could have stored reads back normalised instead of erroring. A settings import is validated entirely before any of it is applied, so a file with one bad entry leaves the current settings untouched and reports every offending key instead of importing what it recognised ([#154](https://github.com/AdrianBonpin/gridline/issues/154), [#158](https://github.com/AdrianBonpin/gridline/issues/158)). Refusing unknown keys rather than skipping them is recorded in [ADR 0003](./docs/adr/0003-strict-settings-validation.md).
- **An E2E run starts from a pristine app-data directory** — before launch the harness removes the application-data locations it owns, resolved strictly beneath the artifacts directory, and refuses to proceed when they do not resolve there; the artifacts directory itself is never removed and nothing outside it is touched. Its fixtures create their tables only when absent, so running the same flow twice into one artifacts directory — or once after a killed run — passes both times, and the documented pristine-app-data guarantee is true by construction rather than by convention ([#155](https://github.com/AdrianBonpin/gridline/issues/155)).
- **One process-liveness predicate distinguishes an exited-but-unreaped process from a running one** — a single shared test-support predicate replaces two verbatim `kill(pid, 0)` copies and defines the same behaviour on Unix and Windows, so cancellation tests that wait for a process to die no longer read an already-exited process as still alive and no longer depend on an init process to reap orphans, while a process that is alive but not exiting still reads as alive. The port-reachability helper is unchanged, and the reason the two concepts are unrelated is recorded where the predicate is defined ([#156](https://github.com/AdrianBonpin/gridline/issues/156)).

### Third-party catalog listing (pending — not a download route)

- **A community AppImage catalog entry for Gridline was re-tested clean against v0.9.2 and awaits the catalog maintainers' merge.** `AppImage/appimage.github.io#6518` carries the entry, and the catalog's own `Test` run passed and named `Gridline_0.9.2_amd64.AppImage` as the asset it tested. `https://appimage.github.io/Gridline/` still returns 404 — **re-check that URL before claiming Gridline is catalogued**; nothing in this repository can merge the entry. This is a **Catalog Listing**: third-party indexing of one verified build, generated by that project's own test, which records that the build it fetched met that catalog's format checks and promises nothing about any other distribution. It is not a download route, not evidence of per-distribution support, and not certification.
- **The original failure was v0.8.1's launcher, and the diagnosis is recorded here so it does not have to be re-derived from another project's CI log.** v0.8.1's `AppRun.wrapped` was packaged `0770 root:root` — the only file in the payload without world-execute — because Tauri 2.11.5's bundler wrote the cached launcher that way. `AppRun` is a script whose twelfth line is `exec "$this_dir"/AppRun.wrapped "$@"`, which is exactly where the catalog's log died. v0.9.2, built with Tauri 2.12.7, is `0755` throughout. The defect was in an artifact already superseded by the time it was diagnosed, so no code or packaging change was made to "fix" it, and the entry names the repository rather than a pinned asset so the catalog's test evaluates the current release.
- **That resolution was expected to complete itself, and it does not.** The retest was expected to be merged by the catalog's own automation; instead its workflow deliberately skips auto-merge for `discover/*` branches ("discovered automatically; a maintainer reviews it"), and the only automation that merges an `auto-discovered` + `screenshot-ok` pull request is hand- or nightly-dispatched. A passing `Test` is therefore the end of what this repository can do — the merge is the catalog maintainers' step, and the expectation that a green retest self-merges was wrong.
- **Issue [#62](https://github.com/AdrianBonpin/gridline/issues/62) (AppImage black window on Fedora) remains open.** No root cause has been identified and no fix has shipped; nothing in this cycle claims otherwise. It closes only on confirmation from the reporter or from an equivalent Fedora environment reproducing the same behaviour — a green build, a passing AppImage smoke run, or a workaround that happens to work is not confirmation. The reporter has received one comment naming the evidence that is still missing (exact Fedora release, session type and desktop environment, GPU and driver, terminal output of a direct run, and the result of each documented workaround) and stating that no fix has shipped.

## 📋 In the queue

### Full Redis Support

Connection + test only today — browsing stays gated behind a clean "unsupported" state. Goal: first-class Redis like the PG/SQLite/MySQL viewers.

- Key browser (pattern search, filter by type, TTL display, key count)
- Value editors per type: string, list, hash, set, zset, stream, JSON
- Inline add / edit / delete keys, TTL management, flush
- Key expiry tracking and live refresh

### Additional Database Types

MariaDB and TimescaleDB moved to [0.8.0](#-shipped-080). Remaining candidates: CockroachDB, DuckDB, SQL Server, MongoDB (drivers are heavier lifts — revisit with demand).

### Managed Database Support (beyond Supabase / Neon)

Supabase and NeonDB presets shipped in v0.7.0; PlanetScale moved to [0.8.0](#-shipped-080). Remaining:

- **Turso** (libSQL — not SQLite over the wire; needs a `libsql` driver path in the Rust backend, not just a connection preset)

### Query Workbench Upgrades

Multiple result sets and result streaming to file moved to [0.8.0](#-shipped-080). Remaining:

- **Visual query builder** — drag-and-drop tables/joins/filters that generate SQL (TablePlus has one; DB Pro plans one)

### Schema & Data Tooling

Schema diff / compare moved to [0.8.0](#-shipped-080). Remaining:

- **MySQL Objects view + schema visualizer** — functions/triggers/sequences/enums/extensions browsing and ER diagram for MySQL *(PostgreSQL-only today)*
- **More export formats** — JSONL, Parquet alongside CSV/JSON/SQL/Markdown/Excel

## 🔮 Planned

### AI Integration (BYOK)

Bring-your-own-key — no bundled model, no paywall, key stored in the OS keychain like DB passwords.

- Natural-language → SQL generation (schema-aware)
- Chat with your database (explain query results, error messages)
- Query explanations and schema summaries
- AI-generated charts from result sets
- Privacy-first: only the SQL/text you choose is sent to your provider; write-queries blocked by default, destructive actions confirmed before execution

### Website & Docs

The marketing site (`www/`, Astro) is live: landing page with a guided tour of the live demo replica, a pinned feature timeline, the FAQ, a changelog feed, and a roadmap page rendered from this file at build time (`www/src/lib/roadmap.ts` parses it; no copy of it lives in the site). Remaining:

- User documentation (connection setup, SSH/TLS, backup/sync, changes queue)

### UI/UX Improvements (rolling)

Continuous polish, tracked as issues rather than one-off milestones:

- Empty states, error surfacing, and microcopy
- Keyboard shortcut audit + more configurable actions
- Performance passes on the grid, object tree, and large schemas
- Accessibility (contrast, focus states, screen-reader labels)
- Session restore — reopen tabs and query state from the last session
- Light-theme parity pass — dark is first-class; polish the light theme to match

Still deferred from 0.7.0, slated for this bucket:

- **Onboarding tour** — first-run walkthrough built around the Gridline Demo database; contextual tooltips per screen
- **SSH key management** — read/generate key pairs and paste private keys directly in the SSH tab (today: path inputs only)
- **In-app changelog** — "What's new" panel fed from bundled release notes

---

## ✅ Shipped (0.7.10)

- **Copy connection URL** — from a connection card's ⋮ menu, copy the connection string for use in env vars / other tools: **Copy connection URL** (includes the password, fetched from the OS keychain on demand) and **Copy connection URL (no password)** (safe to share). Builds `postgresql://` / `mysql://` / `sqlite://` / `redis://` strings with percent-encoded credentials and the PG `sslmode` appended.
- **Version bump** 0.7.9 → **0.7.10**.

## ✅ Shipped (0.7.15)

- **Insert Row** — adds an editable pending row at the top of the data grid (visible accent outline); committing inserts only the filled columns so serial/identity/generated defaults apply
- **Smart cell editors** — date/time/datetime pickers, a boolean select, and number inputs for the matching column types (enums and FKs already had dropdowns), applied to both new rows and inline editing
- **Landing page support channel** — tea via Ko-fi (ko-fi.com/adrianbonpin), always optional, never gates a feature
- **Landing page copy refresh** — em dashes dropped, OSS section simplified, FAQ added for how the project is funded
- **Version bump** 0.7.14 → **0.7.15**.

## ✅ Shipped (0.7.14)

- **No more repeated macOS keychain prompts** — saved connection passwords and SSH secrets are ACL-pinned to the app's code signature when stored, so app upgrades never re-trigger the macOS keychain access dialog (users upgrading from older builds see one final prompt — choose Always Allow)
- **Install via Homebrew** — add the Homebrew tap (`brew tap AdrianBonpin/gridline https://github.com/AdrianBonpin/homebrew-gridline.git`) and run `brew install --cask gridline`
- **Version bump** 0.7.13 → **0.7.14**.

## ✅ Shipped (0.7.13)

- **Developer-ID signed + notarized macOS** — the app is properly code-signed with a Developer ID Application certificate and notarized by Apple, so macOS opens it without the Gatekeeper "Open Anyway" prompt or the `xattr` quarantine workaround
- **Version bump** 0.7.12 → **0.7.13**.

## ✅ Shipped (0.7.12) *(includes 0.7.11: release-pipeline/docs refresh)*

- **Reliable cell editing for non-text columns** — editing a PostgreSQL cell whose type isn't text (integers, booleans, UUIDs, json/jsonb, timestamps, enums, numerics) now works; edited values are sent to PostgreSQL in text wire format so the server parses them into the column's own type
- **Recent connections fix** — the Recent strip no longer renders empty on first launch when the connections list hadn't loaded yet
- **Full CI release pipeline for Windows** — the self-hosted Windows runner now builds the .exe/.msi installers (bundled pg_dump/pg_restore/psql + MariaDB clients) and uploads them to the release alongside Linux
- **Version bump** 0.7.11 → **0.7.12**.

## ✅ Shipped (0.7.9)

- **macOS Finder launch fix** — the local store opens under the OS app-data directory instead of a cwd-relative `gridline.db` (Finder/LaunchServices launches run with cwd `/`, so the old path made the app silently exit with a Rust panic before the UI started).
- **macOS ad-hoc code signing** — bundles are signed at build time (`bundle.macOS.signingIdentity "-"`, hardened runtime off), replacing the Xcode linker-only signature that macOS treated as unsigned ("damaged and can't be opened", silent Finder refusal). Users still get a one-time Gatekeeper prompt; README documents the `sudo xattr -dr com.apple.quarantine` workaround.
- **Vendored OpenSSL for `ssh2`** — the release binary no longer links an absolute Homebrew `/opt/homebrew/.../libssl.3.dylib` path (dyld aborted on machines without it).
- **Version bump** 0.7.8 → **0.7.9**.

## ✅ Shipped (0.7.8)

- **SQLite `.dump` support** — backup a SQLite database to a portable SQL dump and restore it back, matching the pg_dump UX
- **Backup / Restore / Sync for MySQL & SQLite** — the pg-only tooling extended: MySQL backup via the resolved `mariadb-dump`/`mysqldump` client (system-first, bundled fallback) with a native in-process restore, plus DB-to-DB sync beyond PostgreSQL
- **Excel (.xlsx) export** — alongside CSV/JSON/SQL/Markdown in the grid export toolbar
- **Cancel long-running queries** — per-connection cancel button (`pg_cancel_backend` and equivalents) instead of waiting or killing the app
- **Settings export / import** — share theme, accent, editor options, page sizes, and defaults across machines (JSON file)
- **Windows/Linux title bar fix** — the macOS overlay drag strip (`h-7` in `App.tsx`) is now gated to macOS; Windows/Linux use the native title bar for dragging
- **SQLite table editor (Create/Edit Table)** — the visual Create Table / Edit Table flow extended to SQLite: SQLite-aware type mapping (`INTEGER PRIMARY KEY AUTOINCREMENT` instead of `serial`, `TEXT`/`REAL`/`BLOB`) and ALTER TABLE limits respected (`ADD COLUMN` can't add PK/UNIQUE, `DROP COLUMN` needs SQLite ≥3.35)
- **Version bump** 0.7.7 → **0.7.8**.

## ✅ Shipped (0.7.7)

### Admin follow-up

- **PostgreSQL users/roles + grants management** — create/edit/drop roles with attributes; a per-role **privilege explorer** grouped by object class (tables, sequences, routines, schemas, databases) with collapsible sections (5-entry preview + fade, expand to show all) and GRANT/REVOKE staging through the changes queue (DB Pro has this at 0% on their roadmap — a differentiator to hold)
- **Maintenance actions** — right-click table → VACUUM / ANALYZE / REINDEX

### Table & relationship management

- **Create table** — a "Create Table…" tab in the workspace using the same Visual ⇄ SQL flow as object create/edit: a columns grid (name / type / nullable / default / PK per row, type dropdowns with shorthand PG types, drag-to-reorder, add/remove rows) with a live Monaco SQL preview; multi-column PRIMARY KEY on create
- **Edit table (robust column diff)** — open an existing table's columns in the same grid; on Stage, diff old vs new columns and emit the right statements, one per queue item: `ADD COLUMN`, `DROP COLUMN`, `RENAME COLUMN`, `ALTER COLUMN … TYPE`, `ALTER COLUMN … SET|DROP DEFAULT`, `SET|DROP NOT NULL`
- **FK management** — multi-column FK composer (local column → referenced column pairs, referenced PKs first, type-match preview) with cross-schema references and ON DELETE / ON UPDATE actions; inlined into CREATE TABLE in create mode, separate ALTER staging in edit mode; FK rows in the form with Edit/Remove
- **Related niceties** — column reordering via atomic table rebuild (single transaction, preserves constraints/indexes/FKs/grants/sequences, fail-closed for triggers/RLS/inheritance/partitioning), table options (tablespace, row-level security), changes queue auto-refreshes the object tree after schema-modifying commits
- **Version bump** 0.7.6 → **0.7.7**.

## ✅ Shipped (0.7.6)

- **Full Object Management (PostgreSQL)** — create/edit/drop for every PostgreSQL object type (enums, functions, procedures, triggers, sequences, extensions, views, materialized views, indexes, constraints), staged through the changes queue with generated-SQL previews.
- **Enable Keychain toggle** — wired end-to-end (default ON, opt-out): OFF = don't persist the DB password (session-only, re-prompt on connect) + purge the existing keychain entry; SSH secrets stay keychain-only.
- **Objects view tabbed workspace** — object details open as tabs in the shared tabbed workspace (per-type icons), with an inline manual query tab and the changes queue reachable from the tab bar.
- **⌘K object-search fixes** — clicking a result now switches to the Objects view / opens the table tab; arrow-key navigation + Enter to pick.
- **Version bump** 0.7.5 → **0.7.6**.

## ✅ Shipped (0.7.5)

- **Bundled PG client tools** — static `pg_dump`/`pg_restore`/`psql` ship with the app (system-first, bundled fallback) so backup/restore/sync work with no separate install.
- **Schema CRUD** — create/rename/drop schemas from the object tree; CASCADE drop with typed-name confirm + dependency warning.
- **Global object search** — Cmd+K palette in the DB viewer, current-schema scope, all object types; results open a table tab or jump to the Objects view.
- **Copy as DDL for any object** — `CREATE` DDL for every browsable type (tables via pg_dump; pg_get_*def passthrough; sequences/enums/extensions/views synthesized).
- **Object dependencies** — `pg_depend` "what depends on this?" view, shown before destructive drops (table drop, schema drop).
- **Version bump** 0.7.0 → **0.7.5**.

## ✅ Shipped (0.7.0)

- **New Connection screen revamp** — a single progressive flow: connection-string input + 2-column provider tab grid → expands into the full configuration form (label, tags/env/folder, General + SSH·SSL tabs). Removes the simple/detailed toggle.
- **Full MySQL DB viewer support** — connect (incl. SSL + SSH), browse databases/tables/columns/FKs, run queries, paginate, inline cell editing + changes queue (insert/update/delete/bulk/empty/drop), DDL copy (`SHOW CREATE TABLE`), CSV/JSON import.
- **DB viewer capability gating** — pure `dbCapabilities.ts` matrix per DB type; unsupported views show a clean "not supported" state instead of broken UI. Redis browsing explicitly gated off.
- **Supabase & NeonDB managed-PG presets** — provider cards with in-app setup instructions; persist as `postgresql` with an SSL hint.
- **SQLite file-path mode** — URI field becomes a file-path input with `Browse…`.
- **Tag overflow scroll** — connection cards show ≤3 tags, then scroll horizontally.
- **Input styling sweep** — `rounded-full` → `rounded-lg` on all form controls.
- **Version bump** 0.6.0 → **0.7.0**.

**Deferred from 0.7.0**: Redis key browsing and MySQL Objects/ERD views (still in the queue); SSH key management and onboarding tour (planned). Since shipped elsewhere: backup/restore/sync for MySQL & SQLite and settings import/export (0.7.8); multiple result sets (slated for 0.8.0).

## ✅ Shipped — earlier releases (pre-0.7.0)

- Tauri 2.0 + React 19 + TypeScript 5.8 project shell
- Connection management with URI parser, SSH tunnels, TLS, OS keychain
- PostgreSQL and SQLite browse/query support
- Workspace tree, folders, tags, favorites, recents
- Multi-tab DB viewer with virtualized grid, server-side filtering/sorting
- FK preview, JSON popover, inline cell editing, changes queue
- Query editor with Monaco, autocomplete, destructive-query guard
- Query history, saved queries, and Queries view
- Full PostgreSQL object explorer + schema visualizer
- Backup, restore, and DB-to-DB sync tools
- Settings redesign with theme, accent color, editor options
- Built-in **Gridline Demo (SQLite)** database
