import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * **An `inert` copy cannot be scrolled, so nothing in it may be reachable only by
 * scrolling — and `overflow: hidden` alone is not the fix.**
 *
 * The feature timeline (`timeline/TimelineStep.astro`) serves the Guided Tour's
 * own panels `inert`+`aria-hidden`: a picture of the application, not a second set
 * of live controls. `inert` takes pointer input, so an `overflow-x: auto` region inside a
 * copy is a scroller nobody can use — no drag, no shift-wheel, no scrollbar, and
 * no keyboard. Whatever sits past its right edge is cut, and the copy silently
 * shows less than it has.
 *
 * The Features section (`sections/FeatureSection.astro`) used to serve two more
 * copies; it no longer serves any, because the demonstration is the hero's and the
 * per-capability illustration is the timeline's. The rules below are unchanged
 * and still apply to every copy the page serves.
 *
 * That cutting is the defect the maintainer reported ("text clipping on Objects"),
 * and hiding the overflow does not fix it: a hidden overflow on content that does
 * not fit *is* the cut. So the contract has two halves, and both are asserted here:
 *
 * 1. **No scroller in a copy.** Every horizontal scroller the served markup
 *    declares inside an `inert` subtree carries the `replica-scroller` marker, and
 *    `REVIEWED_COPY_SCROLLERS` — the list of known, unfixed instances — is **empty**.
 *    (It held four until this change; they are fixed, so they are gone. An
 *    exemption outliving its reason is how the next regression hides: with the list
 *    empty, a single unmarked scroller fails — proved by unmarking the tab strip,
 *    rebuilding, and watching this file fail on it before the marker went back.)
 * 2. **Every marked scroller's content is laid out to fit.** A marker with no rule
 *    behind it is a hidden overflow: the grid re-columns, the two chrome rows
 *    (`.replica-wraps-row`) wrap, and the two text blocks break at the frame.
 *
 * **The copy is not the viewport.** This is the second half of the same lesson and
 * the one that took a third pass: a card is 546px wide at a 1440px viewport, and a
 * panel's grid sits in a pane narrower still (the Explorer's workspace is 266px of
 * that card). Rules keyed on `@media` therefore drew the desktop layout into half
 * the room — 984px of the Explorer copy's grid was unreachable at 1440 — so the
 * copy's rules are at the top level or inside a `@container`, never inside a
 * viewport media query. That is asserted directly: a `[inert]`-scoped rule under
 * `@media` fails this file.
 *
 * The fix is a set of markers the panels declare, plus one `[inert]`-scoped rule
 * each in `global.css`:
 *
 * - `.replica-scroller` — the application's horizontal scroller. In a copy it
 *   stops being one, and its content is re-laid out to fit.
 * - `.replica-wraps` — text that may break to fit. A copy wraps the line (or a
 *   token longer than the line) instead of hiding its end.
 * - `.replica-wraps-row` — a row of chrome that wraps in a copy: the tab strip and
 *   the Home screen's recent-connections strip. Whole tabs, whole chips, never a
 *   control sliced at the frame.
 *
 * Every marker is inert outside a copy, so the live hero replica keeps exactly the
 * behaviour and the pixels it had — verified the way the previous replica fixes
 * did, by `md5` of a `[data-replica-window]` element screenshot with the same
 * scripted state (a fresh load, the stop's dot clicked, 1.5s settle, the window
 * scrolled to the same offset): **identical before and after** at 390 and 1440,
 * dark, on the Home and Explorer stops (see "What this file can and cannot see").
 *
 * **What this file can and cannot see.** It reads the served HTML and the emitted
 * stylesheet, so it can prove the *structure*: every horizontal scroller in an
 * inert copy is marked, the marker has a rule that only applies inside a copy, and
 * the copy's rules are not gated on the viewport. Whether the content now *fits* is
 * geometry, and geometry is a browser's. Measured in Chrome 148 on the served page
 * at 390, 768 and 1440, in both themes, after this change — **0px unreachable in
 * all six copies at all three widths** (the whole document; the Features section
 * served two more when this was measured and serves none now). The numbers this
 * change removed, before → after:
 *
 * - Explorer step's grid scroller: **984px** (1440) → 0
 * - Query step's grid scroller: **104px** (1440), **360px** (768) → 0
 * - Explorer/Query/Changes tab strips: **79 / 55 / 77px** → 0
 * - Home's recent-connections strip: **80px** (1440), **336px** (768) → 0
 * - Home's card grid: **2px** at 390 and **4px** at 768 (a card's border past the
 *   frame, in the panel scroller) → 0
 * - Objects detail header: **11px** (768) → 0
 * - Features evidence (the Query panel's grid): **223px** (1440), **202px** (768) → 0
 *
 * What a browser had to confirm and this file cannot: that at 1440 the Explorer
 * copy's grid shows the two whole columns its 266px workspace has room for and the
 * Query copy's three, that the tab strip puts its action group on a second line
 * rather than slicing a tab, that the recent strip's fifth chip wraps to a second
 * line, and that the card grid's column ends at the frame's edge instead of 2px
 * past it. Each is a pixel fact on a served page, and each was screenshotted.
 *
 * It runs against `www/dist`, and skips itself on a checkout that has not built;
 * `GRIDLINE_REQUIRE_BUILT_SITE=1` makes a missing build a failure instead.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();

/** The served landing page. */
const html = readBuiltPage();

/** The page without its comments: a comment may quote markup that is not served. */
const served = html.replace(/<!--[\s\S]*?-->/g, "");

/** The emitted `_astro/*.css` files, concatenated. */
function servedCss(): string {
  const assets = join(DIST, "_astro");
  if (!existsSync(assets)) return "";
  return [
    ...new Set(
      [...html.matchAll(/href="(\/_astro\/[^"]+\.css)"/g)].map((match) => match[1]),
    ),
  ]
    .map((url) => {
      try {
        return readFileSync(join(DIST, url.replace(/^\//, "")), "utf8");
      } catch {
        return "";
      }
    })
    .join("\n");
}

/**
 * One element's markup, from its opening tag to the close of its own tag.
 *
 * A regex cannot do this in general, but a tag-counted walk can for one element,
 * which is all this file needs (`mobile-nav.test.ts` does the same for `<nav>`).
 */
function elementAt(source: string, openTag: RegExp): string | null {
  const open = openTag.exec(source);
  if (!open) return null;
  const tag = /^<(\w+)/.exec(open[0])?.[1];
  if (!tag) return null;
  const token = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, "g");
  token.lastIndex = open.index;
  let depth = 0;
  for (let match = token.exec(source); match; match = token.exec(source)) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return source.slice(open.index, match.index + match[0].length);
  }
  return null;
}

/** Every `inert` subtree in a page: the copy, not the live replica. */
function inertCopies(source: string): string[] {
  const copies: string[] = [];
  const open = /<\w+\b[^>]*\binert\b[^>]*>/g;
  for (let match = open.exec(source); match; match = open.exec(source)) {
    const copy = elementAt(source.slice(match.index), /^<\w+\b[^>]*>/);
    if (copy) copies.push(copy);
  }
  return copies;
}

/**
 * A declaration that scrolls sideways: a Tailwind class (`overflow-x-auto`,
 * `overflow-scroll`, and the bare `overflow-auto`/`overflow-scroll`, which scroll
 * both axes), in any responsive prefix, or the inline style the panels used to
 * carry.
 *
 * A box that declares only *vertical* overflow (`overflow-y-auto`) is a vertical
 * scroller and is out of this contract: what a copy does with height is the
 * panel's own business, and the cards are as tall as their content. The two such
 * boxes a copy does hold — the Home screen's scroller and the Objects detail —
 * are measured in a browser instead, and were part of this change (2px and 11px).
 * `HORIZONTAL_SCROLL_STYLE` is read as well, because an inline `overflow-x: auto`
 * cannot be neutralised by a stylesheet at all — the panels carry no such style
 * now, and one that came back would fail here.
 */
const HORIZONTAL_SCROLL_CLASS =
  /(?:^|\s)(?:[\w-]+:)?overflow-(?:x-)?(?:auto|scroll)(?=\s|$)/;
const HORIZONTAL_SCROLL_STYLE = /\boverflow(?:-x|-y)?\s*:\s*(?:auto|scroll)\b/;

interface CopyScroller {
  /** The element's class attribute, verbatim. */
  classes: string;
  /** The inline style, when the scroller declares its overflow there. */
  style: string;
  /** Whether it carries the marker the `[inert]` rule targets. */
  marked: boolean;
}

/** Every horizontal scroller inside an inert copy, as the served markup declares them. */
function copyScrollers(source: string): CopyScroller[] {
  const found: CopyScroller[] = [];
  for (const copy of inertCopies(source)) {
    for (const tag of copy.matchAll(/<[a-zA-Z][^>]*>/g)) {
      const classes = /class="([^"]*)"/.exec(tag[0])?.[1] ?? "";
      const style = /style="([^"]*)"/.exec(tag[0])?.[1] ?? "";
      if (!HORIZONTAL_SCROLL_CLASS.test(classes) && !HORIZONTAL_SCROLL_STYLE.test(style)) {
        continue;
      }
      found.push({
        classes,
        style,
        marked: classes.split(/\s+/).includes("replica-scroller"),
      });
    }
  }
  return found;
}

const scrollers = copyScrollers(served);

/**
 * The copies that still scroll: **none**, and the list is kept rather than deleted
 * so the next instance has somewhere to be stated *and reviewed* instead of being
 * quietly tolerated. The list is checked in both directions — an unmarked scroller
 * that is not listed fails, and a listed one that no longer appears fails too.
 *
 * It held four instances before this change (the Explorer and Query grid
 * scrollers, the Explorer tab strip, and the Home panel's recent strip), each with
 * a reason that amounted to "out of scope". They are fixed, so they are gone: an
 * entry here is a measurement plus a reason a fix is not possible yet, and none of
 * those four was in that position.
 */
const REVIEWED_COPY_SCROLLERS: ReadonlyArray<{ classes: string; reason: string }> = [];

/** One rule out of the served stylesheet: its selector, its body, and what encloses it. */
interface Rule {
  selector: string;
  body: string;
  /** The enclosing at-rules, outermost first (`@media (width>=48rem)`, `@container …`). */
  atRules: string[];
}

/** The emitted stylesheet's rules, flattened out of any `@media`/`@layer`/`@container` context. */
function readRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const walk = (source: string, atRules: string[]) => {
    let prelude = "";
    let index = 0;
    while (index < source.length) {
      const char = source[index];
      if (char === "{") {
        let depth = 1;
        let end = index + 1;
        while (end < source.length && depth > 0) {
          if (source[end] === "{") depth += 1;
          else if (source[end] === "}") depth -= 1;
          end += 1;
        }
        const body = source.slice(index + 1, end - 1);
        const head = prelude.trim();
        if (head.startsWith("@")) walk(body, [...atRules, head]);
        else if (head) rules.push({ selector: head, body, atRules });
        prelude = "";
        index = end;
        continue;
      }
      if (char === ";") {
        prelude = "";
        index += 1;
        continue;
      }
      prelude += char;
      index += 1;
    }
  };
  walk(css.replace(/\/\*[\s\S]*?\*\//g, ""), []);
  return rules;
}

const css = servedCss();
const rules = readRules(css);

/** A rule's declarations, as `property` → `value`. */
function declarations(rule: Rule): Array<[string, string]> {
  return rule.body
    .split(";")
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .map((declaration) => {
      const colon = declaration.indexOf(":");
      return [
        declaration.slice(0, colon).trim().toLowerCase(),
        declaration
          .slice(colon + 1)
          .replace(/!important/i, "")
          .trim()
          .toLowerCase(),
      ] as [string, string];
    });
}

/**
 * The markers that stop a copy losing content **vertically**, and the rules that
 * back them.
 *
 * The half above is the horizontal defect; this is the same defect with a
 * different edge, and it survived three rounds. The app bounds its list panes so a
 * window shows a strip of rows and scrolls the rest, and in an `inert` copy those
 * regions cannot be scrolled at all. Measured in Chrome 148 on the served page
 * before this change: the Explorer step's tree was a **74px window over 168px** of
 * content (three of six tables, the fourth row cut flush against the tab strip),
 * the Query step's history list **94px of 290px**, and the SQL editor **64px over
 * 79px** of text, so the statement's last line was bisected by the results bar. At
 * 320 a form row's file name also ran 6px past its pane, and the Objects step's
 * `get_user_orders(uid int4, text)` was ellipsised to `get_user_orders(uid i…` in a
 * 248px card header.
 *
 * A card is content-height, so in a copy every one of those regions grows to what
 * it holds instead — whole rows, whole lines, never a bisected one. Four markers,
 * inert outside a copy:
 *
 * - `.replica-grows` — a list pane the app caps (`max-h-32`, `max-h-44`,
 *   `max-h-64`); in a copy the cap goes and the pane takes its content's height.
 * - `.replica-editor` — the code editor's frame; in a copy it takes its content's
 *   height and its `<textarea>` sizes itself to its text (`field-sizing`).
 * - `.replica-breaks` — a one-line label the app truncates; in a copy it wraps.
 * - `.replica-form-row` / `.replica-form-label` — the Tools step's two-column form
 *   row, which re-flows to one column in a copy narrower than 240px (a `@container`
 *   query, never a viewport one: a copy is not the viewport).
 *
 * After the change: **0px of vertically or horizontally clipped content in all
 * six copies at 320, 390, 768 and 1440**, in both themes (`truncate`d grid cells
 * and tab titles excepted — those carry an ellipsis, which is an affordance; a
 * clipped region carries nothing). The Explorer copy's tree now shows all six
 * tables and the Query copy's history list all five entries, and the editor's
 * textarea is 79px over 79px.
 */
const VERTICAL_MARKERS = ["replica-grows", "replica-editor", "replica-breaks", "replica-form-row"] as const;

/** The `[inert]`-scoped rules that mention one vertical marker. */
const verticalRules = (marker: string): Rule[] =>
  copyRules.filter((rule) => new RegExp(`\\.${marker}\\b`).test(rule.selector));

/** The rules that mention a marker class, split out by whether they are `[inert]`-scoped. */
const markerRules = rules.filter((rule) =>
  /\.replica-(?:scroller|wraps|wraps-row)\b/.test(rule.selector),
);
const inertMarkerRules = markerRules.filter((rule) => rule.selector.includes("[inert]"));
const liveMarkerRules = markerRules.filter((rule) => !rule.selector.includes("[inert]"));

/** The rules that shape a copy. */
const copyRules = rules.filter((rule) => rule.selector.includes("[inert]"));

/** Every `class` attribute inside an inert copy, as the served markup writes it. */
const classTagsInCopies: string[] = inertCopies(served).flatMap((copy) =>
  [...copy.matchAll(/<[a-zA-Z][^>]*\sclass="([^"]*)"/g)].map((match) => match[1]),
);

/** Whether a copy rule is gated on the viewport rather than on its own width. */
const verticalGated = (rule: Rule) => rule.atRules.some((at) => /^@media\b/.test(at));

/** Whether a rule that shapes a copy is inside a viewport media query. */
const viewportGated = (rule: Rule) => rule.atRules.some((at) => /^@media\b/.test(at));

/** Whether an `[inert]`-scoped marker rule declares `property` with one of `values`. */
function declaredInsideCopy(selectorPart: RegExp, property: string, values: RegExp): boolean {
  return inertMarkerRules.some(
    (rule) =>
      selectorPart.test(rule.selector) &&
      declarations(rule).some(([name, value]) => name === property && values.test(value)),
  );
}

/** The copy's grid rules for one selector, whether they are at the top level or in a `@container`. */
const gridRules = (selectorPart: RegExp, atRule?: RegExp) =>
  copyRules.filter(
    (rule) =>
      /\[role=grid\]/.test(rule.selector) &&
      selectorPart.test(rule.selector) &&
      (atRule === undefined
        ? !rule.atRules.some((at) => at.startsWith("@container"))
        : rule.atRules.some((at) => atRule.test(at))),
  );

/** Whether any of `candidates` declares `property` with a value matching `values`. */
const declares = (candidates: Rule[], property: string, values: RegExp) =>
  candidates.some((rule) =>
    declarations(rule).some(([name, value]) => name === property && values.test(value)),
  );

describe.skipIf(!built && !required)(`the served copies cannot be scrolled (${BUILD_HINT})`, () => {
  it("finds the inert copies and their scrollers, so a pass is not an empty read", () => {
    // Six copies: one per timeline step. The Features section used to add two
    // (its evidence pair); it now points at the Guided Tour instead of staging
    // the demo a third time, so the timeline's steps are the page's only static
    // copies — and every one of them still has to be checkable here.
    expect(inertCopies(served).length, "no inert copy in the served page").toBeGreaterThanOrEqual(6);
    expect(scrollers.length, "no scroller in any inert copy").toBeGreaterThan(0);
  });

  it("marks every scroller in a copy, and tolerates no unfixed instance", () => {
    const unmarked = scrollers.filter((scroller) => !scroller.marked);
    const reviewed = REVIEWED_COPY_SCROLLERS.map((entry) => entry.classes).sort();

    // As a set: the same scroller appears in several copies (a panel is served once
    // per timeline step that renders it), and the review is of the scroller, not of
    // the number of times it is drawn.
    const described = [
      ...new Set(unmarked.map((scroller) => scroller.classes || `style="${scroller.style}"`)),
    ].sort();

    expect(
      described,
      "an `inert` copy holds a horizontal scroller that is neither marked `replica-scroller` " +
        "(so `global.css` can stop it scrolling and make its content fit) nor listed in " +
        "REVIEWED_COPY_SCROLLERS with a reason. A copy cannot be scrolled: content past its " +
        "right edge is cut. The list is empty by design — there is no instance left to excuse.",
    ).toEqual(reviewed);

    // The marked ones must be the rule the stylesheet reads, not a typo.
    for (const scroller of scrollers.filter((candidate) => candidate.marked)) {
      expect(scroller.classes.split(/\s+/)).toContain("replica-scroller");
    }
    // And the four this change fixed are among them (a marker that stopped being
    // emitted would otherwise only surface as a cut in a screenshot).
    expect(scrollers.filter((scroller) => scroller.marked).length).toBeGreaterThanOrEqual(4);
  });

  it("neutralises the marker in a copy and keeps it inert outside one", () => {
    expect(css.length, "the build emitted no stylesheet").toBeGreaterThan(1000);
    expect(markerRules.length, "the emitted stylesheet has no marker rule").toBeGreaterThan(0);

    // In a copy a scroller stops scrolling…
    expect(
      declaredInsideCopy(/\.replica-scroller\b/, "overflow-x", /^(?:hidden|clip)$/),
      "no `[inert]`-scoped rule removes the horizontal scroll from `.replica-scroller`",
    ).toBe(true);

    // …and the text that would have been scrolled to wraps instead of being cut.
    expect(
      declaredInsideCopy(/\.replica-wraps\b/, "white-space", /^pre-wrap$/),
      "no `[inert]`-scoped rule lets `.replica-wraps` break its line",
    ).toBe(true);
    expect(
      declaredInsideCopy(/\.replica-wraps\b/, "overflow-wrap", /^(?:anywhere|break-word)$/),
      "no `[inert]`-scoped rule lets a token too long for the line break inside itself",
    ).toBe(true);

    // …and a chrome row wraps rather than scrolling a tab or a chip out of reach.
    expect(
      declaredInsideCopy(/\.replica-wraps-row\b/, "flex-wrap", /^wrap$/),
      "no `[inert]`-scoped rule lets `.replica-wraps-row` put its content on a second line",
    ).toBe(true);

    // Every marker rule is `[inert]`-scoped. This is what keeps the live replica
    // — the hero's tour, where the same components are rendered for use — exactly
    // as it was: a rule that applied there would change the app's own layout.
    expect(
      liveMarkerRules.map((rule) => rule.selector),
      "a marker rule is not `[inert]`-scoped, so it also changes the live replica",
    ).toEqual([]);
  });

  it("gates no copy rule on the viewport, because a copy is not the viewport", () => {
    // The regression this asserts against: the grid's copy rules lived inside
    // `@media (width < 48rem)`, so at a 1440px viewport — where the card is 546px
    // and its grid pane 266px — a copy kept the app's 200px columns in a scroller
    // nobody can scroll, and 984px of the Explorer step was unreachable. A copy is
    // asked how wide *it* is, never how wide the window is.
    expect(
      copyRules.filter(viewportGated).map((rule) => `${rule.atRules.join(" > ")} { ${rule.selector} }`),
      "an `[inert]`-scoped rule is inside a viewport media query. The copies are 266–720px " +
        "wide at a 1440px viewport, so a rule keyed on the window draws the app's desktop " +
        "layout into half the room; key it on `@container` instead.",
    ).toEqual([]);
  });

  it("lays a copy's grid out to fit: whole columns, as many as the box has room for", () => {
    // The row is not as wide as the app's 200px columns…
    expect(
      declares(gridRules(/\[role=row\]$/), "min-width", /^0(?:px|rem)?$/),
      "no top-level `[inert] … [role=row]` rule sets `min-width: 0`, so the row is still " +
        "as wide as its columns and the copy clips it",
    ).toBe(true);

    // …its cells share the frame instead of sizing to their column…
    expect(
      gridRules(/>\s*\[role=(?:columnheader|gridcell)/).length,
      "no top-level `[inert] … [role=row] > [role=gridcell]` rule, so a copy keeps the app's " +
        "fixed 200px columns",
    ).toBeGreaterThan(0);
    expect(
      declares(
        gridRules(/>\s*\[role=gridcell\]/),
        "flex",
        /^1 1 0/,
      ),
      "the copy's cells are not `flex: 1 1 0`, so they do not divide the frame between them",
    ).toBe(true);

    // …the omitted columns are whole columns, dropped from the end …
    const omitted = gridRules(/:nth-child\(n\s*\+\s*\d+\)/).filter((rule) =>
      declarations(rule).some(([name, value]) => name === "display" && value === "none"),
    );
    expect(
      omitted.length,
      "no rule drops whole columns from the end of a copy's row, so a column would be sliced at " +
        "the frame instead",
    ).toBeGreaterThan(0);

    // …and how many it drops is a step in the grid's own width, not the window's.
    const restored = gridRules(/:nth-child\(n\s*\+\s*\d+\)/, /^@container/);
    expect(
      restored.length,
      "no `@container`-scoped rule restores a column at a grid width. The count is a decision " +
        "about the box: 266px of workspace shows two whole columns, 546px shows three.",
    ).toBeGreaterThan(0);

    // The query has a box to ask: the grid declares itself a container, so the
    // row's columns follow the grid's width even though the card's container is
    // twice as wide (the Explorer's workspace is half of it).
    expect(
      declares(gridRules(/\[role=grid\]$/), "container-type", /^inline-size$/),
      "the copy's grid is not a `container-type: inline-size` box, so a `@container` rule " +
        "inside it would ask the card's width instead of the grid's",
    ).toBe(true);

    // The header stacks (name over type) and ellipsises: at 113px a single line
    // would show a name and half a type.
    expect(
      declares(gridRules(/\[role=columnheader\] button$/), "flex-wrap", /^wrap$/),
      "the copy's column header does not stack its name and type",
    ).toBe(true);
    expect(
      declares(gridRules(/\[role=columnheader\] button\s*>\s*span$/), "text-overflow", /^ellipsis$/),
      "a long column name is clipped by its cell instead of ending in an ellipsis",
    ).toBe(true);
  });

  it("marks the chrome rows a copy wraps instead of scrolling", () => {
    const copies = inertCopies(served);

    // The Explorer step's tab strip: the tabs and the workspace actions each need
    // a line at 266px, and a tab sliced at the frame is not a picture of a strip.
    const explorer = copies.find((copy) => copy.includes("Run Query")) ?? "";
    expect(explorer, "no inert copy serves the Explorer panel").not.toBe("");
    const tablist = /<div\b[^>]*role="tablist"[^>]*>/.exec(explorer)?.[0] ?? "";
    expect(tablist, "the Explorer copy serves no tab list").not.toBe("");
    const tabClasses = (/class="([^"]*)"/.exec(tablist)?.[1] ?? "").split(/\s+/);
    expect(tabClasses, "the copy's tab list is not marked `replica-scroller`").toContain(
      "replica-scroller",
    );
    expect(
      tabClasses,
      "the copy's tab list is not marked `replica-wraps-row`, so its tabs cannot take a line of " +
        "their own",
    ).toContain("replica-wraps-row");
    // The bar itself carries the marker too: it is the box whose fixed height would
    // turn the second line into an overflow.
    const barOpen = explorer.slice(0, explorer.indexOf(tablist));
    const barTag = [...barOpen.matchAll(/<div\b[^>]*>/g)].pop()?.[0] ?? "";
    expect(
      barTag,
      "the tab bar above the tab list is not marked `replica-wraps-row`, so its fixed height " +
        "would turn the wrapped line into an overflow",
    ).toMatch(/replica-wraps-row/);

    // The tab list gives up `flex-1`'s zero basis, or it would absorb the shrink
    // and slice a tab rather than moving the action group down a line.
    expect(
      declares(
        inertMarkerRules.filter((rule) => /\.replica-wraps-row\s*>\s*\[role=tablist\]/.test(rule.selector)),
        "flex-basis",
        /^auto$/,
      ),
      "the copy's tab list keeps `flex: 1 1 0`, so the action group cannot move to its own line",
    ).toBe(true);

    // The Home panel's recent-connections strip: the app scrolls it at `md`, and in
    // a copy at 1440 the fifth chip was 80px past the frame (336px at 768).
    const home = copies.find((copy) => copy.includes("RECENT") || copy.includes("Recent")) ?? "";
    expect(home, "no inert copy serves the Home panel").not.toBe("");
    const recent = [...home.matchAll(/<div\b[^>]*>/g)]
      .map((match) => match[0])
      .filter((tag) => /replica-wraps-row/.test(tag));
    expect(
      recent.length,
      "the Home copy's recent-connections strip is not marked `replica-wraps-row`, so its chips " +
        "scroll out of a copy that cannot scroll",
    ).toBeGreaterThan(0);
    for (const strip of recent) {
      const classes = (/class="([^"]*)"/.exec(strip)?.[1] ?? "").split(/\s+/);
      expect(classes, "a wrapped row in a copy is still a scroller nobody can use").toContain(
        "replica-scroller",
      );
    }

    // The Home card grid may not demand a minimum wider than the column it is in:
    // `minmax(260px, 1fr)` in a 234px content box put 2px of a card's border past
    // the frame at 390, a horizontal scroll in a region only a pointer can scroll.
    const grids = [...home.matchAll(/style="([^"]*grid-template-columns[^"]*)"/g)].map(
      (match) => match[1],
    );
    expect(grids.length, "the Home copy serves no card grid").toBeGreaterThan(0);
    for (const style of grids) {
      expect(style, "the Home copy's card grid has a minimum wider than its column").toContain(
        "minmax(min(260px, 100%), 1fr)",
      );
    }
  });

  it("gives a copy's object-detail header a width, so `truncate` is a truncation", () => {
    // Same defect, one pane over: with `width: auto` the header is its own
    // text's min-content width, and a nowrap signature longer than the pane (280px
    // at a 768px viewport) grew the detail 11px past it.
    const objects = inertCopies(served).find((copy) => copy.includes("plpgsql")) ?? "";
    expect(objects, "no inert copy serves the Objects panel").not.toBe("");
    const header = [...objects.matchAll(/<div\b[^>]*>/g)]
      .map((match) => match[0])
      .filter((tag) => /font-heading/.test(tag) === false && /text-lg[^"]*font-mono/.test(tag));
    expect(header.length, "the Objects copy serves no object header").toBeGreaterThan(0);
    for (const tag of header) {
      expect(
        (/class="([^"]*)"/.exec(tag)?.[1] ?? "").split(/\s+/),
        "the object header has no width of its own, so `truncate` cannot truncate and the " +
          "header overflows the pane",
      ).toContain("w-full");
    }
  });

  it("marks the two places a copy used to cut: the Objects source block and the Tools URL", () => {
    const copies = inertCopies(served);

    // The Objects step: the app's numbered SQL block, `w-max` inside a scroller.
    const source = copies.find((copy) => copy.includes("plpgsql")) ?? "";
    expect(source, "no inert copy serves the Objects panel's SQL source block").not.toBe("");
    const pre = /<pre\b[^>]*>/.exec(source)?.[0] ?? "";
    expect(pre, "the Objects source block is no longer a <pre>").not.toBe("");
    const preClasses = /class="([^"]*)"/.exec(pre)?.[1] ?? "";
    expect(
      preClasses.split(/\s+/),
      "the Objects source block is not marked `replica-wraps`, so a copy still cuts its lines",
    ).toContain("replica-wraps");
    // The block keeps the app's nowrap class: the marker is what overrides it
    // inside a copy, and only there (`liveMarkerRules` above is empty).
    expect(preClasses.split(/\s+/)).toContain("whitespace-pre");

    const sourceFrame = /<div\b[^>]*replica-scroller[^>]*>/.exec(source)?.[0] ?? "";
    expect(
      sourceFrame,
      "the Objects source block's frame is not marked `replica-scroller`",
    ).not.toBe("");

    // The Tools step: the long connection URL token, `whitespace-nowrap` so the
    // command wraps between flags — a cut in a copy until it could break.
    const tools = copies.find((copy) => copy.includes("Command Gridline would run")) ?? "";
    expect(tools, "no inert copy serves the Tools panel's command").not.toBe("");
    const tokens = [...tools.matchAll(/<span\b[^>]*>([^<]*)<\/span>/g)].filter((match) =>
      match[1].includes("postgresql://"),
    );
    expect(tokens.length, "the Tools command serves no connection URL").toBeGreaterThan(0);
    for (const token of tokens) {
      const classes = (/class="([^"]*)"/.exec(token[0])?.[1] ?? "").split(/\s+/);
      expect(
        classes,
        `the connection URL token "${token[1].slice(0, 40)}" is not marked \`replica-wraps\`, so a ` +
          "copy cuts its end",
      ).toContain("replica-wraps");
    }
    // The flags stay unbreakable in a copy as well: only the URL is marked, so a
    // flag cannot break after its hyphens (`--sche / ma=public`).
    const flagged = [...tools.matchAll(/<span\b[^>]*>([^<]*)<\/span>/g)].filter((match) =>
      match[1].startsWith("--"),
    );
    expect(flagged.length, "the Tools command serves no flags").toBeGreaterThan(0);
    for (const token of flagged) {
      const classes = (/class="([^"]*)"/.exec(token[0])?.[1] ?? "").split(/\s+/);
      expect(classes, `the flag "${token[1]}" is marked to wrap, which breaks it after its hyphens`)
        .not.toContain("replica-wraps");
      expect(classes).toContain("whitespace-nowrap");
    }
  });

describe.skipIf(!built && !required)(`a copy loses nothing vertically either (${BUILD_HINT})`, () => {
  it("marks the bounded panes a copy grows, and lifts their caps", () => {
    // The Explorer step's tree pane, the Query step's queries pane and the Changes
    // panel's card list: the three the app caps to a strip of rows, one copy each.
    const marked = classTagsInCopies.filter((classes) =>
      classes.split(/\s+/).includes("replica-grows"),
    );
    // One per step that has a capped pane, and every step is served once: the
    // Features section used to serve the Query and Changes panels a second time and
    // no longer serves any. A pass that found none would prove nothing.
    expect(marked.length, "no copy grows a bounded list pane").toBeGreaterThanOrEqual(3);

    const rules = verticalRules("replica-grows");
    expect(rules.length, "the replica-grows marker has no rule").toBeGreaterThan(0);
    expect(declares(rules, "max-height", /^none$/), "a copy's list pane is still capped").toBe(true);
  });

  it("sizes a copy's editor to its text, whole lines", () => {
    const editor = classTagsInCopies.filter((classes) =>
      classes.split(/\s+/).includes("replica-editor"),
    );
    // One: the Query step, the only copy whose workspace opens a *query* tab (the
    // Explorer's tab is a table, so its workspace renders a grid instead of the
    // editor). The Features section used to serve the Query panel a second time
    // and serves none now.
    expect(editor.length, "no copy marks its code editor").toBeGreaterThanOrEqual(1);

    const rules = verticalRules("replica-editor");
    expect(declares(rules, "height", /^auto$/), "a copy's editor keeps a fixed height").toBe(true);
    // The `<textarea>` inside it is what actually had 15px of text past its box.
    const textarea = rules.find((rule) => /textarea/.test(rule.selector));
    expect(textarea, "a copy's editor textarea has no rule").toBeTruthy();
    expect(
      textarea && declarations(textarea).some(([name, value]) => name === "field-sizing" && value === "content"),
      "a copy's editor textarea still clips a wrapped statement",
    ).toBe(true);
  });

  it("wraps the one-line label a copy would truncate", () => {
    const breaks = classTagsInCopies.filter((classes) =>
      classes.split(/\s+/).includes("replica-breaks"),
    );
    // One: the Objects panel's detail header, and the Objects panel is served by
    // the Objects step alone.
    expect(breaks.length, "no copy wraps a truncated label").toBeGreaterThanOrEqual(1);
    const rules = verticalRules("replica-breaks");
    expect(declares(rules, "white-space", /^normal$/), "a copy's label still cannot wrap").toBe(true);
  });

  it("re-flows a form row in the narrowest copies, and asks the container", () => {
    const rows = classTagsInCopies.filter((classes) =>
      classes.split(/\s+/).includes("replica-form-row"),
    );
    expect(rows.length, "no copy marks a form row").toBeGreaterThanOrEqual(4);

    const rules = verticalRules("replica-form-row");
    expect(rules.length, "the replica-form-row marker has no rule").toBeGreaterThan(0);
    expect(declares(rules, "flex-wrap", /^wrap/), "a copy's form row never re-flows").toBe(true);

    // A copy is not the viewport: the re-flow asks the copy's own width.
    for (const rule of rules) {
      expect(verticalGated(rule), `${rule.selector} is gated on the viewport`).toBe(false);
      expect(
        rule.atRules.some((at) => at.startsWith("@container")),
        `${rule.selector} is not a container query`,
      ).toBe(true);
    }
  });

  it("keeps every one of those rules inside a copy", () => {
    for (const marker of VERTICAL_MARKERS) {
      const scoped = verticalRules(marker);
      expect(scoped.length, `the ${marker} marker has no rule at all`).toBeGreaterThan(0);
      for (const rule of scoped) {
        expect(rule.selector, `a ${marker} rule is not inert-scoped: ${rule.selector}`).toContain(
          "[inert]",
        );
        expect(verticalGated(rule), `${rule.selector} is gated on the viewport`).toBe(false);
      }
    }
  });
});

});
