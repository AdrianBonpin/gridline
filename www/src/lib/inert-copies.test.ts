import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BUILT_INDEX,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * **An `inert` copy cannot be scrolled, so nothing in it may be reachable only by
 * scrolling.**
 *
 * The feature timeline (`timeline/TimelineStep.astro`) and the Features section
 * (`sections/FeatureSection.astro`) serve the Guided Tour's own panels
 * `inert`+`aria-hidden`: a picture of the application, not a second set of live
 * controls. `inert` takes pointer input, so an `overflow-x: auto` region inside a
 * copy is a scroller nobody can use — no drag, no shift-wheel, no scrollbar, and
 * no keyboard. Whatever sits past its right edge is cut, and the copy silently
 * shows less than it has.
 *
 * Measured in Chrome 148 on the served page, which is why these two were the
 * ticket's finding and not a suspicion: at a 390px viewport the Objects step's SQL
 * source block held **205px** past its frame (a `w-max` `pre` inside
 * `overflow-x-auto`, a picture of a block the app scrolls) and the Tools step's
 * connection URL **134px** (the token was made `whitespace-nowrap` so a command
 * wraps between flags — correct in the app, a cut in a copy).
 *
 * The fix is a pair of marker classes the panels declare, plus one `[inert]`-scoped
 * rule each in `global.css`:
 *
 * - `.replica-scroller` — the application's horizontal scroller. In a copy it
 *   stops being one.
 * - `.replica-wraps` — text that may break to fit. A copy wraps the line (or a
 *   token longer than the line) instead of hiding its end.
 *
 * Both markers are inert outside a copy, so the live hero replica keeps exactly
 * the behaviour and the pixels it had — verified the way the previous replica fix
 * did, by `md5` of a `[data-replica-window]` element screenshot at the same stop
 * before and after the change (identical at 390 and 1440, dark and light, and on
 * the Objects and Tools stops).
 *
 * **What this file can and cannot see.** It reads the served HTML and the emitted
 * stylesheet, so it can prove the *structure*: every horizontal scroller in an
 * inert copy is either marked (and the marker is neutralised by a rule that only
 * applies inside a copy) or is listed below as a known, unfixed instance with its
 * reason; and the two places that cut text are marked. Whether the text now
 * *fits* is geometry, and geometry is a browser's: at 390 and 1440, dark and
 * light, a script measured zero elements inside an inert copy that extend beyond a
 * scroller, in the Objects and Tools steps (`docs` aside: the copies' remaining
 * cuts are the ones listed in `REVIEWED_COPY_SCROLLERS`, all outside this panel
 * set).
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
 * panel's own business, and the cards are as tall as their content. The panels
 * that gained this rule hold no such box.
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
      found.push({ classes, style, marked: classes.split(/\s+/).includes("replica-scroller") });
    }
  }
  return found;
}

const scrollers = copyScrollers(served);

/**
 * The copies that still scroll — known, measured, and **not fixed here**, each with
 * the reason it is out of this change's scope. The list is checked in both
 * directions: an unmarked scroller that is not listed fails, and a listed one that
 * no longer appears fails too (so this cannot quietly become a list of things that
 * were fixed and left behind).
 *
 * Every entry is a panel outside `ObjectsPanel`/`ToolsPanel` (the two this ticket
 * covers). A browser measured each one on the served page; the numbers are in the
 * reasons, so the next pass starts from a measurement rather than from a guess.
 */
const REVIEWED_COPY_SCROLLERS = [
  {
    classes: "overflow-auto h-full outline-none",
    reason:
      "the data grid's viewport (`hero/parts/DataGrid.tsx`). `global.css` already gives a copy " +
      "the columns that fit below `md` — `[inert] [role=grid] [role=row]` drops the column step " +
      "and hides the overflow columns — but above `md` the copy keeps the application's scroller. " +
      "That is the grid half of this defect and this ticket's brief excludes it ('non-grid " +
      "scroller content'); it is not fixed here. Measured in Chrome 148 at a 1440px viewport: " +
      "984px unreachable in the Explorer step's copy, 104px in the Query step's, 223px in the " +
      "live hero's own grid (which a visitor *can* scroll, so only the copies are the defect)",
  },
  {
    classes: "flex flex-1 min-w-0 items-stretch overflow-x-auto max-md:flex-wrap",
    reason:
      "the tab strip (`hero/parts/TabBar.tsx`): the app's tabs scroll sideways when they do not " +
      "fit. Not fixed here — the panel is outside this ticket's file list, and a strip that wraps " +
      "in a copy is its own design decision (two rows of tabs is not a picture of one row). " +
      "Measured at 1440px: 79px of a tab past the frame in the Explorer step's copy",
  },
  {
    classes:
      "flex flex-wrap items-center gap-2 pb-1 md:flex-nowrap md:overflow-x-auto",
    reason:
      "the Home panel's action row (`hero/panels/HomePanel.tsx`): the app turns it into a scroller " +
      "at `md`. Not fixed here (panel outside this ticket's file list). Measured at 1440px: the " +
      "80px `New Connection` button past the frame in the Home step's copy",
  },
] as const;

/** One rule out of the served stylesheet: its selector and its body. */
interface Rule {
  selector: string;
  body: string;
}

/** The emitted stylesheet's rules, flattened out of any `@media`/`@layer` context. */
function readRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const walk = (source: string) => {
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
        if (head.startsWith("@")) walk(body);
        else if (head) rules.push({ selector: head, body });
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
  walk(css.replace(/\/\*[\s\S]*?\*\//g, ""));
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

/** The rules that mention a marker class, split out by whether they are `[inert]`-scoped. */
const markerRules = rules.filter((rule) => /\.replica-(?:scroller|wraps)\b/.test(rule.selector));
const inertMarkerRules = markerRules.filter((rule) => rule.selector.includes("[inert]"));
const liveMarkerRules = markerRules.filter((rule) => !rule.selector.includes("[inert]"));

/** Whether an `[inert]`-scoped marker rule declares `property` with one of `values`. */
function declaredInsideCopy(selectorPart: RegExp, property: string, values: RegExp): boolean {
  return inertMarkerRules.some(
    (rule) =>
      selectorPart.test(rule.selector) &&
      declarations(rule).some(([name, value]) => name === property && values.test(value)),
  );
}

describe.skipIf(!built && !required)(`the served copies cannot be scrolled (${BUILD_HINT})`, () => {
  it("finds the inert copies and their scrollers, so a pass is not an empty read", () => {
    expect(inertCopies(served).length, "no inert copy in the served page").toBeGreaterThan(0);
    expect(scrollers.length, "no scroller in any inert copy").toBeGreaterThan(0);
  });

  it("marks every scroller in a copy, and the review of the ones it does not is exhaustive", () => {
    const unmarked = scrollers.filter((scroller) => !scroller.marked);
    const reviewed = REVIEWED_COPY_SCROLLERS.map((entry) => entry.classes).sort();

    // As a set: the same scroller appears in several copies (a panel is served by
    // its timeline step and, for two of them, the Features section again), and the
    // review is of the scroller, not of the number of times it is drawn.
    const described = [...new Set(unmarked.map((scroller) => scroller.classes || `style="${scroller.style}"`))].sort();

    expect(
      described,
      "an `inert` copy holds a horizontal scroller that is neither marked `replica-scroller` " +
        "(so `global.css` can stop it scrolling and make its content fit) nor listed in " +
        "REVIEWED_COPY_SCROLLERS with a reason. A copy cannot be scrolled: content past its " +
        "right edge is cut.",
    ).toEqual(reviewed);

    // The marked ones must be the rule the stylesheet reads, not a typo.
    for (const scroller of scrollers.filter((candidate) => candidate.marked)) {
      expect(scroller.classes.split(/\s+/)).toContain("replica-scroller");
    }
    // And the two places this ticket fixed are among them (a marker that stopped
    // being emitted would otherwise only surface as a cut in a screenshot).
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

    // Every marker rule is `[inert]`-scoped. This is what keeps the live replica
    // — the hero's tour, where the same components are rendered for use — exactly
    // as it was: a rule that applied there would change the app's own layout.
    expect(
      liveMarkerRules.map((rule) => rule.selector),
      "a marker rule is not `[inert]`-scoped, so it also changes the live replica",
    ).toEqual([]);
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
});
