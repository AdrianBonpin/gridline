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
 * 1. **The fixed navigation carries its own surface before any script runs.** It
 *    is `fixed`, so the moment a visitor scrolls it sits over the page's copy —
 *    and it used to have no background at all until `landing.js` added one. With
 *    scripting off it computed `rgba(0, 0, 0, 0)` with `backdrop-filter: none`,
 *    and the page's body text printed straight through the wordmark and the four
 *    links on every page. That is the page's own rule broken on its chrome: a
 *    reader must not need a script to be able to read. The base state is opaque
 *    in the stylesheet, and the script may only *add* to it.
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

/** Whether a colour value paints anything at all. */
const paintsNothing = (value: string) =>
  value === "transparent" || /^(?:rgba|hsla)\([^)]*[,/]\s*0\s*\)$/.test(value);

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
    if (digits.length === 3 || digits.length === 4) return 1;
    if (digits.length === 6) return 1;
    if (digits.length === 8) return Number.parseInt(digits.slice(6), 16) / 255;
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

describeBuilt("the navigation carries its surface without a script", () => {
  it("the build emitted a stylesheet, so a clean run is not an empty read", () => {
    expect(cssText, "the build emitted no stylesheet").not.toBe("");
    expect(baseRules.length, "the served stylesheet has no base-state rule").toBeGreaterThan(0);
  });

  it("declares an opaque background for #nav in the base state", () => {
    // The defect: with scripting off, `#nav` computed `rgba(0, 0, 0, 0)` — every
    // one of these assertions was false — and the page's text read through the
    // bar. A surface that depends on a script is the page's own rule broken on its
    // chrome, so the base state has to paint, and it has to paint *opaque*: a
    // translucent panel with nothing behind it is the same see-through bar.
    const navRules = baseRules.filter((rule) =>
      rule.selector.split(",").some((part) => /^#nav(?:\.|$|\s|:)/.test(part.trim())),
    );
    expect(navRules.length, "no base-state rule targets #nav").toBeGreaterThan(0);

    const background = navRules
      .map((rule) => declared(rule, "background-color"))
      .filter((value): value is string => value !== undefined);
    expect(
      background.length,
      "#nav declares no background-color in its base state, so a scriptless visitor gets a " +
        "transparent bar over the page's copy",
    ).toBeGreaterThan(0);

    for (const value of background) {
      // A token, never a literal (DESIGN.md → Colour), and never a value that
      // paints nothing at all.
      expect(value, `#nav's base background is ${value}, which is not a token`).toMatch(
        /^var\(--[a-z0-9-]+\)$/,
      );
      expect(paintsNothing(value), `#nav's base background paints nothing: ${value}`).toBe(false);
    }

    // The tint it layers over that background, if any: a declared token pair and
    // nothing else. Read as the second layer, because the two together are what
    // has to be opaque — a `--surface` (4% white) alone is precisely the
    // translucent bar the script used to add.
    const tints = navRules
      .map((rule) => declared(rule, "background-image"))
      .filter((value): value is string => value !== undefined);
    const tintAlphas = tints.map((value) => {
      const stops = /^linear-gradient\(\s*var\((--[a-z0-9-]+)\),\s*var\((--[a-z0-9-]+)\)\s*\)$/.exec(
        value,
      );
      expect(stops, `#nav layers something other than a declared tint: ${value}`).not.toBeNull();
      expect(stops?.[1], `#nav's tint is not one colour: ${value}`).toBe(stops?.[2]);
      const alpha = alphaOf(`var(${stops?.[1] ?? ""})`);
      expect(alpha, `#nav's tint ${value} does not resolve to a colour`).toBeTypeOf("number");
      return alpha as number;
    });

    // Alpha compositing, in order: what the visitor sees behind the wordmark.
    const baseAlpha = alphaOf(background[0]);
    expect(baseAlpha, `#nav's base background ${background[0]} does not resolve to a colour`).toBeTypeOf(
      "number",
    );
    const alpha = [baseAlpha as number, ...tintAlphas].reduce(
      (clear, layer) => clear * (1 - layer),
      1,
    );
    expect(
      Number((1 - alpha).toFixed(3)),
      `the navigation's base surface is ${(1 - alpha).toFixed(3)} opaque — a translucent bar is the ` +
        "see-through defect this rule exists to close",
    ).toBe(1);
  });

  it("does not depend on the script's state class for that surface", () => {
    // The script adds `is-scrolled`; the *base* state may not need it. If it did,
    // a scriptless visitor would be back to a transparent bar the moment they
    // scrolled.
    const scrolled = baseRules.filter((rule) => rule.selector.includes("is-scrolled"));
    expect(scrolled.length, "no rule declares the script's `is-scrolled` enhancement").toBeGreaterThan(
      0,
    );
    for (const rule of scrolled) {
      expect(rule.selector.replace(/\s+/g, " ").trim()).toMatch(/^#nav\.is-scrolled$/);
    }

    // The scripted state may change the tint or the hairline, never remove a
    // background the base state declared: `background: none` here would be the
    // same transparent bar, one class later.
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
