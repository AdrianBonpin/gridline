import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { TOUR_STOPS } from "../components/tour/stops";
import { faqItems } from "../data/faq";
import {
  BUILT_INDEX,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * The site's visibility rule: **the base state of every element is the visible
 * state.**
 *
 * The page used to hide the hero and every section (`opacity: 0`, gated on an
 * `html.anime-ready` class that was present from first paint) until a vendored
 * anime.js v3 script loaded and ran an entrance timeline. A visitor whose script
 * was blocked, failed, or merely slow got a blank page, and Layout.astro carried
 * a `<noscript>` override whose only purpose was to undo the hiding. Entrance
 * animation is progressive enhancement on top of content that is already on
 * screen; nothing may be hidden *in anticipation* of a script.
 *
 * This is the built-HTML contract for that rule, so it is judged on the served
 * artifact — `www/dist/index.html` plus the stylesheet the build emitted — not on
 * the source templates. It runs after `bun run build:www` in the required
 * `checks` job. A local `bun run test:www` on a checkout that has not built yet
 * skips itself rather than failing; a flow that must check the served output sets
 * `GRIDLINE_REQUIRE_BUILT_SITE=1` and then a missing artifact is a failure, the
 * same shape as `desktop/e2e/builtPolicy.test.ts`.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();
const builtIndexHtml = readBuiltPage();

/** Every HTML page the build emitted, as a visitor (or a crawler) is served it. */
function servedPages(): Array<{ page: string; html: string }> {
  if (!built) return [];
  return readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
    .map((entry) => ({
      page: relative(DIST, join(entry.parentPath, entry.name)).split("\\").join("/"),
      html: readFileSync(join(entry.parentPath, entry.name), "utf8"),
    }));
}

/** Astro's release version statement, the one source the offer URLs are built from. */
const PAGE_SOURCE = readFileSync(join(WWW_ROOT, "src", "pages", "index.astro"), "utf8");
const VERSION = /const version = "([^"]+)"/.exec(PAGE_SOURCE)?.[1] ?? "";

const RELEASE_BASE = "https://github.com/AdrianBonpin/gridline/releases/download";

/**
 * Every build class the page advertises, written out as release facts (the
 * architecture and the extension, which cannot be interpolated) rather than read
 * back from the page, so a rewrite that drops an offer fails here.
 */
const OFFERED_ASSETS = [
  `Gridline_${VERSION}_aarch64.dmg`,
  `Gridline_${VERSION}_x64.dmg`,
  `Gridline_${VERSION}_x64-setup.exe`,
  `Gridline_${VERSION}_amd64.deb`,
  `Gridline-${VERSION}-1.x86_64.rpm`,
  `Gridline_${VERSION}_amd64.AppImage`,
] as const;

/** One heading-shaped sentence per served section, independent of the markup. */
const SECTION_TEXT = [
  "the open-source database", // hero h1 (the accent word is a nested span)
  "Query, explore, sync, and edit PostgreSQL, MySQL, SQLite, and Redis, with no paywalls",
  "Pick the build for your machine.",
  "Everything the paid apps lock behind a subscription.",
  "Explore, query, and move data.",
  "Free. Open source. Apache 2.0.",
  "Questions? Answered.",
] as const;

const stripComments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "");
/** Removes script bodies: structured data repeats the FAQ text and must not satisfy a visible-content check. */
const stripScripts = (html: string) => html.replace(/<script[\s\S]*?<\/script>/gi, "");

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

/** Text as a reader (or a text browser with scripts off) would see it. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] === "#") {
      const codePoint =
        body[1] === "x" || body[1] === "X"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : entity;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

// --- the served stylesheet -------------------------------------------------

/** Every stylesheet the build emitted, as one document. */
function servedCss(): string {
  const assets = join(DIST, "_astro");
  if (!existsSync(assets)) return "";
  return readdirSync(assets)
    .filter((name) => name.endsWith(".css"))
    .map((name) => readFileSync(join(assets, name), "utf8"))
    .join("\n");
}

interface CssRule {
  /** `@media …`, `@keyframes …`, `@layer …` preludes the rule sits inside. */
  context: string[];
  selector: string;
  body: string;
}

/**
 * A small block reader, enough for what this check needs: rule bodies, the
 * at-rule context each one sits in (so a `@keyframes` frame or a
 * `prefers-reduced-motion` block can be told apart from a base-state rule), and
 * the declarations inside a body.
 */
function readCss(css: string): CssRule[] {
  const rules: CssRule[] = [];

  const walk = (source: string, context: string[]) => {
    let prelude = "";
    let i = 0;
    while (i < source.length) {
      const char = source[i];
      if (char === "{") {
        let depth = 1;
        let j = i + 1;
        while (j < source.length && depth > 0) {
          if (source[j] === "{") depth += 1;
          else if (source[j] === "}") depth -= 1;
          j += 1;
        }
        const body = source.slice(i + 1, j - 1);
        const head = prelude.trim();
        if (head.startsWith("@")) walk(body, [...context, head]);
        // A plain rule whose body nests further is not used by this stylesheet.
        else if (head) rules.push({ context, selector: head, body });
        prelude = "";
        i = j;
        continue;
      }
      if (char === ";") {
        prelude = "";
        i += 1;
        continue;
      }
      prelude += char;
      i += 1;
    }
  };

  walk(css.replace(/\/\*[\s\S]*?\*\//g, ""), []);
  return rules;
}

interface HidingDeclaration {
  selector: string;
  property: string;
  value: string;
  context: string[];
}

/**
 * What "hidden" means, written once: the properties that take an element out of
 * the first painted frame and the values that do it. The stylesheet half and the
 * markup half of this file read the same two patterns, so an inline
 * `style="display:none"` cannot pass a check that a `.x { display: none }` fails.
 */
const HIDING_STATE = /^(?:opacity|visibility|display|content-visibility)$/;
const HIDDEN_STATE = /^(?:0|0?\.0+|none|hidden)$/;

/** Declarations that take an element out of the first painted frame. */
function hidingDeclarations(rules: CssRule[]): HidingDeclaration[] {
  const found: HidingDeclaration[] = [];

  for (const rule of rules) {
    for (const declaration of rule.body.split(";")) {
      const [rawProperty, ...rest] = declaration.split(":");
      if (!rawProperty || rest.length === 0) continue;
      const property = rawProperty.trim().toLowerCase();
      const value = rest.join(":").replace(/!important/i, "").trim().toLowerCase();
      if (!HIDING_STATE.test(property)) continue;
      // Zero spacing/opacity *transitions* (`transition: opacity 0s`) are not
      // this; only a declared state is.
      if (!HIDDEN_STATE.test(value)) continue;
      found.push({
        selector: rule.selector.replace(/\\/g, "").replace(/\s+/g, " ").trim(),
        property,
        value,
        context: rule.context,
      });
    }
  }
  return found;
}

const cssText = servedCss();
const rules = readCss(cssText);
const hiding = hidingDeclarations(rules);

/**
 * The reviewed hidden states. Each one is a control the visitor opens or a
 * duplicate the layout swaps out — never content that is waiting for a script.
 * The list is checked in both directions, so it cannot rot into a fiction either:
 * a new hidden state fails, and an entry that stops existing fails.
 *
 * A new entry needs the same review. If the reason is "the entrance animation
 * needs it", it does not belong on this list.
 */
const REVIEWED_HIDDEN_STATE = [
  {
    scope: "base",
    selector: "[hidden]:where(:not([hidden=until-found]))",
    property: "display",
    value: "none",
    reason:
      "native HTML `hidden` — the attribute is the element's own semantic state, served in " +
      "the markup, never added to hide content pending a script",
  },
  {
    scope: "base",
    selector: ".hidden",
    property: "display",
    value: "none",
    reason:
      "the theme toggle's sun/moon glyph pair — exactly one of the two is the current icon, and " +
      "the other is the alternative the button offers",
  },
  {
    scope: "base",
    selector: "[inert] [role=grid] [role=row]>:nth-child(n+4)",
    property: "display",
    value: "none",
    reason:
      "the served replica copies' grid drops whole columns from the end of the row (global.css → " +
      "'the grid in a copy'). The copies are `inert` — a picture of the tour, not a second set of " +
      "live controls — and inert subtrees take no pointer input, so a horizontal scroller there " +
      "would hold columns a visitor could never bring into view; a `hidden` overflow without this " +
      "rule would instead slice a column at the frame. What is dropped is a grid column in an " +
      "illustration, from the end, and the live replica above keeps every column and scrolls. " +
      "This pair is a base-state rule because a copy is as wide as its card, not as wide as the " +
      "window: at 1440 the card is 546px and the Explorer's grid pane 266px, which a viewport " +
      "media query cannot see (that was 984px of unreachable grid). Neither rule hides content " +
      "that a script later reveals — the omitted columns are omitted in every state",
  },
  {
    scope: "base",
    selector: "[inert] [role=grid] [role=row]>:nth-child(n+5)",
    property: "display",
    value: "none",
    reason:
      "the same rule's wider step, inside a `@container` query: a copy whose grid is 28rem or " +
      "wider shows a third whole column and still drops the rest. Reviewed with the entry above",
  },
  {
    scope: "media",
    selector: ".md:hidden",
    property: "display",
    value: "none",
    reason:
      "the phone's navigation disclosure (`chrome/SiteNav.astro`): the menu button and its panel " +
      "are shown below `md` and swapped for the desktop link list above it. Both lists are served, " +
      "with the same destinations, so nothing is missing at either width — this is the responsive " +
      "swap the review allows inside a media query",
  },
  {
    scope: "base",
    selector: ".faq-summary::-webkit-details-marker",
    property: "display",
    value: "none",
    reason:
      "removes the browser's default disclosure triangle — the FAQ's own chevron replaces it; " +
      "the answer body is not hidden by this rule",
  },
] as const;

/** A keyframe's `from` is a frame of an animation that only plays on visible content. */
function outsideKeyframes(declarations: HidingDeclaration[]): HidingDeclaration[] {
  return declarations.filter(
    (declaration) => !declaration.context.some((context) => context.startsWith("@keyframes")),
  );
}

const IN_MEDIA = (declaration: HidingDeclaration) =>
  declaration.context.some((context) => context.startsWith("@media"));

const render = (declaration: { selector: string; property: string; value: string }) =>
  `${declaration.selector}{${declaration.property}:${declaration.value}}`;

// --- hiding written into the markup ---------------------------------------

/**
 * The stylesheet is not the only place content can be hidden: an inline
 * `style="opacity:0"` on a section, or a `hidden` attribute added so a script can
 * reveal it, hides served content just as completely and would pass a check that
 * only read CSS rules. This is the markup half of the same rule, judged on the
 * same served artifact.
 */
interface HiddenMarkup {
  /** The element as a reader can find it: `section#features`, `div.faq-item`. */
  element: string;
  /** What hides it: `style="opacity:0"` or `hidden`. */
  how: string;
}

/** Elements that render nothing themselves, so hiding one hides no content. */
const NON_CONTENT_TAGS = new Set(["script", "style", "template", "link", "meta", "title", "base"]);

/** The element's most stable handle, for a message that can be acted on. */
function describeElement(tag: string, attributes: string): string {
  const id = /\bid=["']([^"']+)["']/.exec(attributes)?.[1];
  if (id) return `${tag}#${id}`;
  const className = /\bclass=["']([^"']+)["']/.exec(attributes)?.[1]?.split(/\s+/)[0];
  if (className) return `${tag}.${className}`;
  return tag;
}

/**
 * One attribute of an element's start tag: its name, and its value verbatim
 * (quotes included) when it has one.
 *
 * Attributes are walked as name/value pairs rather than searched as text, because
 * a *class* named `hidden` (`class="… hidden md:block"`) is a stylesheet concern
 * with its own review — the markup check is for the `hidden` attribute, and
 * reading a class list as one flagged a responsive column swap as content hidden
 * from a visitor without scripts. Consuming a quoted value in one step is what
 * makes that distinction possible.
 */
const ATTRIBUTE = /([a-zA-Z_:][-\w:.]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;

/** Every element the served markup itself takes out of the first painted frame. */
export function hiddenByMarkup(html: string): HiddenMarkup[] {
  const found: HiddenMarkup[] = [];
  for (const match of stripComments(html).matchAll(/<([a-zA-Z][\w-]*)\b([^>]*)>/g)) {
    const tag = match[1].toLowerCase();
    const attributes = match[2];
    if (NON_CONTENT_TAGS.has(tag)) continue;
    const element = describeElement(tag, attributes);

    for (const style of attributes.matchAll(/\bstyle\s*=\s*(["'])([\s\S]*?)\1/gi)) {
      for (const declaration of style[2].split(";")) {
        const colon = declaration.indexOf(":");
        if (colon === -1) continue;
        const property = declaration.slice(0, colon).trim().toLowerCase();
        const value = declaration
          .slice(colon + 1)
          .replace(/!important/i, "")
          .trim()
          .toLowerCase();
        if (!HIDING_STATE.test(property)) continue;
        if (!HIDDEN_STATE.test(value)) continue;
        found.push({ element, how: `style="${property}:${value}"` });
      }
    }

    for (const attribute of attributes.matchAll(ATTRIBUTE)) {
      if (attribute[1].toLowerCase() !== "hidden") continue;
      found.push({ element, how: attribute[2] ? `hidden=${attribute[2]}` : "hidden" });
    }
  }
  return found;
}

/**
 * The reviewed hidden markup. It is checked in both directions, so it cannot
 * rot: a new hidden element fails, and an entry that no longer exists fails.
 * There are no entries today — the theme glyph pair is swapped with a *class*
 * (`REVIEWED_HIDDEN_STATE` reviews the CSS), not with an attribute — and an
 * inline style or a `hidden` attribute is only ever legitimate on something that
 * is not content. A candidate for this list states its reason in the entry.
 */
const REVIEWED_HIDDEN_MARKUP: ReadonlyArray<{ found: string; reason: string }> = [] as const;

// --- `<noscript>`: the one rule only a scriptless visitor is served ---

/**
 * The site serves three `<noscript>` rules, and each one exists because a script
 * cannot: two hide a control, one adds the surface the script would have added.
 *
 * That needs saying plainly, because it looks like the rule this whole file
 * exists to enforce. It is the opposite of it. The rule is about **content**:
 * nothing a reader needs may be hidden in anticipation of a script, because the
 * visitor whose script is blocked, fails, or never finishes is exactly the visitor
 * who then reads nothing. A **control** that provably cannot work without a script
 * is the mirror image: served to a scriptless visitor it is not a control but a
 * claim about the page that is false. Removing it is what keeps the page honest —
 * the Guided Tour's own tests fail a panel for rendering an inert control, and
 * this is the same judgement applied to the one part of the page a script can
 * never reach.
 *
 * So a `<noscript>` rule is reviewed, not banned, and the review is exhaustive in
 * both directions: a rule outside this list fails, and an entry that stops being
 * served fails. Three things are never allowed in any entry:
 *
 * - hiding content — that is the `opacity: 0` gate this file was written for;
 * - *revealing* content — the `display: block` shape Layout.astro used to carry to
 *   undo a hiding rule. A rule that only ever applies without a script cannot be a
 *   workaround for one that hid content from everyone else; and
 * - hiding a control that works: the two rules below remove exactly what cannot
 *   function, and nothing else.
 *
 * Adding a **surface** is none of those three. The navigation's rule paints the
 * bar's background for a visitor whose scroll can never be observed — it is not
 * content (the wordmark and the four links are served visible in every state, with
 * or without the rule), it is not a reveal (nothing was hidden from anyone), and
 * it is not a control. It is legibility, which may not depend on a script. The look
 * may: the bar has no surface at the top of the page, and that is why the surface
 * has to be conditional on scripting at all.
 */
const REVIEWED_NOSCRIPT_RULES = [
  {
    selector: "#nav",
    declarations: [
      "background-color:var(--bg)",
      "background-image:linear-gradient(var(--surface), var(--surface))",
    ],
    reason:
      "the navigation bar's surface (`chrome/SiteNav.astro`, the rule above the wordmark). At the top " +
      "of the page the bar paints nothing by design, and `landing.js` adds `is-scrolled` on scroll, " +
      "which is where the opaque surface comes from (`global.css` → \"The navigation's surface\"). " +
      "Without a script that class is never added — observing the scroll is what a script is for — so " +
      "the transparent rest state would be the bar's only state and the page's copy would read through " +
      "the wordmark and the four links at every scroll position: the see-through bar measured before " +
      "this route existed (`rgba(0, 0, 0, 0)`, `backdrop-filter: none`). What this rule adds is a " +
      "**surface**, not content and not a control: the wordmark, the four links and the phone's " +
      "`<details>` are served visible in every state, and no rule of this page hides anything from a " +
      "scripted visitor to be undone here. `--bg` with the declared `--surface` tint is the pair the " +
      "stylesheet's rest state used, and the composite is opaque — a tint with nothing under it would " +
      "be the same see-through bar. The bar's background is the one thing that cannot be expressed in " +
      "the served stylesheet, because the stylesheet cannot be conditional on scripting; " +
      "`src/lib/page-chrome.test.ts` measures the composite on every served page",
  },
  {
    selector: "#theme-toggle",
    declarations: ["display:none"],
    reason:
      "the theme toggle is the navigation's one control whose whole behaviour is JavaScript " +
      "(`landing.js` flips the `light` class and stores the choice; the `<head>` inline script " +
      "only decides the initial theme). With scripting unavailable it is a button that cannot do " +
      "what its label says, and a visible dead control is a false claim about the page — the " +
      "inert control this project's own tour tests fail a panel for. Nothing else in the " +
      "navigation is affected: the four destinations are anchors with real `href`s and the phone " +
      "menu is a native `<details>`, so both work with no script at all. What is hidden is a " +
      "control, never content (`chrome/SiteNav.astro` states the distinction at the rule itself)",
  },
  {
    selector: "[data-tour-controls]",
    declarations: ["display:none"],
    reason:
      "the Guided Tour's own chrome (`tour/TourIsland.tsx`, removed by the `<noscript>` rule in " +
      "`sections/HeroSection.astro`): seven stop dots and one pause control, every one of which is a " +
      "button that only runs the island's JavaScript. With no script a dot cannot change the stop and " +
      "the pause control cannot stop a tour that never walks, so a scriptless visitor is served eight " +
      "controls that provably cannot do what their labels say — the inert control this project's tour " +
      "tests fail a panel for, and the same judgement as the theme toggle above. What is hidden is the " +
      "group the island marks around exactly those controls (`[data-tour-controls]`, one object rather " +
      "than eight selectors); the stop's description and the Demo Replica with every panel in it are " +
      "content and stay fully visible. The review below also fails if the marked group stops " +
      "containing those controls, so the rule cannot silently hide nothing",
  },
] as const;

/**
 * The element that carries `attribute`, from its opening tag to the close of its
 * own tag.
 *
 * The same tag counting `mobile-nav.test.ts` does for an `id`: a regex cannot
 * find the end of a `<div>` that nests other `<div>`s, and the tour's controls
 * live in one.
 */
function elementWithAttribute(html: string, attribute: string): string | null {
  const open = new RegExp(`<(\\w+)\\b[^>]*\\b${attribute}\\b[^>]*>`).exec(html);
  if (!open) return null;
  const tag = open[1];
  const start = open.index;
  const token = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, "g");
  token.lastIndex = start;
  let depth = 0;
  for (let match = token.exec(html); match; match = token.exec(html)) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(start, match.index + match[0].length);
  }
  return null;
}

/**
 * The `<noscript>` blocks on a page: the CSS each one carries, and whatever else it
 * carries. Non-style content would be a second page only a scriptless visitor is
 * served, which would have to be judged as content — there is none.
 */
function noscriptBlocks(html: string): Array<{ css: string; other: string }> {
  return [...stripComments(html).matchAll(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi)].map(
    (match) => ({
      css: [...match[1].matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
        .map((style) => style[1])
        .join("\n"),
      other: match[1].replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "").trim(),
    }),
  );
}

/** A rule body, as normalised `property:value` declarations. */
function declarationsOf(body: string): string[] {
  return body
    .split(";")
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .map((declaration) => {
      const colon = declaration.indexOf(":");
      return `${declaration.slice(0, colon).trim().toLowerCase()}:${declaration
        .slice(colon + 1)
        .replace(/!important/i, "")
        .trim()
        .toLowerCase()}`;
    });
}

/** A rule as `selector{declarations}`, the shape that is compared and printed. */
const renderRule = (selector: string, declarations: readonly string[]) =>
  `${selector.replace(/\\/g, "").replace(/\s+/g, " ").trim()}{${declarations.join(";")}}`;

// --- assertions ------------------------------------------------------------

describe("a `<noscript>` rule hides a control that cannot work or serves the surface it would have", () => {
  const pages = servedPages();
  const blocks = pages.flatMap((page) =>
    noscriptBlocks(page.html).map((block) => ({ page: page.page, ...block })),
  );
  const served = blocks.flatMap((block) =>
    readCss(block.css).map((rule) => ({
      page: block.page,
      selector: rule.selector,
      declarations: declarationsOf(rule.body),
    })),
  );

  it("finds the block the navigation serves, so a clean run is not an empty read", () => {
    expect(built && pages.length > 0).toBe(true);
    expect(
      served.map((rule) => renderRule(rule.selector, rule.declarations)),
      "no `<noscript>` rule was found on any served page",
    ).not.toEqual([]);
  });

  it("is a style rule and nothing else", () => {
    for (const block of blocks) {
      expect(
        block.other,
        `the <noscript> block in ${block.page} carries markup, not just a style rule: only a ` +
          "scriptless visitor would be served it, so it would be a second page to keep true",
      ).toBe("");
    }
  });

  it("serves exactly the reviewed rules, on the pages that need them, and reveals nothing", () => {
    // The navigation is on every served page, so its two rules are too: as a set,
    // they are reviewed once, and each page that renders the nav has to serve them
    // — a page where the toggle stayed visible, or where the bar had no surface,
    // is the defect this closes.
    const perPage = served.map((rule) => ({
      page: rule.page,
      rendered: renderRule(rule.selector, rule.declarations),
    }));
    const found = [...new Set(perPage.map((rule) => rule.rendered))].sort();
    expect(
      [...new Set(perPage.map((rule) => rule.page))].sort(),
      "a served page renders the navigation without its reviewed `<noscript>` rules",
    ).toEqual(pages.map((page) => page.page).sort());
    const reviewed = REVIEWED_NOSCRIPT_RULES.map((entry) =>
      renderRule(entry.selector, entry.declarations),
    ).sort();

    // Both directions: an unreviewed rule fails, and so does a reviewed rule that
    // is no longer served (a stale exemption is how a review rots).
    expect(
      found,
      "a `<noscript>` rule is served that has not been reviewed. A rule may hide a control that " +
        "provably cannot work without a script, or add the one surface a script would have added, and " +
        "never content: see REVIEWED_NOSCRIPT_RULES.",
    ).toEqual(reviewed);

    // And the shape of every served rule is a hiding state or a surface — never a
    // reveal, and never a hiding state that is not one of the two reviewed values.
    for (const rule of served) {
      for (const declaration of rule.declarations) {
        const [property, value] = declaration.split(":");
        if (!HIDING_STATE.test(property)) continue;
        expect(
          HIDDEN_STATE.test(value),
          `${rule.selector} in ${rule.page} declares \`${declaration}\`: a <noscript> rule may ` +
            "hide a control that cannot work, never restore content a stylesheet hid",
        ).toBe(true);
      }
    }
  });

  it("the tour's rule reaches the eight controls it removes, and nothing else", () => {
    // A rule is only a review of a *control* if it actually hides one. A selector
    // that matched nothing would pass the set comparison above while leaving eight
    // dead buttons on the page, so the group is read out of the served markup and
    // judged: the two script-driven things are inside it, and the content is not.
    const tourPages = pages.filter((page) => page.html.includes("data-tour-controls"));
    expect(tourPages.map((page) => page.page), "no served page renders the Guided Tour").toEqual([
      "index.html",
    ]);

    const controls = elementWithAttribute(tourPages[0].html, "data-tour-controls");
    expect(controls, "[data-tour-controls] is not served, so the rule hides nothing").not.toBeNull();
    expect(controls!, "the guided-tour dot list is not inside the hidden group").toContain(
      'aria-label="Guided tour"',
    );
    expect(controls!, "the pause control is not inside the hidden group").toContain(
      "data-tour-advance",
    );
    // One button per stop plus the pause control: the eight the review counted.
    expect(TOUR_STOPS.length).toBe(7);
    expect(
      controls!.match(/<button\b/g) ?? [],
      "the hidden group does not hold exactly the tour's own controls",
    ).toHaveLength(TOUR_STOPS.length + 1);

    // Content stays: the stop's description is a sibling of the group, not inside
    // it, and no replica panel is swept up with the buttons.
    expect(controls!, "the hidden group carries the stop's description").not.toContain(
      'aria-live="polite"',
    );
    expect(controls!, "the hidden group carries a panel's content").not.toContain('role="region"');

    // And the rule is only where the controls are: the nav's rule is on every
    // page, this one is on the page that serves the tour.
    const offTour = pages.filter(
      (page) =>
        page.page !== "index.html" &&
        noscriptBlocks(page.html).some((block) => block.css.includes("[data-tour-controls]")),
    );
    expect(
      offTour.map((page) => page.page),
      "a page that renders no Guided Tour serves a rule for its controls",
    ).toEqual([]);
  });
});

describe("the markup check finds hiding, and only hiding", () => {
  // A check that finds nothing on the page is only worth having if it can find
  // something: the class `hidden` (the theme glyph pair, a responsive swap) is a
  // *class*, and the attribute parser must not read it as one.
  it("finds an inline hiding style and a hidden attribute, and not a class of that name", () => {
    const html = [
      '<section id="features" style="opacity:0">x</section>',
      '<div class="hidden md:flex">a responsive half</div>',
      '<span class="theme-icon-sun hidden">\u2600</span>',
      '<div class="app-mock__cell hidden md:block">a column that returns at md</div>',
      "<p hidden>gone</p>",
      '<span style="display: none !important">gone</span>',
      '<a hidden="until-found">findable</a>',
      '<div aria-hidden="true" class="background-field">decoration</div>',
      '<script>var hidden = 1;</script>',
    ].join("\n");

    expect(hiddenByMarkup(html)).toEqual([
      { element: "section#features", how: 'style="opacity:0"' },
      { element: "p", how: "hidden" },
      { element: "span", how: 'style="display:none"' },
      { element: "a", how: 'hidden="until-found"' },
    ]);
  });
});

describe.skipIf(!built && !required)("built page is readable with scripts blocked", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("serves the text of every section in the HTML itself", () => {
    const served = decodeEntities(stripScripts(stripComments(builtIndexHtml)));
    for (const text of SECTION_TEXT) {
      expect(served, `section text is missing from ${BUILT_INDEX}: ${text}`).toContain(text);
    }
    // The section anchors have to work without a script as well.
    for (const anchor of ["#download", "#features", "#faq"]) {
      expect(served).toContain(`id="${anchor.slice(1)}"`);
    }
  });

  it("serves every download offer as a link", () => {
    expect(VERSION, "src/pages/index.astro has no `const version`").not.toBe("");
    const served = decodeEntities(stripComments(builtIndexHtml));
    for (const asset of OFFERED_ASSETS) {
      expect(served, `offer is missing from ${BUILT_INDEX}: ${asset}`).toContain(
        `${RELEASE_BASE}/v${VERSION}/${asset}`,
      );
    }
  });

  it("serves every FAQ question and every FAQ answer", () => {
    const served = decodeEntities(stripScripts(stripComments(builtIndexHtml)));
    expect(faqItems.length).toBeGreaterThan(0);
    for (const item of faqItems) {
      expect(served, `FAQ question is missing: ${item.question}`).toContain(item.question);
      expect(served, `FAQ answer is missing: ${item.question}`).toContain(item.answer);
    }
    // Each item is a native disclosure: the visitor's own control, not a script
    // that has to run before the answer exists. (`<details>` works with scripts
    // blocked; nothing in the markup force-collapses it.)
    expect(served).toMatch(/<details[^>]*class="faq-item"/);
    expect(served.match(/<summary/g)?.length ?? 0).toBeGreaterThanOrEqual(faqItems.length);
  });

  it("serves no markup that exists only to undo a hiding rule", () => {
    // The `<noscript><style>` override and the `html.anime-ready` gate were two
    // halves of the same workaround; neither has anything to undo now. The one
    // `<noscript>` the page does serve hides a control that cannot work without a
    // script rather than restoring hidden content, and is reviewed as such above.
    expect(builtIndexHtml).not.toContain("anime-ready");
    expect(builtIndexHtml).not.toMatch(/vendor\/anime/i);
  });

  it("loads no third-party animation library", () => {
    const sources = [...stripComments(builtIndexHtml).matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/gi)]
      .map((match) => match[1]);
    expect(sources.length, "the page loads no script at all").toBeGreaterThan(0);
    for (const source of sources) {
      const firstParty = source.startsWith("/_astro/") || source === "/landing.js";
      const analytics = source === "https://stat.ranio.xyz/api/script.js";
      expect(firstParty || analytics, `unexpected third-party script: ${source}`).toBe(true);
    }
    // And nothing anywhere in the page pulls one in at runtime.
    expect(builtIndexHtml).not.toMatch(/anime/i);
  });

  it("the stylesheet never hides content in its base state", () => {
    expect(cssText, "the build emitted no stylesheet").not.toBe("");

    const declared = outsideKeyframes(hiding);
    const baseState = declared.filter((declaration) => !IN_MEDIA(declaration)).map(render).sort();
    const mediaScoped = declared.filter(IN_MEDIA).map(render).sort();
    const reviewedIn = (scope: "base" | "media") =>
      REVIEWED_HIDDEN_STATE.filter((entry) => entry.scope === scope).map(render).sort();

    // A rule that hides something in the base state gets reviewed, not assumed:
    // the base state is the visible state, and animation only ever transitions
    // something already on screen. Content that is hidden pending a script is
    // exactly what this fails on. If it fails, either fix the rule or add it to
    // REVIEWED_HIDDEN_STATE with a reason that is not "the animation needs it".
    expect(
      baseState,
      "a base-state rule in the served stylesheet hides something. The safe default is the " +
        "visible state: content must be readable in the first painted frame, with the " +
        "entrance animation applied to something that is already on screen.",
    ).toEqual(reviewedIn("base"));

    // The same review applies inside a media query (a responsive swap is the
    // only reason to hide served content there).
    for (const found of mediaScoped) {
      expect(
        reviewedIn("media"),
        `${found} hides content inside a media query and has not been reviewed`,
      ).toContain(found);
    }
    expect(mediaScoped, "a reviewed media-scoped hidden state disappeared").toEqual(
      reviewedIn("media"),
    );

    // The gate itself must be gone, not merely renamed.
    expect(cssText).not.toMatch(/anime/i);
  });

  it("serves no markup that hides content from a visitor without scripts", () => {
    // The rule is the same one the stylesheet check enforces, applied to the
    // other half of the page: an inline style or a `hidden` attribute added so a
    // script can reveal what it hid. A visitor whose script is blocked, failed or
    // slow sees the served markup, so it is the served markup that has to be
    // visible.
    const pages = servedPages();
    expect(pages.length, "the build emitted no HTML page").toBeGreaterThan(0);

    const found = pages.flatMap((page) =>
      hiddenByMarkup(page.html).map((entry) => ({ ...entry, page: page.page })),
    );
    const described = found
      .map((entry) => `${entry.page}: ${entry.element} is hidden by ${entry.how}`)
      .sort();

    const reviewed = REVIEWED_HIDDEN_MARKUP.map((entry) => entry.found).sort();
    expect(
      described,
      "the served markup hides content. The safe default is the visible state: content must be " +
        "readable in the first painted frame, and a reveal is applied to something already on " +
        "screen. If the element is genuinely not content, add it to REVIEWED_HIDDEN_MARKUP with " +
        "a reason that is not 'the script reveals it'.",
    ).toEqual(reviewed);
  });

  it("the served html element carries no class a hiding rule keys on", () => {
    // `html.anime-ready` hid the page because the class was hard-coded in the
    // markup, so the stylesheet could hide content before any script ran. Any
    // class on <html> that a hiding rule targets is the same trap.
    const htmlTag = /<html\b[^>]*>/i.exec(stripComments(builtIndexHtml))?.[0] ?? "";
    const htmlClasses = new Set(
      (/class=["']([^"']*)["']/i.exec(htmlTag)?.[1] ?? "").split(/\s+/).filter(Boolean),
    );
    const keyed = new Set(
      outsideKeyframes(hiding)
        .flatMap((declaration) => [...declaration.selector.matchAll(/\.([\w-]+)/g)])
        .map((match) => match[1]),
    );
    for (const classToken of htmlClasses) {
      expect(keyed.has(classToken), `<html class="${classToken}"> is targeted by a hiding rule`).toBe(
        false,
      );
    }
  });
});

describe.skipIf(!built && !required)("the reveal still runs when motion is allowed", () => {
  it("the stylesheet declares the CSS entrance animation", () => {
    const keyframes = rules.filter((rule) => rule.context.some((c) => c.startsWith("@keyframes")));
    expect(keyframes.length, "no @keyframes in the served stylesheet").toBeGreaterThan(0);
    expect(keyframes.some((rule) => /opacity/.test(rule.body))).toBe(true);
    expect(cssText).toMatch(/animation\s*:/);
  });

  it("the site's own script applies the reveal class the stylesheet animates", () => {
    const script = existsSync(join(DIST, "landing.js"))
      ? readFileSync(join(DIST, "landing.js"), "utf8")
      : "";
    expect(script, "dist/landing.js is missing").not.toBe("");
    expect(script).toContain("IntersectionObserver");
    const revealClasses = [...cssText.matchAll(/\.([\w-]*revealed[\w-]*)/g)].map((match) => match[1]);
    expect(revealClasses.length, "the stylesheet declares no reveal class").toBeGreaterThan(0);
    expect(revealClasses.some((name) => script.includes(name))).toBe(true);
    // The hero is above the fold: it is revealed on load, not observed into view.
    expect(script).toMatch(/hero-animate/);
  });

  it("reduced motion turns the reveal off instead of shortening it", () => {
    const reduced = rules.filter((rule) =>
      rule.context.some((context) => /prefers-reduced-motion:\s*reduce/.test(context)),
    );
    expect(reduced.length, "no prefers-reduced-motion block in the served stylesheet").toBeGreaterThan(
      0,
    );
    expect(
      reduced.some((rule) => /animation\s*:\s*none/.test(rule.body)),
      "the entrance animation is not disabled under prefers-reduced-motion: reduce",
    ).toBe(true);
  });
});
