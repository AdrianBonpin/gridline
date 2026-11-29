# Landing page overhaul: a demonstration instead of a description

**Baseline:** `b67d181a46b04f3d483cb4b49355987e8f5f1413`   **Branch:** `feat/www-landing-overhaul` (from `prod`)   **Date:** 2026-11-28

## Problem Statement

The marketing site describes Gridline with screenshots that are two releases old and one redesign behind: the pixels show a purple accent that no longer exists, a `Powered by React Flow` watermark on a diagram the app no longer draws that way, a window geometry the app never opens at, and — in `home.png` — the maintainer's own machine, complete with folder names and a `/Users/adrianbonpin/…` path, on a public page.

Everything a visitor can do on the page is scrolling. The one interactive surface is a hero replica that is thinner than it looks: 23 of its controls do nothing, the object-type dropdown cannot switch types, `Run` returns the same five rows whatever you type, the table cells cannot be edited, Tools is a stub, and Home and Settings are unreachable. The download section presents six identical cards, so the visitor who wants one file has to read all six. The FAQ's two most consequential answers are wrong (MySQL is described as "in development" two releases after its full viewer shipped). Motion is a hidden-by-default page: content is `opacity: 0` until an anime.js v3 script loads, so a visitor whose script fails sees nothing, and one of the two animation libraries in `package.json` is dead weight that is never imported.

The page also cannot be updated without care: its most valuable assertions live in the desktop app's test suite, keyed to file paths in `www`, and they currently forbid `landing.js` from mentioning a macOS architecture at all.

## Solution

A landing page where the product demonstrates itself and every section answers one question.

The hero becomes a **Guided Tour** through a **Demo Replica** of the application: a scripted spine of stops — home, explorer, query editor, changes queue, schema visualizer, objects, tools — that the visitor can walk, with free clicking inside each stop. The screenshots disappear from the page entirely; the same replicas serve the hero, the feature showcase and a pinned scroll-driven timeline. Mobile gets the same replica in a compact layout rather than a picture.

Downloads become one emphasised **Build Offer** chosen from what the browser can honestly establish: a Windows visitor gets the installer directly, a Mac visitor gets Apple Silicon emphasised with an Intel escape hatch, a Linux visitor gets `.deb` emphasised with the other two packages beside it — and every alternative stays one click away.

The FAQ is rewritten and expanded so every claim is traceable to the README, the roadmap gets its own page rendered from `ROADMAP.md` itself, and the page is fully visible and readable with JavaScript disabled, animated only through CSS, with a single canvas particle field behind it.

## User Stories

1. As a developer who has never heard of Gridline, I want to understand what it is within one screen, so that I can decide whether to keep reading.
2. As a developer arriving from a search result, I want the page to render fully even if a script fails, so that a broken animation never costs me the content.
3. As a visitor, I want to walk a guided tour of the application's real screens, so that I can judge the interface before installing anything.
4. As a visitor, I want to click a table, open a tab, switch views and close tabs inside the replica, so that it behaves like software rather than a video.
5. As a visitor, I want to type a query and see a result that corresponds to it, so that the demo is credible.
6. As a visitor, I want to edit a cell and see the change staged in a changes queue, so that I understand how Gridline protects my data.
7. As a visitor, I want to see the schema visualizer as the app actually renders it, so that the diagram I am shown is the diagram I will get.
8. As a visitor who wants the shortest path to understanding, I want a scripted next stop at each moment, so that I never have to guess where to click.
9. As a visitor who prefers to explore, I want to ignore the script and click anything, so that the tour does not get in my way.
10. As a mobile visitor, I want the same demonstration in a compact layout, so that I am not shown a stale screenshot of a design the site no longer claims.
11. As a Windows visitor, I want the page to give me one obvious file to download, so that I do not have to choose between six.
12. As a Mac visitor on Apple Silicon, I want the `aarch64` build emphasised, so that I do not download the wrong architecture.
13. As a Mac visitor on an Intel Mac, I want a visible way to switch to the `x64` build without hunting, so that the emphasis does not trap me.
14. As a Linux visitor, I want the `.deb` emphasised with `.rpm` and AppImage beside it, so that the common case is one click and the others are still one click.
15. As a visitor whose platform I cannot determine, I want every build still reachable, so that the page never guesses wrong at me.
16. As a visitor with JavaScript disabled, I want every build offer visible with equal weight, so that I can still download.
17. As a visitor with `prefers-reduced-motion`, I want a static page with no animation loop and no scroll-driven scenes, so that the site does not make me ill.
18. As a keyboard or screen-reader user, I want every tour control, download link and FAQ item reachable and labelled, so that the demonstration is not mouse-only.
19. As a visitor scrolling the feature showcase, I want each feature explained in one pinned sequence with a caption, so that I learn what Gridline does without reading a feature table.
20. As a visitor comparing tools, I want the page's central claim stated once and proven by the emphasised feature, so that I can repeat the argument to my team.
21. As a visitor reading the FAQ, I want answers that match the shipped product — including that MySQL is fully supported and Redis is the connection-only one, so that I am not misled about what I am downloading.
22. As a visitor who doubts a claim, I want it traceable to the README, so that I can verify it.
23. As a visitor considering the project's future, I want a roadmap page that leads with what is being built next, so that the chronology does not bury the plan.
24. As a visitor on the roadmap page, I want to reach the shipped history when I care about it, so that both audiences are served.
25. As a maintainer, I want to edit `ROADMAP.md` and have the page follow with no other change, so that there is exactly one source of truth.
26. As a maintainer bumping a release, I want the landing page, the download links, the changelog and the roadmap heading to disagree loudly rather than silently, so that no release ships a mismatch.
27. As a maintainer adding a feature, I want to add a tour stop or a timeline step by adding data, so that the page does not need restructuring.
28. As a maintainer, I want a page value that is off the declared design scale to fail a test, so that the next redesign cannot drift silently.
29. As a maintainer, I want the site's content assertions to live with the site, so that a copy change is not blocked by the desktop app's test conventions.
30. As a returning visitor, I want my theme choice remembered, so that the page does not fight my preference.
31. As a visitor on a slow connection, I want text and layout immediately and the demonstration shortly after, so that the page never appears blank.
32. As a search engine, I want the FAQ text that is visible to match the structured data, and the section headings to be hierarchical, so that the page is indexed as it reads.
33. As a visitor sharing the page, I want the social preview to show the current brand, so that the shared card is not stale.
34. As a maintainer of the deploy, I want the site to build from the repository root and be verified in production before the redesign lands, so that a deploy failure is never confused with a design regression.

## Constraints & Non-Negotiables

- **Nothing may depend on JavaScript to be visible.** Every section's content, every download offer, every FAQ answer and every timeline step exists in the served HTML. No CSS rule may hide content in anticipation of a script: a reveal is applied to content that is already visible, so a failed script leaves a plain page rather than a blank one. Entrance animation is progressive enhancement only.
- **Performance budgets, measured against the current baseline** (82.6 KB gzip of first-party JavaScript in total, 43 KB of it server-rendered island markup on every viewport): first-party JavaScript on `/` before any interaction ≤ 90 KB gzip; any single lazily loaded panel ≤ 60 KB gzip and never loaded before its section nears the viewport; total first-party JavaScript for a visitor who walked the entire tour ≤ 200 KB gzip; no server-rendered island markup shipped to a viewport that will not hydrate it; LCP ≤ 2.0 s on a mid-range phone over 4G; CLS ≈ 0. A budget overrun is a defect, not a trade-off to note — **except for the one recorded amendment below, which is itself the only sanctioned overrun.**
  - **Amendment (2026-11-28): the schema-visualizer panel's ceiling is 65 KB gzip, and it is the same rule applied to a measured cost.** The 60 KB per-panel rule above stands for every other panel. One panel cannot meet it: the visualizer draws the demo schema with the libraries the application draws with (§ Decision, "Schema visualizer fidelity"), and `@xyflow/react` ships as one pre-bundled module that does not tree-shake — React Flow alone is ~60 KB gzip, and removing its `<Controls>` saves 55 B. With the panel's own shell, cards, crow's-foot edges and generated layout, the panel's graph measures **62,461 B under Node and 63,171 B under Bun** on `www/dist`, against **66,560 B (65 KB)**. Both engines are quoted because the suite holds the budget under both (Bun's zlib returns ~1% more on the same bytes). The amendment is **for this panel only**: the page's 90 KB, the whole-tour 200 KB, the "never loaded before its section nears the viewport" rule and the requirement that `dagre` stay out of the browser are all unchanged, and the panel still ships as two on-demand chunks. It was **approved by the user** after the integration measurement showed the overrun — it is a recorded decision, not a limit chosen by the agent that wrote the panel, and `hero/panels/visualizer/lazy-chunk.test.ts` plus `lib/panel-payload.test.ts` assert it under both engines, per chunk.
- **The replica contains no real user data and no captured pixels.** Demo content only, matching the app's own demo database. The `/Users/adrianbonpin/…` class of disclosure is closed by construction, not by cropping.
- **Support copy describes verified reality.** No "works on every distro" claim; Linux is one Ubuntu 22.04 x86_64 build repackaged three ways; issue #62 stays named as open.
- **Version statements stay where the release check reads them.** `www/src/pages/index.astro` and `www/public/landing.js` each keep a `const version = "…"`. No second hard-coded version may be introduced anywhere in `www`.
- **Both lockfiles move together.** Any new `www` dependency updates the workspace `bun.lock` and the standalone `www/bun.lock` with the Bun pinned in `.bun-version`, and passes the advisory gate.
- **No new remote origins and no new third-party script.** The existing analytics script is unchanged.
- **No headless-browser dependency in CI.** Browser verification runs during review, not as a gated job.
- **`ROADMAP.md` at the repository root remains the single source of the roadmap.** The page reads that file; it does not carry a copy.
- **The deploy migration lands and is verified before the redesign merges.** The site must be served from a build whose context includes the repository root before `/roadmap` depends on it.

## Boundaries

**In scope:** the landing page (`/`), a new `/roadmap` page, shared layout chrome (nav, footer, theme handling), the design-token system and its test, the site's own test suite and the re-homing of site assertions, removal of the retired screenshots from `www`, and the prerequisite deploy-context migration.

**Out of scope:** the README's `/screenshots/` gallery stays as it is; `/changelog` and `/404` receive only token and typography compliance, no redesign; the user-documentation site the roadmap still lists as planned; social proof, star counts, testimonials, i18n; an automated check that every advertised release asset exists; any change inside `desktop/` beyond moving two test files' assertions.

## Implementation Decisions

**Page shape.** One scroll: nav → hero with the Guided Tour → emphasised Build Offer with alternatives → the anchor feature with its supporting detail → the pinned feature timeline → open-source block → FAQ → footer. The existing section anchors (`#features`, `#download`, `#faq`) keep working without JavaScript.

**Guided Tour.** One React island owns the demo. A stop is data: an id, a caption, and which panel it shows. Stops: Home/connections, Explorer (tree + grid), Query editor (typing, run, result), Changes queue (edit a cell, see it staged, see the commit affordance), Schema visualizer, Objects (with a working type switch), Tools. The island keeps local state only — no shared store — and fixes the specific defects that make the current replica untrustworthy: `Run` must reflect the query it was given (a canned query maps to a canned result; anything else produces a visible "not in this demo" outcome rather than a lie), the object-type control must switch types, selection state must be per tab, cells must be editable in the way the page claims, and the popover must reposition when the grid scrolls. Panels that carry weight (the visualizer) load on first display, not with the hero.

**Schema visualizer fidelity.** The visualizer panel uses the same libraries the application uses (`@xyflow/react` with `dagre` layout) over demo schema data, so the visitor sees the software's actual rendering rather than an approximation. It is imported lazily and never blocks the hero.

**Feature timeline.** A pinned, scroll-driven sequence in which each step shows a replica panel with a one-line caption. The panels are static HTML in the served page; the pinning and sequencing are CSS plus a small vanilla script, so the section degrades to a readable stack of captioned panels when motion is unavailable or unwanted. The query editor / virtualized grid / changes-queue story is the anchor of this section, and "no paywall, no limits" is stated once as the section's argument with that story as its evidence.

**Build Offers.** A pure resolver maps what the browser can establish plus an optional visitor choice to exactly one emphasised Build Offer and an ordered list of alternatives. Windows: direct installer. macOS: `aarch64` emphasised, `x64` one control away, both always presented as the two architectures that exist. Linux: `.deb` emphasised, `.rpm` and AppImage beside it. Mobile and unknown: no emphasis, every offer visible, with the releases page as the honest destination. With JavaScript disabled the same section renders all offers with equal weight, and the no-JS path is the *default* markup, not a special case.

**Motion.** Entrance choreography, scroll reveals and the pinned timeline are CSS-driven with an IntersectionObserver trigger; the vendored anime.js v3 script and the dead `animejs` v4 dependency are both removed, which also removes the failure mode where content is hidden before a library loads. Hover micro-interactions stay as CSS transitions. The rule that makes this safe is stated once and applies to every animated element: the base state is the visible state, and animation only ever transitions something already on screen.

**Social preview and metadata.** The social preview image is generated at build time from hard-coded literals, so its tagline, the layout's default description and the structured-data descriptions are changed together with the page's own copy; none of them may disagree with what the page says.

**Background Field.** A single canvas of ~40–60 drifting particles with subtle pointer influence, device-pixel-ratio capped at 2, paused when off-screen or when the tab is hidden, one static frame under reduced motion. **It carries no connecting lines** — the field is a quiet particle surface, not a node graph (revised after maintainer review: the joined-points look read as a diagram). It is decoration: it carries no information, never sits behind body text as a glow, and its own script failure leaves the page untouched.

**Design system.** `www/DESIGN.md` declares the eight sections the impeccable methodology expects (overview, colour, typography, layout, elevation and depth, shapes, components, do's and don'ts) and fixes the Declared Scale: a type scale, a spacing scale, a radius set, the colour tokens and a motion duration set. Every page value comes from that scale; a test fails on an off-scale value. The catalog's findings become acceptance items: no identical card grids, no tiny numbered section labels where numbering carries no order, no glass-everywhere, no badge-above-headline plus oversized headline pairing, no em-dash overuse, no content stuck waiting to appear.

**Roadmap.** A pure parser turns `ROADMAP.md` into ordered status groups — In development, Next up, In the queue, Planned, then an archive of shipped releases newest-first. It tolerates the file's real shape: a versionless `Shipped — earlier releases (pre-0.7.0)` heading, non-monotonic release order, one italic parenthetical in a heading, and four dead `#-next-up-080` anchors that the work repairs in the file itself. The page states that it mirrors the repository file and links to it.

**Copy.** `faqItems` grows to roughly ten grouped items across product, support and project, each answer consistent with the README and AGENTS.md; the FAQ structured data is generated from the same list, so a visible answer and a crawled answer cannot disagree. The footer line becomes `Steeped in tea.` and the support link's glyph becomes 🍵.

**Test ownership.** Assertions about site content are written in `www` and run by the required checks job; the desktop suite keeps what it is genuinely about (release-version extraction from the two files, and the README/AGENTS claims), and the landing-page assertions inside it are removed rather than rewritten around the new page. The guard that forbids the site from naming an architecture is replaced by the rule that actually holds now: the site may emphasise a build but must present every architecture and every package.

## Testing Decisions

The seven approved seams:

| Seam | Catches | Misses |
| --- | --- | --- |
| **Data contracts** (`downloads`, `tour`, `timeline`, `faq`, `changelog` as pure tables) | Stale claims, asset names disagreeing with the release version, a stop with no panel or caption, ordering drift | Whether any page renders them |
| **Built-HTML contract** (parse the built pages) | Content that only exists after JavaScript, missing sections, heading hierarchy, structured data present, a retired accent hex, advertised filenames, no-JS download parity | Interactivity, visual quality |
| **`resolveBuildOffer`** | Wrong emphasis, guessing an architecture or package, mobile and unknown fallbacks, filename and extension mistakes | Whether the release asset exists |
| **Tour island behaviour** (component-level) | Dead controls, `Run` ignoring the query, stop navigation, per-tab selection isolation, a staged edit reaching the changes queue | Fidelity to the real app; anything visual |
| **Roadmap parser** | The versionless heading dropped, non-monotonic order, dead anchors, heading-level placement | Whether the page looks right |
| **Design-scale test** | Off-scale type, spacing and radius; the catalog's "outside the design system" class | Whether the chosen scale is good |
| **Browser flows** (agent-run during review) | Hydration failures, console errors, layout collapse, scroll jank, the no-JS render, download emphasis per user agent | Real Safari and Firefox unless multi-engine; nothing gated in CI |

**What makes a good test here:** expected values are independent of the implementation — the download table's assertions read release asset names from the release facts, not from the resolver's own output; the built-HTML checks assert page content, not component internals; the island is driven through user-visible affordances. No test asserts a private helper's shape.

**Prior art:** `desktop/src/lib/version.test.ts` (one test per statement, with a message naming the disagreeing file) and `desktop/src/lib/versionStatements.ts` (pure extractors reused with doctored input to prove the check cannot go vacuous) are the model for the design-scale test and the download assertions. `www/src/data/faq.test.ts` shows the small data-invariant style the new data contracts follow.

**E2E: OPTED-IN.** Critical flows: the page renders all content with JavaScript disabled; the Guided Tour's stops are all reachable and each panel renders; the primary build offer changes with the emulated user agent and the Intel switch works; `/roadmap` renders future sections first with the shipped archive below; the console is clean on every page. These run against a preview build during review, not as a gated CI job.

## Migration & Rollback

Two changes land in order, on separate branches, each with its own pull request.

1. **Deploy context.** The site is currently configured to build from `www/` while that configuration has not been exercised: the live artifact predates it. The first change makes a root build work — a root Railpack configuration that installs the workspace, builds the website and serves its static output, with the deploy documentation, the advisory table's deployed-graph row and the lockfile check's rationale corrected to match. It ships with a one-command way to verify production, and production is verified before step 2 merges. Rollback is restoring the previous build path.
2. **The redesign.** After the context is proven, `/roadmap` reads `ROADMAP.md` directly from the root, with no copy and no fetch.

The redesign itself migrates nothing: the site has no persistence, no schema and no user data. Rollback is reverting the merge. Two partial-failure paths are pre-decided: if island performance misses budget, the hero falls back to a static replica panel with the timeline and download sections untouched; if the visualizer dependency proves too heavy, that one panel falls back to a static diagram with the rest of the tour unchanged.

Retired screenshot assets are deleted from `www` — every file under the site's screenshot assets and the unreferenced 234 KB passthrough image in `public/` — while the repository's `screenshots/` directory is untouched so the README keeps working.

**Work split.** The redesign is four independently reviewable pieces: the design system and page structure (static, no island), the tour island, the roadmap page and its parser, and motion plus the background field. Only the roadmap piece depends on the deploy-context change, and the island can land after the static page without any of the other three waiting on it.

## Docs & Communication

- **`AGENTS.md`** — the website section must describe the new reality: root build context, the `www` test suite's presence in the required checks, `DESIGN.md` as the design authority, the roadmap page's source, and the retired screenshots. The version-surface list is unchanged and must remain accurate.
- **`docs/security/dependency-exceptions.md`** — the row describing the deployed graph follows whatever the deploy context becomes.
- **`ROADMAP.md`** — the "Website & Docs" item records this work; the four dead anchors are repaired. No shipped-release entry appears until a release exists.
- **`www/DESIGN.md`** — new, and the consumer of every later visual change on the site.
- **`ROADMAP.md` consumers** — the footer link moves from GitHub to `/roadmap`, with the GitHub file linked from that page.
- **`README.md`** — unchanged by this work.
- **`changelog.ts`** — an entry is written at release time, not by this change.

## Domain Model

`GLOSSARY.md` gains: **Demo Replica**, **Guided Tour**, **Tour Stop**, **Build Offer**, **Detected Build**, **Background Field**, **Declared Scale**, **Version Statement**, **Site Build Context**. Each carries its `_Avoid_` line; the glossary stays vocabulary only, with no implementation detail.

Two ambiguities resolved and recorded: "screenshot" was used for both a captured image and the site's live demonstration — captures are now confined to the README and social preview, and the site's surface is a **Demo Replica**; "demo" was used for both the application's seeded database and the site's showcase — the former is the **Demo Database**, the latter the **Demo Replica**.

ADRs:

- **0004 — Showcase surfaces are live replicas, not screenshots.** Hard to reverse once the pixels are retired and the replica becomes a product surface; surprising to a reader who expects images; a real trade-off between fidelity risk and permanent staleness.
- **0005 — The site declares its design scale and a test enforces it.** Hard to reverse (it constrains every future page), surprising (why should a marketing page fail a test for a 13px label?), and a genuine trade-off between rigidity and drift.
- **0006 — Build the site from the repository root.** Hard to reverse (it changes the deploy topology), surprising (why does the root carry a build config when the app lives in `www`?), and a real trade-off between build-context parity and image size and inference risk.

## Open Questions

- **Are the advertised release assets actually there?** Nothing in this work verifies a 404 on a GitHub asset. Owner: maintainer. Resolved by the first broken link, or by an optional fetch-based check added later.
- **Which static-serving mechanism the root build needs** (a configured static server versus Railpack's static-file provider) is decided during the deploy-context change, not here — it depends on what the platform accepts, and it is verified in production before the redesign merges.
- **The Background Field's light-theme treatment** is settled during implementation against the Declared Scale's contrast rules; the option space is a lighter, sparser field or none at all.
- **How the shipped archive behaves as `ROADMAP.md` grows** (collapsed per major version, or a separate page) is deferred until the archive exceeds roughly three screens of scroll.
- **Whether `/changelog` and `/roadmap` should eventually cross-link at release boundaries** is deferred until both pages exist and a release has shipped through them.
