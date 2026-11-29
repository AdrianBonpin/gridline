import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { BUILT_INDEX, BUILD_HINT, DIST, REQUIRE_BUILT_SITE, builtPage } from "./builtSite";

/**
 * The page's chrome and its scrolling, judged on the served stylesheet.
 *
 * Two properties this file owns, both of which a visual pass misses because both
 * fail in a state nobody photographs:
 *
 * 1. **The navigation's surface appears when the page moves, and a visitor
 *    without a script is served it anyway.** At the top of the page the bar paints
 *    nothing — that is the look the design asks for. `landing.js` adds
 *    `is-scrolled` once the page has scrolled, and that state is the opaque bar;
 *    the stylesheet owns both halves, so the state that is switched on is a rule
 *    rather than an inline style. The one state CSS cannot express is "scrolled",
 *    because observing a scroll is what a script is for, so a scriptless visitor
 *    is served the surface unconditionally by the navigation's reviewed
 *    `<noscript>` rule — the origin of this property: with scripting off the bar
 *    computed `rgba(0, 0, 0, 0)` with `backdrop-filter: none` and the page's body
 *    text printed straight through the wordmark and the four links on every page.
 *    **A look may depend on a script; legibility may not.**
 * 2. **`prefers-reduced-motion: reduce` means no motion, including the one the
 *    browser would animate for us.** The stylesheet asks for
 *    `scroll-behavior: smooth`, so an in-page jump (`#download`, `#features`,
 *    `#faq`, a roadmap anchor) travels the whole page — motion the stylesheet
 *    requested, still running for a visitor who asked for none. It has to be
 *    declared off in the same preference the entrance animation and the tour's
 *    dwell already obey.
 *
 * It reads `www/dist` — the HTML a visitor is served and the stylesheet the build
 * emitted — and skips itself on a checkout that has not built; a flow that must
 * judge the served output sets `GRIDLINE_REQUIRE_BUILT_SITE=1` and then a missing
 * artifact is a failure.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();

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
  /** The `@media` / `@supports` / `@layer` preludes a rule sits inside. */
  context: string[];
  selector: string;
  body: string;
}

/**
 * A small block reader: rule bodies and the at-rule context each one sits in, so
 * a `prefers-reduced-motion` rule can be told apart from the base state and a
 * layered utility from an unlayered site rule. (The same reader the visibility
 * and offer-width contracts carry.)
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

/** One rule body as `property: value` pairs. */
function declarationsOf(body: string): Array<{ property: string; value: string }> {
  return body
    .split(";")
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .map((declaration) => {
      const colon = declaration.indexOf(":");
      return {
        property: declaration.slice(0, colon).trim().toLowerCase(),
        value: declaration
          .slice(colon + 1)
          .replace(/!important/i, "")
          .trim()
          .toLowerCase(),
      };
    });
}

const cssText = servedCss();
const rules = readCss(cssText);

/** Base-state rules — not inside a media query, a `@supports` or a keyframe. */
const baseRules = rules.filter((rule) => rule.context.length === 0);

/** The declaration of `property` in a rule, or `undefined`. */
const declared = (rule: CssRule, property: string) =>
  declarationsOf(rule.body).find((declaration) => declaration.property === property)?.value;

/**
 * The theme tokens the served stylesheet declares, so "opaque" is a measurement
 * rather than a reading of the rule: `#nav`'s background is `var(--bg)`, and what
 * that resolves to is the stylesheet's business, not this test's opinion. The
 * dark theme is `:root` (the site is dark-first) and the light one is
 * `html.light`; both declare the same properties, so either map answers.
 */
function themeTokens(css: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const rule of readCss(css)) {
    if (rule.context.length > 0) continue;
    const selector = rule.selector.replace(/\s+/g, " ").trim();
    if (selector !== ":root" && selector !== "html.light") continue;
    for (const declaration of rule.body.split(";")) {
      const colon = declaration.indexOf(":");
      if (colon === -1) continue;
      const property = declaration.slice(0, colon).trim();
      if (!property.startsWith("--")) continue;
      tokens[property] = declaration.slice(colon + 1).trim();
    }
  }
  return tokens;
}

const TOKENS = themeTokens(cssText);

/** A colour's alpha channel, as a number, resolved through the theme tokens. */
function alphaOf(value: string, depth = 0): number | null {
  const colour = value.trim().toLowerCase();
  if (depth > 4) return null;
  if (colour === "transparent") return 0;

  const token = /^var\((--[a-z0-9-]+)\)$/.exec(colour);
  if (token) {
    const resolved = TOKENS[token[1]];
    return resolved === undefined ? null : alphaOf(resolved, depth + 1);
  }

  const hex = /^#([0-9a-f]{3,8})$/.exec(colour);
  if (hex) {
    const digits = hex[1];
    // Four and eight digits are `#rgba` / `#rrggbbaa`, never opaque: the served
    // stylesheet writes `transparent` back as `#0000`, which is exactly the
    // alpha-0 surface this file has to be able to read.
    if (digits.length === 4) return Number.parseInt(digits.slice(3), 16) / 255;
    if (digits.length === 8) return Number.parseInt(digits.slice(6), 16) / 255;
    if (digits.length === 3 || digits.length === 6) return 1;
    return null;
  }

  const fn = /^(?:rgba?|hsla?)\(([^)]*)\)$/.exec(colour);
  if (fn) {
    const parts = fn[1].split(/[,/]/).map((part) => part.trim()).filter(Boolean);
    if (parts.length < 4) return 1;
    const alpha = parts[3].endsWith("%")
      ? Number.parseFloat(parts[3]) / 100
      : Number.parseFloat(parts[3]);
    return Number.isFinite(alpha) ? alpha : null;
  }

  return null;
}

const describeBuilt = describe.skipIf(!built && !required);

// --- the navigation's surface ---------------------------------------------

/**
 * The rules for one state of the bar: `#nav` alone, or `#nav` with the script's
 * state class. An exact selector, so a descendant (`#nav-menu summary`) or a
 * second component keying on the class is not read as the bar's own surface.
 */
function navRules(rules: CssRule[], state?: "is-scrolled"): CssRule[] {
  const wanted = state === undefined ? "#nav" : `#nav.${state}`;
  return rules.filter((rule) =>
    rule.selector
      .split(",")
      .some((part) => part.trim().replace(/\s+/g, " ") === wanted),
  );
}

/**
 * The alpha of the tint a rule layers over its background: `--a` over `--a` and
 * nothing else, so a gradient that fades or a literal colour cannot pass as a
 * declared tint. `null` when the value is not that shape or does not resolve.
 */
function tintAlpha(value: string): number | null {
  const stops = /^linear-gradient\(\s*var\((--[a-z0-9-]+)\),\s*var\((--[a-z0-9-]+)\)\s*\)$/.exec(
    value.trim().toLowerCase(),
  );
  if (!stops || stops[1] !== stops[2]) return null;
  return alphaOf(`var(${stops[1]})`);
}

/**
 * How opaque the surface a rule paints is, from 0 (nothing) to 1 (opaque): the
 * `background-color` and the tint over it, composited in the order they paint.
 * `null` when the rule declares no background, or one that has no measurable
 * alpha.
 */
function surfaceOpacity(rule: CssRule): number | null {
  const layers: number[] = [];

  const background = declared(rule, "background-color");
  if (background !== undefined) {
    const alpha = alphaOf(background);
    if (alpha === null) return null;
    layers.push(alpha);
  }

  const image = declared(rule, "background-image") ?? declared(rule, "background");
  if (image !== undefined) {
    const alpha = tintAlpha(image);
    if (alpha === null) return null;
    layers.push(alpha);
  }

  if (layers.length === 0) return null;
  return Number((1 - layers.reduce((clear, layer) => clear * (1 - layer), 1)).toFixed(3));
}

describeBuilt("the navigation's surface appears when the page moves", () => {
  it("the build emitted a stylesheet, so a clean run is not an empty read", () => {
    expect(cssText, "the build emitted no stylesheet").not.toBe("");
    expect(baseRules.length, "the served stylesheet has no base-state rule").toBeGreaterThan(0);
  });

  it("paints nothing at the top of the page", () => {
    // The look the design asks for: at rest the bar is chrome over the page, not a
    // panel above it, so the hero runs behind it edge to edge.
    const atRest = navRules(baseRules);
    expect(atRest.length, "no base-state rule targets #nav").toBeGreaterThan(0);

    const surfaces = atRest
      .map((rule) => surfaceOpacity(rule))
      .filter((opacity): opacity is number => opacity !== null);
    expect(
      surfaces.length,
      "#nav declares no background in its base state, so this check would pass while measuring " +
        "nothing — declare the rest state explicitly",
    ).toBeGreaterThan(0);

    for (const opacity of surfaces) {
      expect(
        opacity,
        `the navigation paints a ${opacity} surface at the top of the page — the rest state has to ` +
          "paint nothing, so the hero is not cut by a band across it",
      ).toBe(0);
    }
  });

  it("the state the script switches on is an opaque surface", () => {
    // `landing.js` adds `is-scrolled` once the page has scrolled; that state is
    // where the surface comes from, and it has to be opaque. A tint alone
    // (`--surface-elevated`, 7% white) would be the translucent bar that is
    // legible only by grace of whatever happens to be behind it.
    const scrolled = navRules(baseRules, "is-scrolled");
    expect(scrolled.length, "no rule declares the script's `is-scrolled` state").toBeGreaterThan(0);

    // One selector, and it is the bar's own state: a descendant or a second
    // component keying on the class would put the surface somewhere it was not
    // reviewed.
    for (const rule of baseRules.filter((rule) => rule.selector.includes("is-scrolled"))) {
      expect(rule.selector.replace(/\s+/g, " ").trim()).toMatch(/^#nav\.is-scrolled$/);
    }

    const surfaces = scrolled
      .map((rule) => surfaceOpacity(rule))
      .filter((opacity): opacity is number => opacity !== null);
    expect(
      surfaces.length,
      "#nav.is-scrolled declares no background, so the surface never appears when the page moves",
    ).toBeGreaterThan(0);
    for (const opacity of surfaces) {
      expect(
        opacity,
        `the scrolled navigation's surface is ${opacity} opaque — a translucent bar lets the page's ` +
          "copy read through it",
      ).toBe(1);
    }

    // The hairline is part of the state, and `none` anywhere on the surface would
    // take the background away again, one declaration later.
    for (const rule of scrolled) {
      for (const declaration of declarationsOf(rule.body)) {
        if (!declaration.property.startsWith("background")) continue;
        expect(
          declaration.value,
          `#nav.is-scrolled declares \`${declaration.property}: ${declaration.value}\`, which takes ` +
            "the surface away again",
        ).not.toBe("none");
      }
    }
  });

  it("a visitor without a script is served the surface on every page", () => {
    // The one state the stylesheet cannot express: `is-scrolled` cannot be added
    // without a script, and observing the scroll is what a script is for. So every
    // served page carries a `<noscript>` rule giving the bar its surface — the
    // reviewed rule in `chrome/SiteNav.astro`, reviewed again in
    // `no-js-visibility.test.ts`.
    const pages = readdirSync(DIST, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
      .map((entry) => ({
        page: entry.name,
        html: readFileSync(join(entry.parentPath, entry.name), "utf8"),
      }));
    expect(pages.length, "the build emitted no HTML page").toBeGreaterThan(0);

    for (const { page, html } of pages) {
      // Comments are stripped first: the rule's own explanation names the tags it
      // is not, and a reader that scanned comment text as markup would judge the
      // prose instead of the page.
      const blocks = [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(
        /<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi,
      )].map((match) =>
        [...match[1].matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
          .map((style) => style[1])
          .join("\n"),
      );
      const noscriptRules = blocks.flatMap((block) => readCss(block));

      const surfaces = navRules(noscriptRules)
        .map((rule) => surfaceOpacity(rule))
        .filter((opacity): opacity is number => opacity !== null);
      expect(
        surfaces.length,
        `${page} serves no \`<noscript>\` surface for #nav, so a scriptless visitor scrolls into a ` +
          "transparent bar over the page's copy",
      ).toBeGreaterThan(0);
      for (const opacity of surfaces) {
        expect(opacity, `${page}: the scriptless navigation's surface is ${opacity} opaque`).toBe(1);
      }
    }
  });
});

describeBuilt("reduced motion stops the page scrolling smoothly", () => {
  const reduced = rules.filter((rule) =>
    rule.context.some((context) => /prefers-reduced-motion:\s*reduce/.test(context)),
  );

  it("the stylesheet asks for smooth scrolling in the base state", () => {
    // The pairing is the point: if the base state stopped asking for smooth
    // scrolling the check below would pass while measuring nothing.
    const smooth = baseRules.filter((rule) => declared(rule, "scroll-behavior") === "smooth");
    expect(
      smooth.map((rule) => rule.selector),
      "no base-state rule asks for smooth scrolling, so the reduced-motion rule below has nothing " +
        "to turn off",
    ).toContain("html");
  });

  it("a `prefers-reduced-motion: reduce` block makes in-page jumps instant", () => {
    expect(reduced.length, "no prefers-reduced-motion block in the served stylesheet").toBeGreaterThan(
      0,
    );

    // Scoped to what the preference must cover: the root, or everything. A rule
    // that stopped smooth scrolling on one component would leave every anchor
    // jump (`#download`, `#features`, the roadmap's own links) animating.
    const covering = reduced.filter((rule) =>
      rule.selector
        .split(",")
        .some((part) => ["html", ":root", "html:focus-within", "*"].includes(part.trim())),
    );
    const values = covering
      .map((rule) => declared(rule, "scroll-behavior"))
      .filter((value): value is string => value !== undefined);

    expect(
      values,
      "prefers-reduced-motion: reduce never declares `scroll-behavior`, so anchor jumps still " +
        "animate for a visitor who asked for less motion",
    ).not.toEqual([]);
    for (const value of values) {
      expect(["auto", "initial", "inherit", "unset"], `scroll-behavior: ${value} is still smooth`).toContain(
        value,
      );
    }
  });
});
