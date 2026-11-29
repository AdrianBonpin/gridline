# AGENTS.md

Guidance for AI coding agents working on **Gridline**.

---

## Project Identity

Gridline is an **open-source, cross-platform database GUI client** for PostgreSQL (with MySQL, SQLite, and Redis to follow). It is built as a **Tauri 2.0 desktop app** — a lightweight native shell (~40MB baseline) around a React web frontend, with a Rust backend handling all database operations, CLI tool orchestration, and local persistence.

**Core differentiators from commercial alternatives (DB Pro, TablePlus, Beekeeper Studio):**
- **Everything free, nothing paywalled** — where DB Pro caps free users at 2 connections / 3 tabs / 5 saved queries, TablePlus caps at 2 open tabs + 2 windows, and Beekeeper reserves backup/restore, file import, multi-table export, ERD, and several DB connectors (Oracle, MongoDB, ClickHouse…) for paid tiers, Gridline ships the full feature set with no limits on tabs, connections, or saved queries
- **DB-to-DB sync** — pipe-based `pg_dump` → `pg_restore` between two live connections; none of the alternatives (DB Pro, TablePlus, Beekeeper) offer direct DB-to-DB sync — they only back up to / restore from files
- **Deeper PostgreSQL object explorer** — full detail views for Functions, Triggers, Sequences, Enums, and Extensions; Beekeeper and TablePlus show tables/views/routines/triggers but no sequences, enums, or extensions (Beekeeper can't even display routine definitions — issue #329 open since 2020), while DB Pro's tree stops at tables, views, indexes, and enums

**Competitor reality check (verified 2026-05, from vendor docs/pricing/repos — keep this accurate):**
- **DB Pro** (dbpro.app): **Electron app** (founder-confirmed on HN; launched Nov 2025) — not native despite "native macOS, Windows, Linux apps" marketing copy. Free plan = 2 connections / 5 saved queries / 3 open tabs / 2 dashboards / 2 table tags; data imports + SSH tunneling are paid-only per the pricing table/FAQ, while CSV/JSON export **does work on the free tier** (paid plans advertise "unlimited exports"; FAQ inconsistently claims "unlimited local connections"). Has query folders, dashboard folders, and table tags (roadmap 100%). No backup/restore (no pg_dump/pg_restore anywhere) and no DB-to-DB sync — the "Deeper Database Management" roadmap (indexes, users, constraints, VACUUM/ANALYZE) is still 0%. Schema tree: tables, views, indexes, relationships, and enums (since v1.6.0); MSSQL also lists stored procedures — no functions, triggers, sequences, or extensions on PG. Timeline: v1.0 Nov 2025 → v1.4 MSSQL/SSH/Keychain/Neon (Jan 2026) → v1.6 Redis/enums (Feb 2026) → self-hosted Studio (Mar 2026). Marketing overclaims ("native", Neon listed before it shipped) and known bugs (strict TLS verification blocks some Supabase pooler connections).
- **Beekeeper Studio**: free Community edition = unlimited connections, no tab limits, saved queries, local folders (5.7+), staged Apply/Discard edits, basic query-result export. Paid-only: pg_dump/pg_restore backup/restore, file import, multi-table export, ERD, AI shell, JSON sidebar, cloud workspaces, and premium DB connectors (Oracle, MongoDB, ClickHouse, DuckDB…). Sidebar shows tables/views/matviews/routines/triggers — no sequences, enums, or extensions.
- **TablePlus**: free = 2 open tabs / 2 windows / 2 advanced filters, but every other feature is included (incl. pg_dump/mysqldump backup GUI). No DB-to-DB sync, no ERD, no folder hierarchy. Sidebar: tables, views, functions, procedures.

**Target audience:** Developers managing multiple database environments across projects (Personal, Work, Client). The workspace/folder hierarchy is a first-class concept.

---

## Tech Stack

| Layer | Technology | Notes |
| :--- | :--- | :--- |
| Desktop shell | Tauri 2.0 | Native webview wrapper, Rust backend |
| Frontend | React 19 + TypeScript 5.8 | Vite 7 for bundling/HMR |
| Styling | Tailwind CSS | Dark-first, glassmorphic aesthetic |
| State | Zustand or Jotai | Pick one and stay consistent per feature |
| Editor | Monaco Editor | SQL mode with custom autocomplete providers |
| Data grid | Glide Data Grid or TanStack Virtual | Virtualized, canvas-rendered |
| Backend | Rust (tokio async runtime) | Connection pools, IPC commands, shell execution |
| DB drivers | sqlx + tokio-postgres | Async, pure-Rust PostgreSQL driver |
| Local storage | SQLite via rusqlite | User settings, workspace state, query history |
| Credentials | OS keychain | macOS Keychain, Linux Secret Service, Windows Credential Manager |

---

## Project Structure

```
gridline/
├── package.json                  # Workspace root: bun workspaces ["desktop", "www"], orchestration scripts
├── desktop/                      # Tauri desktop app (React frontend + Rust backend)
│   ├── package.json              # Frontend deps + scripts (name: gridline-desktop)
│   ├── index.html
│   ├── vite.config.ts            # Vite + Tailwind v4 + Tauri dev server (port 1420)
│   ├── vitest.config.ts
│   ├── tsconfig.json
│   ├── tsconfig.node.json
│   ├── bunfig.toml               # bun test preload
│   ├── src/                      # React frontend (TypeScript)
│   │   ├── components/           # Reusable UI components
│   │   │   ├── layout/           # App shell, sidebar, tabs
│   │   │   ├── editor/           # Monaco wrapper, autocomplete
│   │   │   ├── grid/             # Data grid, filters, export
│   │   │   ├── tree/             # Workspace/object explorer tree
│   │   │   └── ui/               # Primitives (buttons, modals, inputs)
│   │   ├── stores/               # Zustand/Jotai stores
│   │   ├── hooks/                # Custom hooks (useConnection, useQuery, etc.)
│   │   ├── lib/                  # Utilities, types, Tauri bindings
│   │   │   ├── commands.ts       # Typed wrappers around Tauri invoke()
│   │   │   ├── types.ts          # Shared TypeScript interfaces
│   │   │   └── utils.ts          # Formatting, validation helpers
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css             # Tailwind directives + custom theme tokens
│   └── src-tauri/                # Rust backend
│       ├── src/
│       │   ├── main.rs           # Binary entry point
│       │   ├── lib.rs            # Tauri builder, command registration
│       │   ├── db/               # Connection pooling, query execution
│       │   │   ├── mod.rs
│       │   │   ├── pool.rs       # Connection pool manager
│       │   │   └── introspection.rs  # Schema/system catalog queries
│       │   ├── commands/         # Tauri #[tauri::command] handlers
│       │   │   ├── mod.rs
│       │   │   ├── connections.rs    # CRUD for saved connections
│       │   │   ├── query.rs      # SQL execution
│       │   │   ├── schema.rs     # Object tree introspection
│       │   │   ├── schema_graph.rs   # ER diagram / relationship graph
│       │   │   ├── backup.rs     # pg_dump / pg_restore wrappers
│       │   │   └── workspace.rs  # Workspace/folder persistence
│       │   ├── models/           # Serde structs shared across commands
│       │   │   ├── mod.rs
│       │   │   ├── connection.rs
│       │   │   ├── query.rs
│       │   │   ├── db_viewer.rs  # DB viewer types (SchemaGraph, TableNode, etc.)
│       │   │   └── workspace.rs
│       │   └── store/            # SQLite local persistence layer
│       │       ├── mod.rs
│       │       └── migrations.rs
│       ├── Cargo.toml
│       ├── tauri.conf.json
│       └── capabilities/         # Tauri capability permissions
├── www/                          # Website: marketing site + docs (Astro + Tailwind)
│   ├── package.json              # name: gridline-www
│   ├── astro.config.mjs
│   ├── tsconfig.json
│   └── src/                      # Astro pages/components/styles
├── railpack.json                 # Website deploy plan: Railpack builds the site from this root
├── Staticfile                    # Static root (`www/dist`) served by the deploy's Caddy
├── .github/workflows/            # release.yml (GitHub-only release pipeline) + ci.yml + auto-assign.yml
├── docs/                         # Project docs
├── screenshots/                  # README marketing images
├── scripts/                      # Release tooling (tool-inputs.env pins, verified-fetch.sh, verify-bundled-tools.sh, require-macos-signing-credentials.sh, verify-macos-artifacts.sh, render-cask.sh, release-mac.sh, check-workflows.sh) + Gitea mirror (mirror-gitea.sh, hooks/, install-git-hooks.sh)
├── SECURITY.md                   # Vulnerability disclosure policy (private reports only)
└── AGENTS.md                     # This file
```

---

## Conventions

### TypeScript / React
- **Components:** PascalCase files, default exports for page-level, named exports for reusable primitives
- **Hooks:** `use` prefix, one hook per file unless tightly coupled
- **Stores:** One Zustand store per domain (`connectionStore`, `queryStore`, `workspaceStore`)
- **Types:** Define interfaces in `src/lib/types.ts`; use `type` for unions/aliases
- **No `any`:** Always type Tauri `invoke()` calls with explicit generics
- **CSS:** Tailwind utility classes only; no CSS modules unless unavoidable (Monaco configuration is the exception)

### Rust
- **Modules:** One module file per concern; re-export through `mod.rs`
- **Errors:** Use `anyhow` for application errors, `thiserror` for library-style enums
- **Commands:** Keep `#[tauri::command]` functions thin — delegate to `db/` or `store/` modules
- **State:** Use Tauri managed state (`app.manage()`) for connection pool handles
- **Naming:** `snake_case` for functions/modules, `CamelCase` for types/structs

### General
- **IPC flow:** Frontend calls typed wrapper → wrapper calls `invoke()` → Rust command → Rust logic → returns `Result<T, String>`
- **Error handling:** Rust commands return `Result<T, String>` (map errors to user-readable strings before crossing IPC boundary)
- **No secrets in logs:** Never log connection strings, passwords, or query parameters
- **Dark mode first:** All UI components must look correct in dark theme; light theme is secondary

---

## Key Design Decisions

1. **Tauri over Electron** — ~40MB RAM vs 250MB+. Native file dialogs, OS keychain access, and `std::process::Command` for `pg_dump`/`pg_restore` without Node.js overhead.

2. **Rust-native DB drivers** — `sqlx`/`tokio-postgres` connect directly to PostgreSQL from the Rust backend. No Node.js `pg` library, no sidecar Node process. The frontend never touches database connections directly.

3. **System CLI tools for backup/restore** — Rather than implementing `pg_dump` format parsers in Rust (enormous scope), we shell out to the user's installed `pg_dump`/`pg_restore` binaries. The app will detect missing tools and guide installation.

4. **SQLite for local state** — Workspace tree, saved queries, connection metadata (NOT passwords), and query history go into a local SQLite database in the Tauri app data directory. This enables fast full-text search and relational queries without loading everything into memory.

5. **Virtualized grid from day one** — Query results can be 100k+ rows. We must render with canvas/DOM virtualization (Glide Data Grid or TanStack Virtual), never with naive DOM row rendering.

---

## Development Workflow

### Commands

```bash
bun install                                        # Install all workspace deps (repo root)
bun run dev:desktop                                # Vite dev server only (no Tauri)
bun run tauri:dev                                  # Full Tauri app with hot-reload
bun run --filter gridline-desktop build            # Desktop production build
bun run dev:www                                    # Website dev server (Astro)
bun run build:www                                  # Website static build (www/dist/)
bun run test                                       # Desktop frontend tests (vitest)
bun run test:www                                   # Website tests: data invariants, site content, React island component tests
bun run e2e:desktop:build                          # Build the real desktop binary the E2E harness launches
bun run e2e:desktop                                # Built-product E2E smoke (Linux/Windows only — see desktop/e2e/README.md)
cargo build                                        # Rust backend only (from desktop/src-tauri/)
cargo test                                         # Rust tests (from desktop/src-tauri/)
```

### Branch & PR workflow

**GitHub is the only remote that matters.** The canonical repo is `github` → [AdrianBonpin/gridline](https://github.com/AdrianBonpin/gridline) (default branch `prod`, issues, PRs, Actions, releases). The `origin` remote (`git.ranio.xyz/adrianbonpin/gridline`) is a **just-in-case mirror** — do not push branches, open PRs, or publish releases/tags there. If you must mirror something manually, push to `github` first.

**Never commit or push directly to `prod`** — `prod` is protected (branch rules require a pull request). Always:

1. Branch out first — `git checkout -b feat/<short-name>` (or `fix/…`, `docs/…`) from `prod`
2. Commit and push the feature branch to `github` (`git push -u github <branch>`)
3. Open a PR into `prod` on GitHub (`gh pr create --repo AdrianBonpin/gridline --base prod`) and merge it there

Direct pushes to `prod` will be bypassed only in emergencies; prefer the PR path so changes land through the PR gate.

**The Gitea fallback keeps itself current — run `scripts/install-git-hooks.sh` once per clone.** It sets `core.hooksPath=scripts/hooks`, so:

- `pre-push` mirrors `prod` + all tags to `origin` (Gitea) whenever you push to the `github` remote,
- `post-merge` mirrors again after a `git pull`/merge while on `prod` (a PR squash-merged on GitHub only reaches the mirror when the local `prod` pulls it).

`scripts/mirror-gitea.sh` does the same by hand (`--branches` also pushes feature branches); it refuses to push to a GitHub remote and exits non-zero if the mirror could not be updated. The hooks downgrade that to a warning — **a Gitea outage never blocks a push to GitHub**.

**The mirror is code-only.** `.gitea/workflows/` is intentionally empty: Gitea receives `prod` and the release tags but runs **no** release build, so there is exactly one release pipeline (GitHub Actions) and one set of release controls to maintain. Do not add a Gitea workflow that builds, signs, or publishes anything.

### Releases

**Releases are GitHub-only.** Tag `prod` and push the tag to the `github` remote — `git tag vN.M.N && git push github vN.M.N`. GitHub Actions (`release.yml`) builds installers for macOS (Apple Silicon + Intel), Windows, and Linux and opens a **draft** release (review + publish on GitHub). The Gitea tag arrives automatically via the `pre-push` hook (or `scripts/mirror-gitea.sh`) but triggers no build — never `git push origin vN.M.N` expecting one, and never publish a release on Gitea.

**A tag is gated before it is built.** `release.yml` has a `gate` job (read-only, ubuntu) that runs on the tagged commit *before* anything is compiled: release-pipeline hygiene, the version-consistency tests (`version`/`bundle-config`/`docs-coverage`), `cargo fmt`/`cargo test`, the frontend build and the full frontend suite. The `publish` matrix `needs: gate`, so a version mismatch or a failing test fails the run instead of producing a draft release (v0.8.4 surfaced such a mismatch only in `bump-cask`, i.e. after publication). `scripts/check-workflows.sh` asserts the gate exists, runs those checks and is what `publish` waits for.

**Release workflow trust rules** (asserted by `scripts/check-workflows.sh`, which `ci.yml` runs on every pull request):

- Every third-party action is pinned to a full 40-character commit SHA with the human-readable version in a trailing comment. Bump the SHA and the comment together.
- `permissions: {}` at workflow level; each job grants only the scope it uses (`publish` → `contents: write`; `bump-cask` → `contents: read`; CI → `contents: read`; auto-assign → `issues: write`). A new job gets no token until it declares one.
- Ref/tag metadata and secrets reach shell steps through `env:`, never through `${{ }}` inside a `run:` body. Tag values are compared as data (shell/`awk`), never spliced into a `jq` program or a rendered template body.
- `pull_request_target` is not used anywhere.

### Linux support claims and issue #62

**Support copy describes verified reality, not aspirations.** Linux releases are one build from Ubuntu 22.04 (glibc 2.35, x86_64) repackaged as `.deb` / `.rpm` / `.AppImage`; there is no per-distribution certification and no ARM/32-bit build. Do not reintroduce "works on every distro"-style claims in the README, the landing page, or release notes. The user-facing statement of what is verified lives in the README's **Linux support and troubleshooting** section; the landing page lists macOS architectures and Linux packages explicitly (`www/src/pages/index.astro`) instead of guessing from the user agent — `www/public/landing.js` only links Windows directly, and routes macOS/Linux visitors to the `#download` list.

**Issue #62 (AppImage black window on Fedora) is open and unconfirmed.** The reporter has not supplied an exact Fedora release, session type, GPU/driver, or terminal output, no root cause is known, and Gridline ships **no** unconditional WebKit/graphics workaround (the `WEBKIT_DISABLE_DMABUF_RENDERER=1` default in `desktop/e2e/preflight.mjs` is harness-only). The README's diagnostic checklist is what closes that gap for the reporter. #62 is closed only after the reporter, or an equivalent Fedora environment reproducing the same behaviour, confirms the result — a green build, an AppImage that starts in CI, or a workaround that happens to work does **not** close it, and no release notes claim it fixed.

### Release ref protection (owner-applied repository settings)

These are **repository settings, not files** — they cannot be committed, so the repo cannot prove them and `scripts/check-workflows.sh` cannot assert them. An owner with admin rights must apply and periodically re-verify them:

1. **Ruleset on `prod`** (Settings → Rules → Rulesets → new branch ruleset, target `prod`): require a pull request before merging (no bypass except an explicit admin emergency), require the `checks` status check from `ci.yml` (`fmt + tests + build`), block force pushes, block deletions. This is what makes a release tag reachable from reviewed default-branch history.
2. **Tag ruleset for `v*`** (Settings → Rules → Rulesets → new tag ruleset, target tag pattern `v*`): restrict creations/updates/deletions to the maintainer role only, block force pushes and deletions. A release tag must therefore be cut from reviewed `prod`, never moved afterwards.
3. **Immutable releases** (Settings → General → Releases → *Enable release immutability*): once a release is published its tag and assets are locked; an artifact cannot be swapped under a version users already downloaded.
4. **Actions token policy** (Settings → Actions → General → Workflow permissions): default `GITHUB_TOKEN` permissions = **read-only** (the workflows grant write scopes explicitly), and *Allow GitHub Actions to create and approve pull requests* = off.
5. **Tag creation is not delegated to workflows**: no workflow may create or move a `v*` tag. Releases are built from an existing tag only.

If a new release ref is ever needed, repeat steps 1–3 for it — an unprotected `v*` tag that can be moved is enough to publish a signed artifact over reviewed history.

**Before tagging**, keep everything in sync. `desktop/package.json` is the canonical version, and `desktop/src/lib/version.test.ts` reads every statement below (through the extractors in `desktop/src/lib/versionStatements.ts`) and **fails on any disagreement** — including a statement that disappears, so a moved file cannot silently drop out of the check:
- Version number across the root `package.json` (the workspace manifest participates too), `desktop/package.json`, `desktop/src-tauri/Cargo.toml` (+ the `gridline` entry in `desktop/src-tauri/Cargo.lock` — run any `cargo metadata`/`cargo build` to sync it; do NOT blanket-replace `0.8.x` in the lock, the sqlx family shares that version), `desktop/src-tauri/tauri.conf.json`
- Landing page version strings: `www/src/pages/index.astro` and `www/public/landing.js` (both carry a `const version`), plus the new entry at the top of `www/src/data/changelog.ts` and the `## ✅ Shipped (X.Y.Z)` heading at the top of `ROADMAP.md`
- `www/package.json` is deliberately **not** part of the check: it is the private site package, never published, and its `0.0.1` has never tracked a release.
- **README download links are static (versioned)** — both download tables (top **Download** section + **Which file should I download?**) link directly to the release-tag assets (`releases/download/v<version>/<file>`). tauri-action uses default versioned asset names (`Gridline_<ver>_aarch64.dmg`, `Gridline-<ver>-1.x86_64.rpm`, etc.) — update BOTH tables, the two "current release (**vX.Y.Z**)" banners, and the MAINTENANCE comment on every release. `version.test.ts` also asserts every `releases/download/v…` URL, every `Gridline_<ver>_`/`Gridline-<ver>-` asset name, both banners, the MAINTENANCE note and the `git tag` / `gh release edit` commands in this README, so a half-updated table fails the suite instead of shipping.
- **The draft release opens with an EMPTY description.** Paste that version's entry from `www/src/data/changelog.ts` into it (`gh release edit vX.Y.Z --notes-file notes.md`) before publishing — the body is what the Releases page, the update notice and anyone landing from the README sees. (v0.8.3 was published blank; fill it in retroactively if you touch it.)
- **Bundled pg/mariadb tools:** `tauri.conf.json` `bundle.resources` lists `resources/pg_tools/*` and `resources/mysql_tools/*`. Every input is pinned (version + URL + SHA-256, or an exact git commit) in `scripts/tool-inputs.env` — that file is the only place an upstream host or a digest may appear. `release.yml` retrieves inputs solely through `scripts/verified-fetch.sh`, which re-hashes cached archives too and fails the job on any mismatch (never warn-and-continue), and its last step before `tauri-action` runs `scripts/verify-bundled-tools.sh`, which checks each packaged `checksums.txt` against the files on disk, the exact file set, and each tool's reported `--version`. `scripts/check-workflows.sh` asserts all of it (including behavioural tests of both scripts) on every pull request.
- **macOS signing/notarization FAILS CLOSED.** A macOS release requires all seven secrets (`APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `KEYCHAIN_PASSWORD`, `APPLE_API_KEY`, `APPLE_API_ISSUER`, `APPLE_API_KEY_CONTENT`). The first macOS step runs `scripts/require-macos-signing-credentials.sh`, which fails the job when any is missing — there is no fallback of any kind, and none may be reintroduced: a build without a Developer ID identity + notarization is not a releasable artifact (README and SECURITY.md promise a notarized one). The macOS bundle is then built **without uploading** (a tauri-action invocation with no `tagName`), and `scripts/verify-macos-artifacts.sh` must pass before any macOS asset is uploaded: `codesign --verify --deep --strict`, hardened runtime + secure timestamp, `xcrun stapler validate` and `spctl --assess --type execute` on the `.app`, then `notarytool submit` + `stapler staple` + `stapler validate` + `spctl --assess --type open` on the DMG. The upload step uses only the paths that verifier printed, so a verification failure means nothing macOS is published.
- **Why the verifier checks the identity, not just `codesign --verify`:** `tauri.conf.json` keeps `signingIdentity "-"` as the local-development default, so a build signed with that placeholder still passes signature validation. The verifier therefore requires an `Authority=Developer ID Application` line, the hardened-runtime flag and a `Timestamp=`, and rejects a `Signature=adhoc` line outright.
- **Cross-platform coverage is green.** `ci.yml`'s `platform` job compiles the backend and runs the Rust + frontend suites on all four targets `release.yml` ships (macOS arm64 + x64, Windows x64, Linux x86_64). It is deliberately not on every pull request, so the pre-release path is explicit: dispatch CI on `prod` (`gh workflow run ci.yml --ref prod`) and confirm the four `platform compile + tests (…)` jobs are green before tagging — the same matrix also runs nightly, so a red nightly on `prod` blocks a tag. `scripts/check-workflows.sh` fails if the matrix stops covering a platform `release.yml` builds.
- **Both release paths share those checks.** `scripts/check-workflows.sh` asserts the gating, the build → verify → upload step order, the absence of a combined build+upload step on macOS runners, and the verifier's behaviour (an honest bundle passes; a broken signature, wrong identity, missing runtime/timestamp, unstapled app, rejected Gatekeeper assessment, failed notarization, missing artifact and missing credentials all fail) on every pull request. `scripts/release-mac.sh` is the **local fallback** with the same rule: it validates the login-keychain Developer ID identity and `~/.config/gridline/notarize.env` **before** building, runs the same verifier for both architectures, and uploads only the verified assets (`gh release upload --clobber`); it has no skip-notarization switch.
- **After publishing the draft**, the `release: published` event runs the cask bump (`HOMEBREW_TAP_DEPLOY_KEY` pushes `Casks/gridline.rb` to `AdrianBonpin/homebrew-gridline`). Verify the cask `version` + `sha256` match the published DMGs. The bump passes `--tag "$RELEASE_TAG"` and the two DMGs it just downloaded to `scripts/render-cask.sh`, which validates the version (plain `N.N.N`, optional `-suffix`) and both checksums (64 lowercase hex), refuses a version that disagrees with the tag or a checksum that is not the digest of the published file, and only prints a cask whose structure is byte-identical to `packaging/homebrew/gridline.rb.template` apart from those three values — so hostile or stale metadata fails the release instead of being pushed to the tap. `scripts/render-cask.test.sh` (run by `scripts/check-workflows.sh` in CI) proves the hostile-input cases.

### Adding a Tauri Command

1. Define the command function in the appropriate `desktop/src-tauri/src/commands/` module
2. Register it in `desktop/src-tauri/src/lib.rs` via `.invoke_handler(tauri::generate_handler![...])`
3. Create a typed wrapper function in `desktop/src/lib/commands.ts`
4. Call the wrapper from your React component/store

### Adding a New Dependency

- **Frontend:** `bun add <package>` (runtime) or `bun add -d <package>` (dev)
- **Rust:** Add to `desktop/src-tauri/Cargo.toml` under `[dependencies]`

**The website deploy builds from the repository root.** Dokploy builds the site with [Railpack](https://railpack.com) whose build context is the **repository root**, so the deploy configuration is the root [`railpack.json`](./railpack.json) (provider `staticfile`) plus the root [`Staticfile`](./Staticfile). There is no `www/railpack.json`: a build with `www/` as its context is no longer the deploy, and the root config is the only one. The one part of this that is **not** in the repository is the platform's build path, which must be the repository root (`/`) — that setting is what makes Railpack read the root config, and rolling the deploy back means restoring the previous path (`/www`) in the same place.

- **Install and build.** The `build` step installs Bun at the version in **`.bun-version`** (`mise install-into bun@$(cat .bun-version)`), installs Node 22 (the major of the site's `engines.node` floor, `>=22.12.0` — the site's `prebuild` OG-image script runs under `node`), then runs **`bun install --frozen-lockfile`** and **`bun run build:www`** at the root. Those two commands are the whole build, and they are the same two a local verification runs; the deploy therefore installs the **workspace `bun.lock`** — the graph a pull request validates. Every input to the plan is declared in `railpack.json` (no platform build path, publish directory or build command is left to the platform's inference).
- **Serving.** Railpack's static provider installs Caddy and starts it; `Staticfile` sets `root: www/dist` and `index_fallback: false`, so the generated Caddyfile serves `www/dist` with `try_files {path} {path}.html {path}/index.html` and `handle_errors` rewriting the path to `/{err.status_code}.html`. An unmatched path is therefore a real **404** that renders the site's own `404.html`; `www/public/_redirects` is a static asset Caddy does not read, so the Caddyfile — not that file — defines this routing.
- **`deploy.inputs` is deliberately not declared.** The staticfile provider generates the deploy inputs from the steps it created, and naming one in `railpack.json` ties the config to Railpack's **internal step names**. A `{"step": "packages:caddy"}` entry did exactly that and broke production: the platform's older Railpack built caddy inside `packages:mise` and emitted no `packages:caddy` step, so the kept entry pointed at a directory that was never produced and the image build died with `lstat /railpack/caddy: no such file or directory`. Leave `deploy` to `variables` (`TZ`) and let the provider derive the inputs.
- **The deploy needs Railpack 0.39.0 or newer — do not let the platform regress it.** The build log's first line prints the version (`│ Railpack x.y.z │`), so that is how to tell what the host actually ran. An older Railpack breaks this deploy two ways, and only the first one is fixed by declaring no `deploy.inputs`: (1) it installs caddy inside `packages:mise` and emits no `packages:caddy` step, so an explicit `deploy.inputs` entry naming that step fails the image build with `lstat /railpack/caddy: no such file or directory` (this is what took production down); (2) it ignores `Staticfile`'s `index_fallback: false` and always appends an `/index.html` fallback to `try_files`, so an unmatched path answers **200 with the home page** (a soft 404) instead of the site's `404.html`. Verified 2026-11: on 0.39.0 a `railpack build` + `docker run` serves `/` 200, `/changelog` 200, an unmatched path the site's 404 page, `/_astro/*` assets 200, all from `www/dist`; on 0.15.4 the same config builds but that unmatched path is the soft 404.
- **What CI cannot see.** CI never builds through Railpack, so a change here is proven by the deploy log (a `staticfile` plan, those `install …` / `build the website` commands, `www/dist` in the image) and by the deployed origin — not by the `checks` job.

**What must trigger a deploy.** The platform's watch-path list decides when a build runs; with a root build context, `www/**` alone is no longer the whole input. The complete set, and why each one is in it:

| Path | Why it must be watched |
| :--- | :--- |
| `www/**` | the site's source |
| `package.json`, `bun.lock` | the build runs `bun install --frozen-lockfile` at the **repository root**, so a dependency change alters the built site |
| `.bun-version` | the exact Bun the build installs (`mise install-into bun@$(cat .bun-version)`), which decides the lockfile format it can read |
| `railpack.json`, `Staticfile` | the deploy plan and its static root — an edit to either changes the build or the served tree |
| `ROADMAP.md` | **not a deploy input today**: the site's footer links to the file on GitHub and nothing in `www/` reads it. The landing-page overhaul adds a `/roadmap` page rendered from this file **at build time, from the repository root**, and from that point a roadmap edit must redeploy — watching it now is harmless and the dependency arrives with that page |

**What must not be watched.** `desktop/**` is not an input to this deploy, so watching it would redeploy the website on every application commit for no reason; and a path outside the list above must stay unwatched, because the build reads none of it — a path earns a place in the list only by changing what the build produces. `www/bun.lock` stays off it too: the deploy installs the **root** `bun.lock`, not that file.

**Why this is written down.** With a `www/**`-only watch path, #179 — which changed only the root deploy plan (`railpack.json` and this file) — produced **no deployment at all**, so a deploy fix looks like it had no effect until someone redeploys by hand. The watch path is the one part of this deploy that lives **outside the repository**, which is why the required set is stated here: no test in CI can assert it.

**Website (`www/`) deps — keep the standalone lockfile in sync:** `www/` is a bun workspace member, so `bun add` updates the **root** `bun.lock`, which is what the deploy installs. The **standalone `www/bun.lock`** is no longer a deploy input: it exists so `www/` can still be installed and built **on its own** (an isolated `bun install` inside `www/`), and it is the graph Dependabot's `/www` entry updates. After adding/removing a dep in `www/`, regenerate `www/bun.lock` so an isolated build stays reproducible and that Dependabot entry keeps describing a real graph:

```bash
TMP=$(mktemp -d) && cp www/package.json "$TMP/package.json" && cd "$TMP" && bun install --lockfile-only && cp bun.lock "$OLDPWD/www/bun.lock" && cd - && rm -rf "$TMP"
```

Run it with the Bun pinned in **`.bun-version`** (`bunx bun@$(cat .bun-version) install --lockfile-only`, or with that version installed) — not with whatever `bun` happens to be on `PATH`, and `www/package.json`'s `packageManager` must name that same version, because an isolated install in `www/` honours `packageManager` while the deploy installs `.bun-version`. Bun's text lockfile gained `lockfileVersion: 2` in 1.4 and a 1.3 binary rejects it outright, so a lockfile written by a newer Bun than the one that reads it fails the build with `Unknown lockfile version` while CI stays green. That exact drift shipped in `d9cc842` and took the site's deploy down.

Commit both `bun.lock` and `www/bun.lock` together.

**Dependency updates are automated, and both lockfiles are checked.** `.github/dependabot.yml` has one entry per resolved graph — `bun` at `/` (the workspace `bun.lock`, which the website deploy installs), `bun` at `/www` (the standalone lockfile an isolated `www` build uses) and `cargo` at `/desktop/src-tauri` — so a bump arrives as a weekly PR into `prod` and is reviewed like any other change (minor/patch grouped into one PR per graph, majors grouped into one PR per graph — each `update-types` bucket is its own Dependabot group, and `open-pull-requests-limit: 3` leaves room for the grouped PRs plus a security update). Two consequences: a website dependency bump needs **both** lockfiles in the same change (the root lockfile must still satisfy `www/package.json`), and Dependabot cannot update `overrides` (the root `dompurify`/`fflate` security floors) — those stay manual. `scripts/check-lockfiles.sh`, run by the required `checks` job, proves both lockfiles are text `bun.lock` files (the only format Dependabot can update), that each one still describes its manifest(s), and that the three Buns involved agree — `.bun-version` (what every workflow **and the deploy's build step** install), `www/package.json` `packageManager` (what an isolated `www` install uses) and the runner's own `bun` must share a minor version, because a lockfile-format change is a minor-version event; `scripts/check-workflows.sh` asserts the Dependabot entries, both gates, and that every `oven-sh/setup-bun` step pins from `.bun-version`.

**The site demonstrates the product; it carries no screenshots.** The landing page renders the
Guided Tour's Demo Replica and the feature timeline from the same React panel components,
server-rendered by `www/src/components/timeline/`. The demo is told twice and only twice: the hero
tour *demonstrates* it interactively, the timeline *illustrates* it one panel per capability, and
the feature section points at the tour instead of staging a third copy (`feature-timeline.test.ts`
asserts it serves no panel). The repository-root `screenshots/` directory is README marketing
material only; no captured image ships with the site, and the retired `www/src/assets/screenshots/`
and `www/public/screenshots/` assets were deleted rather than kept unused.

### Website design: `www/DESIGN.md` is binding

**`www/DESIGN.md` is the design authority for the website, and it is binding.** It declares the site's Declared Scale — type, spacing, radius, colour (both themes), elevation and motion values — in eight sections (overview, colour, typography, layout, elevation and depth, shapes, components, do's and don'ts) plus the machine-readable declaration blocks the check reads. A page, layout or stylesheet that writes a value outside it fails `bun run test:www` (`www/src/lib/designScale.test.ts`), with the value and its `file:line` in the message.

Two consequences for any change under `www/src` or `www/public`: a value the scale does not declare must be **added to `DESIGN.md` first** (and, when Tailwind does not ship the step, to the stylesheet's `@theme` block — the test asserts the two agree with Tailwind's own theme), and a dimension the document declares is written as a declared step rather than an arbitrary utility (`p-6`, not `p-[18px]`). Colours are always `var(--token)`; the only literals live in the document's colour block, which the stylesheet copies into `:root` and `html.light`. Do not weaken or narrow the check to land a change — declare the value instead. ADR: [`docs/adr/0005-declared-design-scale.md`](./docs/adr/0005-declared-design-scale.md).

### Dependency advisories are gated

`scripts/check-advisories.py` (run by the required `checks` CI job) audits **all three** resolved graphs — the workspace `bun.lock`, the standalone `www/bun.lock`, and `desktop/src-tauri/Cargo.lock` — and fails when an advisory is neither fixed nor covered by a reviewed entry in [`docs/security/dependency-exceptions.md`](./docs/security/dependency-exceptions.md). It also fails on an **expired** entry (past its `review_by` date) and on an entry that no longer matches any finding.

When the check fails: upgrade to a patched version first (that is the only real fix). Only when no fixed version exists — or the dependency cannot move without an upstream release — add an exception with an owner, a rationale tied to Gridline's graph, and a review date no more than six months out. Never suppress an advisory in the audit itself. The three dependency lines that matter for upgrades are `desktop/src-tauri/Cargo.toml`, `desktop/package.json`, and `www/package.json` (plus the root `package.json` `overrides` block, used to force a transitive patched version past a parent that pins a vulnerable one).

### Testing Strategy

- **Rust:** Unit tests for database logic, connection pool management, and command handlers. Use `sqlx::test` with a test PostgreSQL instance for integration tests.
- **Frontend:** Vitest + React Testing Library for component tests. Focus on store logic, command wrappers, and critical UI flows (connection form, query execution).
- **Website (`www`):** the site has its own Vitest suite — `bun run test:www` from the repository root (or `bun run --filter gridline-www test` in `www/`) — covering site data invariants, assertions about site content (the download offer list, support copy), the Declared Scale check (`www/src/lib/designScale.test.ts`, which parses `www/DESIGN.md` rather than restating it) and component tests for the React island. The default environment is `node`; a component test opts into a DOM with a `// @vitest-environment jsdom` docblock at the top of its file, and `.tsx` test files compile with the automatic JSX runtime (`www/vitest.config.ts`). **This suite runs in the required `checks` job of `ci.yml`**, immediately after the website production build, so a broken site invariant fails a pull request instead of shipping. Site-content assertions belong here rather than in the desktop suite: `desktop/src/lib/version.test.ts` keeps only the release-version extraction from `www/src/pages/index.astro` and `www/public/landing.js`.
- **E2E:** Targeted built-product flows live in [`desktop/e2e/`](./desktop/e2e/README.md) and drive the real, built (non-AppImage) binary through `tauri-driver` + WebKitWebDriver under Xvfb. The first flow opens the seeded demo SQLite database and asserts demo rows reach the grid. It runs on Linux and Windows; `tauri-driver` has no macOS WKWebView driver, so macOS coverage comes from the packaged-artifact lane instead. CI runs it on pull requests that change `desktop/`, the lockfile, or the root manifest.

---

## Constraints & Guardrails

- **Do NOT** implement `pg_dump` file format parsing — always shell out to (bundled or system) binaries
- **Do NOT** store passwords in SQLite or local files — use OS keychain APIs exclusively
- **Do NOT** render large query results in raw DOM — always use the virtualized grid component
- **Do NOT** log credentials, connection strings, or query data
- **Do NOT** loosen the packaged webview policy — `app.security.csp` in `desktop/src-tauri/tauri.conf.json` and the permission list in `desktop/src-tauri/capabilities/default.json` are pinned by `desktop/src/lib/production-policy.test.ts`. A new remote origin, plugin permission, or file command needs the reasoning in [ADR 0002](./docs/adr/0002-production-csp-and-webview-capabilities.md) updated first. Development uses the deliberately looser `devCsp` (Vite HMR), so dev-mode success proves nothing about the packaged policy — verify in a production build.
- **Do NOT** introduce Electron, Node.js server processes, or Docker dependencies
- **Do NOT** execute data-modifying SQL (INSERT, UPDATE, DELETE, DROP, ALTER) or any destructive CRUD operation (deleting connections, folders, tags) directly without explicit user confirmation. For database data, always push to the changes queue first and require "Commit All". For app entities (connections, folders, tags), show a confirmation dialog before executing.
- **DO** keep Tauri commands thin — business logic lives in `db/` and `store/` modules
- **DO** type all IPC boundaries explicitly
- **DO** validate and sanitize all user-provided SQL and connection parameters before execution
- **DO** handle security reports privately — follow [SECURITY.md](./SECURITY.md); never disclose an unfixed vulnerability in a public issue, and never weaken a fail-closed path to make a test pass

---

## Implementation Status

✅ = Complete &nbsp; 🟡 = Partial/Stub &nbsp; ❌ = Not Started

Planned work is prioritized in the [Project Roadmap](./ROADMAP.md) (source of truth for what's next); this table reflects the current codebase and may lag planned work. See also the [architectural spec for the in-flight v0.7.0 work](./docs/superpowers/specs/2026-08-04-architectural-spec.md).

### Connection Management
| Feature | Status | Details |
| :--- | :---: | :--- |
| Connections CRUD (PostgreSQL, MySQL, SQLite, Redis, MariaDB) | ✅ | Full create/read/update/delete with form validation |
| MariaDB connections | ✅ | First-class db_type on the MySQL driver path (v0.8.0) |
| New Connection screen (revamped) | ✅ | Two-stage entry → configured flow: Connection URI + 6-card provider grid (PostgreSQL / MySQL / SQLite / Redis / Supabase / NeonDB) with an OR divider → expands into label + tags/env/folder + General|SSH·SSL tabs. **Pasting a URI fills every setting it can** — type, host, port, user, password, database, `?sslmode=`/`ssl-mode=` (Neon/Supabase → Require, MySQL `VERIFY_IDENTITY` → verify-full) — and offers a URL-derived label (database name, else host) as a placeholder that Save/Test uses when the field is left blank; Supabase & NeonDB are managed-PostgreSQL presets (persist as `postgresql`) with in-app setup guides + SSL hints, PlanetScale is a managed-MySQL (Vitess) preset (persists as `mysql`) with a setup guide + `.psdb.cloud` host detection (v0.8.0); presets pre-select their TLS mode (Supabase/Neon Require, PlanetScale Verify Full); SQLite swaps the URI field for a file-path + Browse input (v0.7.0)
| Connection testing (all DB types) | ✅ | PostgreSQL, MySQL, SQLite, Redis all testable. The PostgreSQL probe is bounded end to end (10 s covering TLS, authentication and the version query — `connect_timeout` alone only bounds TCP), and its tunnel is kept open until the version query completes |
| DB Viewer: PostgreSQL browse + query | ✅ | Schemas, tables, paginated data, FK preview, JSON viewer |
| DB Viewer: SQLite browse + query | ✅ | Full support via rusqlite |
| DB Viewer: MySQL browse + query + edit | ✅ | Full viewer: connect (SSL + SSH tunnel), databases/tables/columns/FKs, query + pagination, inline cell editing + changes queue, DDL copy (`SHOW CREATE TABLE`), CSV/JSON import — added in v0.7.0. PK-only editing (no ctid equivalent); VARBINARY `information_schema` columns decoded correctly. **All MySQL column types decode by their declared type** (`mysql_cell_kind` → `mysql_cell_to_json` in `commands/query.rs`, v0.8.2) — `int`/`bigint` (64-bit stringified so the value survives IPC), `decimal` (exact digits, never a float), `date`/`time`/`datetime`/`timestamp` (naive, never an instant — MySQL converts TIMESTAMP via the session time zone), `float`/`double`, `bit`, `year`, `json`, text and binary — where the previous blind `try_get` try-chain rendered every non-string type as NULL (issue #41: 21 of 30 types) |
| DB Viewer: Redis browse | ❌ | Connection + test only; browsing gated off with a clean "not supported" state (v0.7.0) |
| Password storage in OS keychain | ✅ | macOS Keychain, Linux Secret Service, Windows Credential Manager. macOS items get an explicit `SecAccess` ACL pinning them to the app's code-signature requirement on every save (`keychain_acl.rs`) — items survive re-signs/upgrades without keychain permission prompts. **Self-healing ACLs**: the ACL is also (silently) verified *before* reads and repaired when this app isn't in it, so items pinned to an older binary path (pre-monorepo `src-tauri/`, a reinstalled app, an ad-hoc dev build) cost one authorization instead of asking for the keychain password on every access, per secret |
| Enable keychain toggle | ✅ | Default ON (opt-out); OFF = don't persist the DB password (session-only, re-prompt on connect) + purge existing keychain entry; SSH secrets stay keychain-only (v0.7.6) |
| SSH tunnel config UI | ✅ | Host, port, user, auth method, key path, passphrase fields |
| SSH tunnel runtime | ✅ | Real ssh2 tunnel (password + key auth), binds 127.0.0.1 only, secrets in OS keychain (`ssh_password:<id>` / `ssh_passphrase:<id>`), closed on pool eviction / app exit; the tunnel supplies only the TCP endpoint (`hostaddr`), so TLS verification is **not** downgraded — `verify-ca`/`verify-full` still authenticate the certificate against the real database hostname. One nonblocking forwarding worker per tunnel drives the whole SSH session (buffered partial writes, half-closes preserved), so every pool client is served concurrently instead of deadlocking on the shared session mutex (v0.8.4); SSH connect/handshake/auth are bounded at 10 s and the worker backs off its poll when the tunnel idles |
| SSL/TLS config UI | ✅ | Mode (disable/require/verify-ca/verify-full), cert paths. Selections (mode + CA/client cert/key) are persisted on create **and** edit — the form data type carries the `ssl_*` fields and the submit handlers pass them through (previously the SSH/SSL tab's values were dropped, so connections saved with TLS off and managed providers rejected them) |
| SSL/TLS runtime | ✅ | PostgreSQL all modes via rustls (disable/require/verify-ca/verify-full; **v1: `verify-ca` behaves as `verify-full`** — documented refinement), client certs PKCS#1/PKCS#8/EC, encrypted client keys rejected; MySQL test path maps modes (verify-full → VerifyIdentity). Only the four modes are accepted — an unrecognized non-empty `ssl_mode` is refused at save, import, and connect with the valid set named (`db::tls::validate_ssl_mode`), never silently plaintext. Through an SSH tunnel the certificate is verified against the real database hostname (loopback is only `hostaddr`); MySQL cannot do that, so `verify-full` through a tunnel is refused rather than weakened, while `verify-ca` still verifies the chain (drivers and CLI tools). Managed hosts (`*.neon.tech` / `*.supabase.co` / `*.psdb.cloud`) default to `require` when the connection has no `ssl_mode` (`db::tls::resolve_ssl_mode`), so pre-fix saved connections still connect; an explicit mode always wins |
| Roles & grants (PG) | ✅ | Create/edit/drop PostgreSQL roles and GRANT/REVOKE privileges per object class from a UI (v0.7.7) |

### Home Screen & Organization
| Feature | Status | Details |
| :--- | :---: | :--- |
| Connection cards grid (by folder) | ✅ | Grouped display, single-click to open DB viewer |
| Folders CRUD | ✅ | Nested folders, reparent on delete, breadcrumb nav |
| Tags CRUD | ✅ | Colors, drag reorder, filter connections by tag |
| Tag overflow scroll on cards | ✅ | Connection cards show up to 3 tags, then the row scrolls horizontally (v0.7.0) |
| Tag filter dropdown | ✅ | ActionRow Tags button → dropdown with checkboxes, active-count badge, Manage tags → Settings. **OR semantics** — a connection shows if it has ANY selected tag (not all) |
| Folder tag matching | ✅ | When any filter is active, folder cards show only if the folder matches a selected tag OR contains matching connections (directly or in subfolders) |
| DB type filter (Postgres/MySQL/SQLite/Redis) | ✅ | Dropdown with checkboxes + Clear all; folder cards hidden when their contents don't match the DB type |
| Environment filter | ✅ | Select in Filters dropdown: All / Production / Staging / Development / None (unassigned); counts toward active badge |
| Global search (Cmd+K) | ✅ | Connection URL detection auto-fills new-connection form; shows results from ALL folders as if at root (folder scope bypassed while searching); breadcrumb shows "Showing Search Results" with Clear button; **Esc while the search is focused clears the query, exits search mode and blurs** |
| Connection name editing | ✅ | Name field in GeneralTab edit form |
| Import/Export connections (JSON) | ✅ | Bulk import with validation, skipped-record reporting. Both directions are authorized by a Rust File Grant (`commands/file_io.rs`: `export_connections_to_file` / `read_connections_file`) — the renderer never names a path and the `fs` plugin/capability is gone |
| Bulk select + delete connections/folders | ✅ | Checkbox selection with confirmation dialog |
| Drag-and-drop connections to folders | ✅ | Optimistic update with atomic snapshot rollback (race-condition hardened) |
| Inline tag creation | ✅ | "Create first tag" inline form (name + color) in SearchableTagPicker empty state |
| Move-to-folder bulk action | ✅ | Selection toolbar → Move to Folder dialog (folder picker, move confirmed via dialog) |
| Favorites / Recent connections | ✅ | Star toggle in the connection card ⋮ menu (persisted `favorite` flag); Recent connections row (top 8 via `getRecentConnections`) |
| Connection status indicator on cards | ✅ | Kebab menu → Test connection with inline idle/checking/online/offline result, on-demand via keychain + `testConnection`. **Reports real `server_version` + `latency_ms`** (PG/MySQL/SQLite queries + connect timing in the Rust backend); shows `Online · 16.4 · 42ms` or the error, re-check debounced 2s |
| Connection card actions menu (⋮) | ✅ | Kebab dropdown: Favorite toggle, Test connection (inline status), **Copy connection URL** (with password) / **Copy connection URL (no password)** (builds a `postgresql://`/`mysql://`/`sqlite://`/`redis://` string from the saved connection, percent-encoded, sslmode appended for PG; password fetched from keychain on demand), Manage submenu (Edit… / Duplicate / Delete…) |

### Database Viewer
| Feature | Status | Details |
| :--- | :---: | :--- |
| Multi-tab table browser | ✅ | Open tables in tabs, close with Cmd/Ctrl+W. Tabs are attached to the connection **and database** they were opened on (`ViewerTab.origin`, `lib/tabIdentity.ts`), so a database switch never re-queries an old tab against the newly selected database — those tabs are visibly stale instead, and re-query their own database when the selector returns. Tab identity is kind + origin + object, never the display label, so a query, an object, and a table sharing a label stay distinct tabs |
| DB viewer capability gating | ✅ | `dbCapabilities.ts` matrix per `db_type` (PG full; SQLite explorer/queries/visualizer/editing/import; MySQL explorer/queries/editing/import; Redis none); unsupported views show a clean "not supported" state. Redis browsing gated off (v0.7.0) |
| Schema/database selector | ✅ | Ghost-style dropdowns, single-row layout; schema dropdown + tables tree show a loading state while the schema tree is still fetching, instead of an empty "no tables" state (v0.7.0) |
| Table toolbar during load | ✅ | Toolbar renders immediately when a tab opens while data is still fetching, so the loading state is visible (v0.7.0) |
| Refresh database (spin + success/error feedback) | ✅ | Re-fetches databases, schemas, and tables |
| Search tables filter | ✅ | Animated input, real-time filter by name, auto-hide on blur |
| Column metadata (PK, FK, type, nullable, default) | ✅ | Expand table row to see columns with icons. ENUM/custom types resolved via udt_name, cast ::text for data retrieval. The expanded-column cache is scoped by connection + database (`columnCacheKey`) and re-introspects after relevant DDL/reconnects, so one environment's columns are never shown in another |
| FK detection | ✅ | `information_schema.constraint_column_usage` + `PRAGMA foreign_key_list` |
| FK preview popover | ✅ | Click FK cell → popover with referenced row → "Open" button creates filtered tab |
| JSON/JSONB cell popover | ✅ | Formatted/Raw tabs with copy button |
| Smart default sort | ✅ | 12-tier priority: updated_at → created_at → *_at → *_id → seq/rank/version |
| Data grid pagination | ✅ | Page nav, page size selector persisted in settings |
| Column filtering (server-side) | ✅ | eq, neq, contains, starts, ends, gt, lt, null, notnull pushed to SQL WHERE |
| Visual filter builder | ✅ | Column Filters popover with a "+ Add filter" row editor (column / operator / value selects, per-rule remove, AND semantics, persists in tab `filterRules`). Free-text values are debounced (400ms) so a query only fires after the user stops typing; column/operator changes apply immediately. The filter button is a plain toggle (open when closed, close when open) |
| Column sorting (server-side) | ✅ | Multi-column asc/desc pushed to SQL ORDER BY |
| Column show/hide | ✅ | Toggle visibility per column |
| Column resize (drag handle) | ✅ | Double-click to auto-fit |
| Row selection (checkboxes + select all) | ✅ | Bulk copy (JSON/CSV/SQL) and delete |
| Export toolbar (JSON, CSV, SQL, Markdown, Excel (.xlsx)) | ✅ | Client-side Blob download of visible rows; Excel (.xlsx) via client-side workbook generation (v0.7.8); plus Rust-side **Export all rows to file…** (full-result CSV/JSONL/JSON streaming with progress + cancel) (v0.8.0) |
| Excel (.xlsx) export | ✅ | Client-side .xlsx export of visible rows alongside JSON/CSV/SQL/Markdown (v0.7.8) |
| Auto-refresh timer | ✅ | Configurable interval in settings |
| Changes queue (INSERT, UPDATE, DELETE, bulk_insert, empty_table, drop_table) | ✅ | Stage → **Commit All**. Every staged change carries an immutable **Change Origin** (saved connection + selected database + connection-target fingerprint, `lib/changeOrigin.ts`), so only the active origin's work is shown or committed — switching connection/database leaves other origins' queues untouched and returning restores them unchanged, while a saved connection retargeted after staging has Commit All refuse visibly (both configurations named) instead of redirecting writes. Commit All applies origin-validated changes sequentially with per-change atomicity, stops at the first failure, and reports partial success honestly ("committed N of M", which change failed, earlier commits kept — never a whole-queue rollback). Tab bar **Changes** button (amber border + count badge when pending) toggles a **popover** anchored to it: header with **Visual/SQL** toggle (cards showing op badge + table + description + per-change **Revert**, or a generated-SQL preview via `buildChangeSql`), footer **Clear All** (scoped to the active origin) + **Commit All (N)** with **⌘S/Ctrl+S** shortcut. Committed cards show a green ✓ (failed ✗ + the error text); committing `drop_table` auto-closes open tabs of that table (only the committing origin's). After a commit **every** affected tab is refreshed and its committed optimistic markers are cleared once its own refetch lands; a failed refresh marks that tab visibly stale and keeps its markers, so a post-commit tab never looks fresh when it is not. **Insert Row** adds an editable pending row at the top of the grid (accent outline); committing inserts only the filled columns so serial/identity/generated defaults apply |
| Auto schema-tree refresh | ✅ | Tree auto-refreshes after a successful schema-modifying query run (`CREATE`/`DROP`/`ALTER`/`TRUNCATE` via `isSchemaModifyingQuery`) and after committing schema-modifying queue changes — `drop_table`, schema-modifying `ddl` (e.g. `CREATE TABLE`), and `rebuild_table` — no manual refresh needed. The same events call `invalidateMetadata()` (store `metadataRev`), dropping the autocomplete + expanded-column caches so metadata re-introspects |
| Data import (CSV/JSON) | ✅ | Table overflow menu → ImportDialog: file pick, parse, preview (first 100 rows), header→column mapping, caps 100k rows / 100 MB; stages a bulk_insert change through the queue → Commit All |
| Table menu actions | ✅ | Copy table schema (DDL via pg_dump / sqlite_master), Empty Table (DELETE) / Delete Table (DROP) through the queue with confirm, export stubs wired (JSON/CSV/SQL/Markdown) |
| Edit connection modal (from DB viewer) | ✅ | AnimatedModal with keychain password fetch on test |
| Connection drop banner | ✅ | Auto-detects broken connections with reconnect prompt |
| Inline cell editing | ✅ | Double-click/Enter edits a cell; commit stages an `update` change in the queue → Commit All. No-PK tables use ctid/rowid locator; PK/generated/identity columns and views/matviews are read-only. Stale-write protection via affected-row-count check. **Optimistic UI**: the changes queue is the single source of truth — `deriveStagedValues` feeds staged values + a pending amber dot back into the grid (dot clears on commit, values survive until refetch); re-editing the same cell replaces the queue entry (original `oldData` kept); Clear All removes dots instantly; queue cards show an old → new value diff. **Smart editors**: PG enum columns render a `<select>` of enum labels; FK columns render a searchable dropdown of referenced rows (one row per option showing the first 4 referenced columns, FK-popover styling, 360px fixed, portal to body); `date`/`time`/`timestamp` columns use native date/time/datetime pickers, `boolean` a true/false select, and numeric types a number input; `text`/`json`/`jsonb` use a single-line scrolling textarea. |
| Virtualized data grid | ✅ | Row-level virtualization via @tanstack/react-virtual `useVirtualizer`; handles 100k+ rows |
| Row detail / expandable row view | ✅ | RowDetailDrawer: right-drawer per row, opened via the cell context menu **View Row** |
| Keyboard cell navigation (arrow keys, Tab) | ✅ | Arrow keys + Tab/Shift+Tab wrap (`keyboardNav`); Enter opens the editor; **Esc cancels editing even after the editor lost focus** (document-level listener) and closes the context menu |
| Cell-level copy (right-click or Ctrl+C) | ✅ | CellContextMenu: Copy / Copy JSON (jsonb) / Edit / Set NULL / Open FK reference + **View Row** and **Select Row** items; right-click or Ctrl/Cmd+C on the focused cell; menu closes on outside click/Esc |
| FK reference | ✅ | Small ↗ icon at the start of FK cells opens the FK preview popover (also via context menu Open FK reference); plain click on the cell selects/edits and does not open it |
| Maintenance actions (VACUUM/ANALYZE/REINDEX) | ✅ | Right-click table → VACUUM / ANALYZE / REINDEX (v0.7.7) |

### Table Editor & Roles (v0.7.7)
| Feature | Status | Details |
| :--- | :---: | :--- |
| Create Table (visual editor) | ✅ | "Create Table…" workspace tab: columns grid (name / type dropdown / default / PK per row, drag-to-reorder, add/remove), single + composite PK (first column auto-PK), shorthand PG types (`int`/`int8`/`int2`/`float8`/`bool`), auto-increment gating, live Monaco SQL preview, transparent selects + form-row focus `amber-400/20` |
| Edit Table (column diff) | ✅ | Same grid on existing tables; opening it always reads a **live** column snapshot (metadata-only `get_table_data` page size 0) instead of trusting the tree row's cached list — an unexpanded tree item no longer yields an empty/stale form, and an unreadable snapshot refuses to open with a visible error; Stage diffs old vs new columns → one queue item per statement: `ADD COLUMN`, `DROP COLUMN`, `RENAME COLUMN`, `ALTER COLUMN … TYPE`, `SET|DROP DEFAULT`, `SET|DROP NOT NULL`; **column identity is explicit** — a `RENAME COLUMN` is staged only for a row the form loaded from a live column whose name the user changed (the payload carries `renamed_from`), so adding, removing, or reordering a column never reads as a rename, and every edit in one submission is staged (PG + SQLite); stale-write guard (re-fetches live columns, refuses if changed) |
| Column reorder (atomic rebuild) | ✅ | Drag-to-reorder triggers a table rebuild: single transaction, preserves constraints/indexes/FKs/grants/sequences (copied DDL), fail-closed when triggers/RLS policies/inheritance/partitioning/generated columns are present (`get_table_rebuild_readiness`) |
| FK management | ✅ | Multi-column FK composer (local col → ref col pairs, referenced PKs first, type-match preview `localType → refType`, auto-named constraints, ref-table picker with `name (type)` options); cross-schema references; ON DELETE / ON UPDATE actions; create mode inlines FKs into the single CREATE TABLE change, edit mode stages ALTERs; FK rows in the form with Edit/Remove (queued changes revert, DB FKs stage DROP CONSTRAINT) |
| Table options | ✅ | Tablespace picker (non-system, from `pg_tablespace`) + row-level security toggle in the Options section |
| Roles & grants management | ✅ | Objects → Roles: list non-system roles (attributes incl. connection limit — `rolconnlimit::int8` cast fix), role detail with attribute grid + memberships + privilege explorer; create/edit/drop roles staged through the queue |
| Role privilege explorer | ✅ | Per-role privileges grouped by object class (tables/sequences/routines/schemas/databases) with collapsible sections — collapsed shows first 5 + fade, expand shows all, chevron hidden when ≤5; GRANT/REVOKE composer (object class + schema + name, WITH GRANT OPTION); aclexplode-based queries (`role_sequence_grants` removed in PG 15, `schema_privileges` never existed) |
| SQLite table editor (Create/Edit Table) | ✅ | Visual Create Table / Edit Table extended to SQLite: SQLite-aware type mapping (`INTEGER PRIMARY KEY AUTOINCREMENT` instead of `serial`, `TEXT`/`REAL`/`BLOB`) and ALTER TABLE limits respected (v0.7.8). **A SQLite rebuild is one transaction or nothing, and it reproduces the table's metadata** (`db/sqlite_rebuild.rs`, `db/sqlite_ddl.rs`): the create-temp/copy/drop/rename script runs inside a single transaction with `PRAGMA foreign_keys` suspended around it (the pragma is a no-op inside a transaction, and enforcement on would cascade-delete referencing rows), `PRAGMA foreign_key_check` must pass before commit, and any failure rolls back to the original table with no temp table and no lost rows. The stored `CREATE TABLE` is parsed, so every clause the column editor does not model is carried verbatim: `CHECK`, `COLLATE`, `REFERENCES` (with `ON DELETE`/`ON UPDATE`), `CONSTRAINT`-named and composite `PRIMARY KEY`/`UNIQUE`/`FOREIGN KEY`, `DEFAULT (expression)`, generated columns, and the `WITHOUT ROWID`/`STRICT` options; explicit indexes and triggers are recreated from their `sqlite_master` text after the rename, and an `AUTOINCREMENT` table's `sqlite_sequence` row is restored, so ids the table already handed out are never issued again. Copying is by **Column Identity** — the source list is spelled out whenever a rename or reorder applies, generated columns are never INSERT targets — and a rename is rewritten inside the index/trigger/constraint definitions that name the column. Before the first mutating statement the script is read back as a plan and **checked against the live table** (the round-trip check): an index, trigger, constraint, column clause, table option, or sequence the live table has and the script would not reproduce refuses the whole change. The guard also refuses what genuinely cannot be preserved — a virtual table, an unreadable stored definition, a column name SQLite cannot be quoted back, a preserved object or generated expression that names a column the edit drops, or an edit that rewrites a generated column's attributes — checked when the editor asks for readiness (with the proposed columns, so ALTER-only edits are unaffected), when the script is built, and again at apply time; the refusal renders in the table editor and Stage is disabled. `ALTER TABLE … RENAME` runs with `PRAGMA legacy_alter_table` because the normal rename reparses the whole schema and a view reading the dropped table would break it |

### Object Explorer (non-table objects)
| Feature | Status | Details |
| :--- | :---: | :--- |
| Unified Objects view | ✅ | Functions/Triggers/Sequences/Enums/Extensions merged into a single **Objects** nav item; sidebar header leads with an object-type dropdown (title position) + refresh/search icons, animated search, db/schema switchers; switching type resets selection and refetches |
| Functions | ✅ | Full detail view: signature, arguments with mode/type, syntax-highlighted line-numbered source. Overloads disambiguated by argument signature. Schema-filtered via pg_proc query. |
| Triggers | ✅ | Full detail view: table, event, timing, orientation, status (color-coded), definition. tgtype bitmask corrected. Schema-filtered. |
| Sequences | ✅ | Full detail view: current value, increment, start, min/max, cycle flag. Schema-filtered via information_schema.sequences. |
| Enums | ✅ | Full detail view: numbered bordered list matching Arguments style. Schema-filtered via pg_type WHERE typtype='e'. |
| Extensions | ✅ | Full detail view: version, schema, comment. Queried from pg_extension (no schema filter — extensions are DB-scoped). |
| Indexes (per table) | ✅ | Per-table index list with columns, method, unique/partial flags (via pg_indexes) |
| Constraints (CHECK, UNIQUE beyond PK/FK) | ✅ | CHECK/UNIQUE constraints beyond PK/FK, introspected via information_schema |
| Materialized views | ✅ | Distinct icon in table tree, browsable, read-only (via pg_matviews) |
| Stored procedures | ✅ | Procedures object type filters prokind='p'; Functions now filters kind='f' |
| Schema CRUD | ✅ | Create / rename / drop schemas from the object tree; CASCADE drop with typed-name confirm + dependency warning (v0.7.5) |
| Global object search | ✅ | Cmd+K palette in the DB viewer, current-schema scope, all object types; results open a table tab or jump to the Objects view (v0.7.5) |
| Copy as DDL for any object | ✅ | `CREATE` DDL for every browsable type (tables via pg_dump; pg_get_*def passthrough; sequences/enums/extensions/views synthesized) (v0.7.5) |
| Object dependencies | ✅ | `pg_depend` "what depends on this?" view, shown before destructive drops (table drop, schema drop) (v0.7.5) |
| Object management CRUD | ✅ | Right-click / ⋮ create/edit/drop for every PG object type; create/edit open as **workspace tabs** with a Visual ⇄ SQL toggle, staged through the changes queue with generated-SQL preview (v0.7.6). Enum value removal unsupported (PG has no DROP VALUE) |
| Objects view tabbed workspace | ✅ | Objects view uses the shared tabbed workspace: object details open as tabs (per-type icons), inline manual query tab, and the changes queue reachable from the tab bar (v0.7.6) |
| Schema visualizer (ER diagram) | ✅ | Full React Flow ER diagram with dagre auto-layout, crow's foot notation, schema selector, legend with cardinality colors, collapsible columns (PK/FK/unique-only), cross-schema FK support. PostgreSQL (single round-trip LATERAL query) + SQLite (PRAGMA). Uses @xyflow/react + dagre. |
| Create/Edit table + column-diff + rebuild | ✅ | Create Table + Edit Table column-diff editor (ADD/DROP/RENAME/ALTER TYPE/SET|DROP DEFAULT/SET|DROP NOT NULL, staged one-per-queue-item); atomic column-reorder table rebuild in a single transaction, preserving constraints/indexes/FKs/grants/sequences (v0.7.7) |
| Relationships (FK CRUD, cross-schema, ON DELETE/UPDATE) | ✅ | FK create/edit/drop with cross-schema references and ON DELETE/UPDATE actions (v0.7.7) |
| TimescaleDB hypertables | ✅ | Objects view type on PG connections with the extension; runtime availability gating (v0.8.0) |

### Query Editor
| Feature | Status | Details |
| :--- | :---: | :--- |
| SQL text editor (Monaco) | ✅ | Lazy-loaded Monaco SQL editor with Cmd/Ctrl+Enter to run (`src/components/editor/QueryEditor.tsx`) |
| Custom query execution (arbitrary SQL) | ✅ | `execute_query` / `execute_query_multi` Rust commands: **one execution per accepted run or page request** — `plan_page` wraps a paging-safe single statement (page + exact `has_more`, total reported unknown) or runs it verbatim with client-side slicing (exact total); there is no count probe, no empty-result re-run, and no raw-fallback retry, so a `SELECT` with side effects (`nextval`, volatile functions) cannot run twice, and a cancelled request never falls back; PostgreSQL + MySQL + SQLite; results in virtualized grid |
| Destructive query guard | ✅ | Confirmation dialog for INSERT/UPDATE/DELETE/DROP/ALTER/TRUNCATE/CREATE/REPLACE (`isDestructiveQuery` + `DestructiveQueryDialog`) |
| Query history / recent queries | ✅ | v5 `query_history` table + v6 `favorite` column; consecutive-identical dedup + retention pruning (500/connection); `get_query_history`/`clear_query_history`/`set_history_favorite` commands; **QueryHistoryDropdown** in the query toolbar (load / run / favorite / clear, lazy fetch, loading + error states) |
| SQL autocomplete (keywords, tables, columns) | ✅ | Completion provider in `src/lib/monacoSetup.ts` backed by `src/lib/sqlCompletion.ts` (pure, unit-tested): keywords (~60) + table names from the active schema; typing `table.` or `schema.table.` suggests that table's columns (introspected via `get_schema_graph`, cached per connection + database + schema in memory, `incomplete: true` warm-up on first use; the whole cache is dropped by `invalidateColumnCache()` after relevant DDL/reconnects) |
| Multiple result sets | ✅ | Stacked panels per statement via execute_query_multi; DML/DDL notices; stop-at-first-error (v0.8.0) |
| Cancel long-running queries | ✅ | Per-connection cancel from the query toolbar (`pg_cancel_backend` / MySQL `KILL` / SQLite interruption) instead of waiting or killing the app (v0.7.8) |
| Saved queries (named, organized) | ✅ | v6 `queries` table (nullable `connection_id` for global queries, `folder` field, `ON DELETE CASCADE`); `save_query`/`get_saved_queries`/`update_saved_query`/`delete_saved_query` commands with validation (name ≤200, folder ≤100, text ≤1MB); **SaveQueryDialog** (name + folder, empty-name guard); managed in the Queries view Saved tab |
| Query favorites / pinning | ✅ | Star toggle per history entry via `set_history_favorite`; favorites-only filter in the Queries view History tab |
| Queries view | ✅ | Two-pane layout following Explorer: left sidebar (Explorer-styled header — Queries title, History/Saved dropdown, favorites/clear/search icons, animated search) scoped to the **current connection**, right side reuses the shared tabbed query workspace (TabBar + toolbar + editor + results); clicking a history/saved row loads it into the editor |
| Editor settings (font, tab size, word wrap, minimap) | ✅ | Font size (8–24), font family (allowlist), word wrap, minimap, tab size (2–8) — applied live via Monaco `updateOptions`, no remount |

### Backup & Restore
| Feature | Status | Details |
| :--- | :---: | :--- |
| pg_dump wrapper | ✅ | Rust command spawns pg_dump with real-time progress events (backup-progress). Core logic extracted into headless-testable `run_pg_dump` (takes `PgConnParams` + options directly); Tauri command is a thin wrapper (store lookup → keychain → run → emit). Live integration tests in `backup.test.rs` (`#[ignore]`d, driven by `GRIDLINE_TEST_SRC_*`/`GRIDLINE_TEST_TGT_*` env vars) |
| pg_restore wrapper | ✅ | Rust command spawns pg_restore with progress events. **Plain-format dumps are executed via `psql -f`** (pg_restore can't read plain SQL text); custom/tar/directory use pg_restore. Core logic in headless-testable `run_pg_restore`. The job has **no idle-output bound** (a large `COPY` is silent but healthy, and a total-duration cap is forbidden) and instead a **lock bound**: the child connects with a per-job `PGAPPNAME`, and `db/restore_watch.rs` samples that backend in `pg_stat_activity`, terminating it after 60 s of *continuous* lock waiting — a server-side `lock_timeout` cannot be used because both dump formats execute `SET lock_timeout = 0` before any object (verified). A restore that is merely slow is never stopped, and the failure names the wait instead of the tool's "terminating connection" symptom |
| Transactional PostgreSQL restore | ✅ | A restore runs as **one transaction** (`pg_restore --single-transaction` for custom/tar/directory archives — pg_restore only refuses it alongside `--jobs` — and `psql --single-transaction` for plain scripts), so a statement failure rolls the target back and the failure says so. A dump that cannot be atomic is **refused, never silently downgraded**: a plain script is inspected (bounded line scan) for `VACUUM`/`CREATE|DROP DATABASE`/`CREATE|DROP TABLESPACE`/`ALTER SYSTEM`/`CREATE SUBSCRIPTION`/`CLUSTER`/`CONCURRENTLY` indexes/psql `\connect`/its own `BEGIN`-`COMMIT`, skipping comments, `COPY` data rows and dollar-quoted bodies. Such a dump only runs after the UI's explicit risk acceptance (`acceptNonAtomic`, which the renderer sends only after showing the backend's reason + partial-application warning), and a transaction incompatibility that only appears at execution time still rolls back and explains the next step (v0.8.4) |
| Backup UI | ✅ | In-page view: format selector, file browse (Tauri dialog), schema dropdown, no-owner toggle, progress bar with event-driven status |
| Restore UI | ✅ | In-page view: file browse, format, clean toggle, destructive confirmation checkbox, progress bar. **Clean toggle is disabled for plain format** (psql can't DROP-before-CREATE) with a hint to use Custom Archive. States the transactional guarantee, and a dump identified as non-atomic shows the backend's reason plus an explicit risk checkbox (Start stays disabled until it is ticked and a fresh file selection is made) |
| DB-to-DB sync | ✅ | In-page view: source/target connection pickers, schema dropdown, pipe-based pg_dump → pg_restore. **pg_restore side passes `--clean --if-exists`**, so sync works into a non-empty target (UI already requires destructive-overwrite confirmation), and **`--single-transaction`**, so a failed sync rolls the target back instead of leaving it half-replaced. The target's failure is reported as primary and a source broken pipe only as its consequence. Core logic in headless-testable `run_db_sync` |
| Unified Tools view | ✅ | Backup / Restore / DB Sync merged into a single **Tools** nav item; operation-switcher dropdown in the view toolbar, existing forms rendered below |
| Bundled PostgreSQL client tools | ✅ | Static pg_dump/pg_restore/psql shipped as Tauri resources; system-first, bundled-fallback resolution (v0.7.5). **Both engines now resolve through one headless `db/tool_resolver.rs`** (v0.8.3): trusted absolute dirs (Homebrew, MacPorts, Postgres.app, `/usr/local`) → inherited `PATH` → bundled, with the bundled tools read from the nested `resources/pg_tools` / `resources/mysql_tools` path Tauri actually produces (the pre-0.8.3 join dropped the `resources/` component, so bundled fallback never worked). Candidates must be regular files that run `--version` (1 s per probe, 3 s aggregate). `resources/mysql_tools` (mariadb-dump / mariadb) is required for MySQL **backup** and **DB Sync** only; MySQL restore is native since v0.8.2 |
| SQLite .dump (backup/restore) | ✅ | Backup a SQLite database to a portable SQL dump and restore it back, matching the pg_dump UX (v0.7.8) |
| Backup / Restore / Sync for MySQL & SQLite | ✅ | MySQL **backup** via the resolved dump client — system `mariadb-dump`, then system `mysqldump` (this is what Homebrew `mysql-client` installs), then the bundled `mariadb-dump`; DB-to-DB sync extended beyond PostgreSQL (v0.7.8). A **non-blocking** client/server version warning is emitted at job start when the resolved dump client's major version is below the server's (MariaDB's legacy `5.5.5-<real>-MariaDB` prefix is unwrapped). **MySQL restore runs in-process over the sqlx driver** (v0.8.2) — `run_mysql_restore_on` executes the script on one connection, **no `mariadb` client and no subprocess**. Splitting uses the MySQL-dialect `db/mysql_script.rs` streaming splitter (backslash + doubled-quote escapes, `#`/`--` comments, `DELIMITER` directive bodies, `/*! … */` executable comments), which **borrows** every statement from the one buffer read from disk — the 100 MB cap now peaks at ~148.6 MB RSS instead of ~673 MB (measured; approximate — it depends on the allocator and the dump's statement sizes), and a statement that a `DELIMITER` line interrupts is the only one copied. Failures report `Statement N of M (line L)`. A clean restore still drops **only** the objects the dump recreates (never `DROP DATABASE`), and a quoted object name containing a dot (`` `my.table` ``) stays one name instead of becoming schema + table. MySQL backup and DB Sync still shell out to the resolved dump client. The in-process restore is **confined to the selected database** (`mysql_clean::check_confined`): a dump carrying `USE otherdb` (what `mysqldump --databases` emits) or a schema-qualified `CREATE/DROP otherdb.t` is **refused before anything runs**, because replaying it verbatim wrote outside the target while the clean plan dropped the same-named object *inside* it — a restore that restored nothing and lost data in the target. With the replay confined, the clean plan's "unqualified name belongs to the target" rule is accurate by construction. Its metadata-lock wait is bounded too (`SET SESSION lock_wait_timeout = 60`, the server default is a year) |
| MySQL `clean` restore semantics | ✅ | `Clean` drops **only the objects the dump recreates** (`CREATE TABLE`/`VIEW`/`PROCEDURE`/`FUNCTION`/`TRIGGER`/`EVENT`), matching `pg_restore --clean` — an unrelated table in the target survives (`db/mysql_clean.rs`, v0.8.2). Deliberately not `DROP DATABASE`. The drops run with `FOREIGN_KEY_CHECKS = 0` (restored right after) so ordering cannot fail the restore. **MySQL DDL auto-commits and cannot be rolled back**, so a failure stops at the failing statement (reported with its position) and the Restore form warns that a failed restore "may leave this database partially applied" |
| `.sql` file association (open with Gridline) | ✅ | `bundle.fileAssociations` in `tauri.conf.json` registers `.sql` as **SQL Script** (`role: Editor`, **`rank: Alternate`** — Gridline never hijacks the default handler, it only appears under *Open With*, v0.8.2). The OS path is **opened first** (`O_NOFOLLOW`, non-blocking so a `*.sql` FIFO cannot wedge validation) and every check is answered by that **opened handle**: absolute path, `.sql` extension, regular file, ≤5 MB (`MAX_SQL_FILE_BYTES`), symlinks not followed — the handle is what stays queued, so a path replaced between accept and drain cannot redirect the read or smuggle a larger/non-SQL file past the checks. The queue is drained by the **argument-free** `take_pending_sql_files` command, so the webview can never name a file to read, and the read itself is capped at `cap + 1` bytes so a file that grows after acceptance is refused instead of buffered. Startup reads argv with `std::env::args_os()` (`accept_process_args`) and file URLs hand over a real OS path — a non-UTF-8 argument or file name can neither panic startup nor be lossy round-tripped into a different file name (Unix argv is bytes). The text lands in a query tab named after the file and is **never executed** — Run still goes through the destructive-query guard. Re-opening the same file focuses the existing tab without discarding edits. With no connection open the file is stashed and Home shows a banner prompting for one (macOS `RunEvent::Opened`; Windows/Linux argv + single-instance forward) |
| Schema diff / compare | ✅ | Tools → Schema Diff; same-engine snapshot diff; safe items stage into the changes queue (v0.8.0) |
| Table structure export (DDL) | ❌ | |

### Settings
| Feature | Status | Details |
| :--- | :---: | :--- |
| Settings screen (redesigned) | ✅ | DB-viewer-styled shell: icon+text sidebar (Back on top, accent background), header shows the active tab, border-sharp sections with gap-spaced rows (no cards), Back returns to the view it was opened from (push/pop in `uiStore`) |
| Theme (dark/light/system) | ✅ | Applied live via a `.light` class on the document root (dark-first base palette); "system" follows the OS via `matchMedia` and live-updates; native window chrome synced through Tauri `setTheme`/`setBackgroundColor` with a macOS **Overlay** titlebar (in-flow drag strip) |
| Windows/Linux title bar fix | ✅ | macOS-only overlay drag strip (`h-7` in `App.tsx`) gated to macOS; Windows/Linux use the native title bar for dragging (v0.7.8) |
| Font size | ✅ | rem scale via `data-font-size` on the root (`small`/`medium`/`large`) |
| Accent color | ✅ | 10-preset circle palette in General → Appearance; applied via `--color-accent` on the root; hover/muted shades derive from it via `color-mix` |
| Default folder for new connections | ✅ | Honored on startup — Home opens into `default_folder_id` unless the user has already navigated |
| Table page size default | ✅ | |
| Auto-refresh rate | ✅ | |
| Tags management | ✅ | Full CRUD with color picker, **drag-and-drop reorder** (`@dnd-kit/sortable`, GripVertical handle; chevron fallback), plain no-card layout |
| Shortcuts (2 configurable) | ✅ | Open command palette, Close tab |
| Confirm-before-delete toggle | ✅ | When off, folder/bulk deletes execute without a confirmation dialog |
| Default ports per DB type | ✅ | New-connection forms prefill the port from `default_ports` per DB type (custom ports in pasted URLs still win) |
| More keyboard shortcuts | ❌ | Only 2 configurable actions |
| Editor settings | ✅ | Five options wired to the settings store + live Monaco `updateOptions` |
| SSH key management | ❌ | Only path inputs, no key file reading |
| Settings export/import | ✅ | Export/import settings (theme, accent, editor options, page sizes, defaults) as a JSON file (v0.7.8). Import is judged as a **whole document** against the store's declared rule table: an unknown key, an out-of-range value or a missing declared key refuses the file **instead of applying part of it**, every offending key is named, and a refused import leaves settings untouched ([ADR 0003](./docs/adr/0003-strict-settings-validation.md)) |

### Demo & Onboarding
| Feature | Status | Details |
| :--- | :---: | :--- |
| Demo SQLite database (auto-seeded) | ✅ | Feature-rich e-commerce demo (SQLite) exercising every SQLite-available feature: users/products/categories (self-FK)/addresses/orders/order_items (composite PK)/audit_log (500 rows, pagination + virtualization + JSON `details`)/files (BLOB)/page_views (no PK → rowid editing)/app_settings (TEXT PK)/marketing_campaigns (empty → Empty Table change)/order_summary VIEW. JSON columns declared lowercase `json` (popover works), CHECK/UNIQUE/defaults/indexes surface in copied DDL, smart-sort tiers covered (updated_at/created_at/last_login_at/*_id/quantity), nullable FKs + long text for the smart editors. Version-stamped via `PRAGMA user_version`; stale demo files auto-recreate on launch |
| Re-add demo DB button | ✅ | Settings → General → Demo; re-creates the connection (same app-data-dir file as startup) |
| Regenerate demo DB button | ✅ | Settings → General → Demo; confirm dialog, drops the live pool handle, wipes + re-seeds the demo file (clears any edits made against the demo) |
| Getting started / onboarding flow | ❌ | |
| Welcome tooltips / tour | ❌ | |

### AI Integration (Future Planning)
| Feature | Status | Details |
| :--- | :---: | :--- |
| AI assistant (BYOK) | 🔮 | **Planned for future.** Bring-Your-Own-Key model (user supplies their own API key — no paywall, no bundling). Intended use cases: natural-language → SQL generation, query explanations, schema summaries, error message suggestions. No design decided yet — deliberate before implementation (privacy: SQL/text only sent to user's chosen provider, key stored in OS keychain like DB passwords). |

---

## Related Documents

- [Project Roadmap](./ROADMAP.md) — source of truth for planned work (in-development, next-up, queue, shipped)
- [Security Policy](./SECURITY.md) — how to report a vulnerability **privately** (never in a public issue)
- [ADR 0002: Production CSP and webview capabilities](./docs/adr/0002-production-csp-and-webview-capabilities.md) — the packaged content security policy, every webview permission and why it is granted, and the development-mode gap
- [ADR 0003: Settings are validated by one table at the store, and unknown keys are refused](./docs/adr/0003-strict-settings-validation.md) — the one declared rule table that governs settings writes, imports and read-back, why an unknown key is refused rather than skipped, and which settings-file versions are therefore incompatible in each direction
- [Architectural Spec: v0.7.0 connection-screen revamp](./docs/superpowers/specs/2026-08-04-architectural-spec.md) — current in-flight work
- [Tauri 2.0 Documentation](https://tauri.app/develop/)
- [sqlx Documentation](https://docs.rs/sqlx)
- [Monaco Editor API](https://microsoft.github.io/monaco-editor/api/)
- [Project README](./README.md)
- [Feature Specification](./README.md#features)

---

*This file is read by AI coding agents (Claude, Cursor, Copilot, etc.) to understand project conventions and architecture before making changes. Keep it current as the project evolves.*