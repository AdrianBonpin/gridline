import { describe, expect, it } from "vitest";
import { join } from "node:path";
import {
  BUILT_INDEX,
  BUILT_ROADMAP,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * The phone's navigation: **every destination and the theme control are reachable
 * at 390px.**
 *
 * What this file exists for is a defect that the source could not show and
 * obvious in a browser: the four destinations and the theme toggle all sat inside
 * `hidden md:flex`, so at 390px each one measured **0×0**. A phone visitor could
 * not reach `/roadmap` or `/changelog` and — the part no screenshot of the page
 * shows — could not switch theme at all, because the site's only theme control was
 * in the desktop group.
 *
 * So the contract judged here is the *served* markup's structure, on every page
 * that renders the shell:
 *
 * 1. **The mobile disclosure offers the same destinations** as the desktop list —
 *    as a set of exact `href`s, so the two cannot drift. It is a native
 *    `<details>`, and this file fails if opening it would need a script.
 * 2. **The theme toggle is one control, outside every `hidden` container.** That is
 *    the whole of the 0×0 defect: a control inside `hidden md:flex` has no box
 *    below `md`. This test can prove it is not inside one; **a browser must
 *    confirm the box it is given** — measured at 390px as 45×44 (`px-4 py-3`
 *    around a `text-sm` glyph), which is the geometry a stylesheet assertion
 *    cannot establish, so the sizes are asserted as the padding steps that produce
 *    them rather than as pixels.
 * 3. **The theme is not behind the menu.** The toggle is a sibling of the
 *    disclosure: one tap, not two.
 *
 * It reads `www/dist` and skips itself on a checkout that has not built; a flow
 * that must judge the served output sets `GRIDLINE_REQUIRE_BUILT_SITE=1` and then a
 * missing build is a failure.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();

/** The pages that render the site shell, so the navigation is on each of them. */
const PAGES: ReadonlyArray<{ route: string; file: string }> = [
  { route: "/", file: BUILT_INDEX },
  { route: "/roadmap", file: BUILT_ROADMAP },
  { route: "/changelog", file: join(DIST, "changelog", "index.html") },
];

/** The `href`s of every anchor inside `markup`, in order. */
function hrefsIn(markup: string): string[] {
  return [...markup.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((match) => match[1]);
}

/**
 * One element's markup, from its opening tag to the close of its own tag, by
 * counting that tag's start/end tokens.
 *
 * A regex cannot do this: `<details>` nests a `<summary>` and a `<div>`, so the
 * next `</details>` in the document is not necessarily this element's. The built
 * pages are small, and this is the same counting a parser would do for one element.
 */
function elementById(html: string, id: string): string | null {
  const open = new RegExp(`<(\\w+)\\b[^>]*\\bid="${id}"[^>]*>`).exec(html);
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

/** The first element in `html` whose opening tag matches `pattern`. */
const startTag = (html: string, pattern: RegExp): string => pattern.exec(html)?.[0] ?? "";

/** The `class` attribute of a start tag. */
const classOf = (tag: string): string => /class="([^"]*)"/.exec(tag)?.[1] ?? "";

/** The page without its comments: a comment may quote markup that is not served. */
const withoutComments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "");

describe.skipIf(!built && !required)(`the phone's navigation (${BUILD_HINT})`, () => {
  for (const page of PAGES) {
    describe(page.route, () => {
      const html = readBuiltPage(page.file);
      const nav = elementById(html, "nav") ?? "";
      const DESKTOP_LIST = '<div class="hidden md:flex items-center gap-6 text-sm">';

      it("renders the navigation", () => {
        expect(nav, `no <nav id="nav"> in the built ${page.route}`).not.toBe("");
      });

      it("offers the same destinations in the mobile disclosure as at desktop", () => {
        const desktopAt = nav.indexOf(DESKTOP_LIST);
        expect(desktopAt, `the desktop destination list is not in the built ${page.route}`).toBeGreaterThan(-1);
        const desktopEnd = nav.indexOf("</div>", desktopAt);
        const desktopHrefs = hrefsIn(nav.slice(desktopAt, desktopEnd));

        const menu = elementById(nav, "nav-menu-panel");
        expect(menu, `no mobile menu panel in the built ${page.route}`).not.toBeNull();
        const mobileHrefs = hrefsIn(menu ?? "");

        expect(desktopHrefs.length, "the desktop navigation offers no destinations").toBeGreaterThan(0);
        // As a set: the disclosure may order them for a thumb, but it may not lose,
        // add or retarget one — a phone must reach exactly what a desktop reaches.
        expect([...mobileHrefs].sort()).toEqual([...desktopHrefs].sort());
      });

      it("opens the mobile menu without a script", () => {
        const menu = elementById(nav, "nav-menu");
        expect(menu, `no <details id="nav-menu"> in the built ${page.route}`).not.toBeNull();
        expect(menu!.startsWith("<details")).toBe(true);
        expect(menu!).toContain("<summary");
        // The panel is served inside the disclosure: no script has to fetch it.
        expect(elementById(menu!, "nav-menu-panel")).not.toBeNull();
      });

      it("has one theme toggle, outside every hidden container", () => {
        expect((html.match(/id="theme-toggle"/g) ?? []).length, "the theme toggle is rendered once").toBe(1);

        const toggle = elementById(nav, "theme-toggle");
        expect(toggle, `no #theme-toggle in the built ${page.route}`).not.toBeNull();

        // The defect: the control sat inside `hidden md:flex`, which gives it no
        // box at all below `md`.
        const toggleAt = nav.indexOf('id="theme-toggle"');
        const desktopAt = nav.indexOf(DESKTOP_LIST);
        const insideDesktopGroup = toggleAt > desktopAt && toggleAt < nav.indexOf("</div>", desktopAt);
        expect(insideDesktopGroup, "the theme toggle is inside the desktop-only group again").toBe(false);

        // Nor inside the disclosure: the theme must not be two taps away.
        const menu = elementById(nav, "nav-menu") ?? "";
        expect(menu).not.toBe("");
        expect(menu.includes('id="theme-toggle"'), "the theme toggle moved inside the mobile menu").toBe(false);
      });

      it("gives the toggle a box at a narrow width, in declared spacing steps", () => {
        const classes = classOf(startTag(nav, /<button\b[^>]*id="theme-toggle"[^>]*>/));
        expect(classes).not.toBe("");
        // `hidden` is the class that produced the 0×0. A `md:` prefix only adds
        // above the breakpoint, so only the unprefixed class is a problem.
        expect(classes.split(/\s+/)).not.toContain("hidden");
        // The target size: `py-3` around `text-sm`'s 20px line box is 44px tall,
        // and `px-4` widens a ~13px glyph to ~45px. (DESIGN.md declares both steps.)
        expect(classes).toContain("py-3");
        expect(classes).toContain("px-4");
      });

      it("serves the bar's surface and hides the toggle when scripts are unavailable", () => {
        // Reachability cut two ways on a phone: the toggle used to have no box at
        // all (`hidden md:flex`), and now that it has one it is still the nav's
        // only control whose behaviour is entirely `landing.js`. A scriptless
        // visitor gets a button that cannot switch anything, which is the inert
        // control the tour's own tests fail a panel for.
        //
        // So the served page carries a `<noscript>` rule that removes it. What a
        // stylesheet assertion can establish is that the block's rules target the
        // toggle and the bar's surface, and nothing else — and that the nav's
        // other controls need no script, so none of them is hidden with it:
        //   · the four destinations are anchors with real `href`s (a browser was
        //     checked with scripting disabled: they still navigate);
        //   · the phone menu is a native `<details>` (the test above serves it,
        //     and the disclosure's script only *closes* it after a click);
        //   · `data-download` upgrades the Download label and href from
        //     `landing.js`, and without it the anchor is still `/#download`.
        // The blocks this test is about are the *navigation's*: the page serves a
        // second one inside the hero (the Guided Tour's script-driven controls,
        // reviewed by `no-js-visibility.test.ts`), and that one is not the
        // navigation's business. Read the nav's own markup, not the page's.
        const served = withoutComments(nav);
        const blocks = [...served.matchAll(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi)].map(
          (match) => match[1],
        );
        const css = blocks
          .flatMap((block) => [...block.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)])
          .map((style) => style[1])
          .join("\n");

        expect(css, `the built ${page.route} serves no <noscript> rule at all`).not.toBe("");
        // The selectors the block names: the bar's surface and the toggle, and
        // nothing a reader needs. The surface is the other half of the bar's story
        // — at rest it paints nothing and `landing.js` adds `is-scrolled` on scroll,
        // so without a script the class is never added and the page's copy would
        // read through the wordmark. `page-chrome.test.ts` measures that surface is
        // opaque; this test holds the block to those two selectors.
        const selectors = [...css.matchAll(/([^{}]+)\{/g)]
          .map((match) => match[1].trim())
          .filter(Boolean);
        expect(selectors, "the <noscript> block names something other than the surface and the toggle").toEqual([
          "#nav",
          "#theme-toggle",
        ]);
        expect(css).toMatch(/display:\s*none/);

        const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((match) => ({
          selector: match[1].trim(),
          body: match[2],
        }));
        // The bar's surface is a background and only a background: a rule that hid
        // anything here would be hiding content from a visitor without scripts.
        const surface = rules.find((rule) => rule.selector === "#nav");
        expect(surface, `the built ${page.route} serves no surface rule for #nav`).toBeDefined();
        expect(surface!.body, "the surface rule hides something").toMatch(/background-color:/);
        expect(surface!.body, "the surface rule hides something").not.toMatch(
          /display|opacity|visibility/,
        );

        // A rule that names a control the page does not serve would hide nothing
        // (and a rule that named a section would hide content).
        expect(nav).toContain('id="theme-toggle"');
        expect(selectors.some((selector) => /^#(features|download|faq)$|\.nav-|\.section-/.test(selector))).toBe(
          false,
        );
      });
    });
  }
});
