import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { faqItems } from "../data/faq";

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
const required = process.env.GRIDLINE_REQUIRE_BUILT_SITE === "1";

const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DIST = join(WWW_ROOT, "dist");
const BUILT_INDEX = join(DIST, "index.html");
const built = existsSync(BUILT_INDEX);

const BUILD_HINT =
  "the built site is missing — run `bun run build:www` before the tests (this file " +
  "must judge the served markup and stylesheet, not the source templates)";

const builtIndexHtml = built ? readFileSync(BUILT_INDEX, "utf8") : "";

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

/** Declarations that take an element out of the first painted frame. */
function hidingDeclarations(rules: CssRule[]): HidingDeclaration[] {
  const HIDING = /^(?:opacity|visibility|display|content-visibility)$/;
  const HIDDEN = /^(?:0|0?\.0+|none|hidden)$/;
  const found: HidingDeclaration[] = [];

  for (const rule of rules) {
    for (const declaration of rule.body.split(";")) {
      const [rawProperty, ...rest] = declaration.split(":");
      if (!rawProperty || rest.length === 0) continue;
      const property = rawProperty.trim().toLowerCase();
      const value = rest.join(":").replace(/!important/i, "").trim().toLowerCase();
      if (!HIDING.test(property)) continue;
      // Zero spacing/opacity *transitions* (`transition: opacity 0s`) are not
      // this; only a declared state is.
      if (!HIDDEN.test(value)) continue;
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
      "the theme toggle's sun/moon glyph pair (one of the two is always the current icon) and " +
      "the breakpoint swap that shows the demo replica on desktop and its compact form on mobile",
  },
  {
    scope: "media",
    selector: ".md:hidden",
    property: "display",
    value: "none",
    reason: "the responsive half of that same breakpoint swap, applied inside a media query",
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
  {
    scope: "base",
    selector: ".opacity-0",
    property: "opacity",
    value: "0",
    reason:
      "the closed state of the demo replica's search row, which the visitor opens with the " +
      "replica's own search control",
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

// --- assertions ------------------------------------------------------------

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
    // halves of the same workaround; neither has anything to undo now.
    expect(builtIndexHtml).not.toMatch(/<noscript[\s>]/i);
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
