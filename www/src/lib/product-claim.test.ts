import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import product from "../data/product.json";
import { buildOgCard } from "../../scripts/og-card.mjs";

/**
 * One product claim, one theme mechanism.
 *
 * **The claim.** The site states what Gridline is in four places that used to be
 * maintained by hand and could therefore disagree: the layout's default
 * description (`<meta name="description">` and the OpenGraph/Twitter tags built
 * from it), the structured data's `description` on both `SoftwareApplication`
 * and `Product`, and the tagline baked into the social preview image by
 * `scripts/generate-og.mjs`. There is now one source — `src/data/product.json` —
 * and this file proves every consumer reads it rather than restating it, on the
 * served page *and* in the script that draws the image. A source that grows a
 * second copy of the sentence fails here.
 *
 * **The theme.** A returning visitor's choice has to be on `<html>` before the
 * first paint, or the page flashes the other theme while a deferred script
 * loads. The mechanism is a classic (non-module, non-deferred) inline script in
 * `<head>`: it runs while the parser is still in the head, so the class is set
 * before the body — and therefore before anything is painted. This file proves
 * the mechanism rather than promising it: it parses the served page with jsdom,
 * seeds `localStorage` *before* parsing, and asserts the class is already on
 * `<html>` once the parse completes. A script that moved to `defer`, to a
 * module, or to `landing.js` fails here.
 */
const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DIST = join(WWW_ROOT, "dist");
const BUILT_INDEX = join(DIST, "index.html");
const built = existsSync(BUILT_INDEX);

const required = process.env.GRIDLINE_REQUIRE_BUILT_SITE === "1";

const BUILD_HINT =
  "the built site is missing — run `bun run build:www` before the tests (this file " +
  "judges the served markup, not the source templates)";

const builtIndexHtml = built ? readFileSync(BUILT_INDEX, "utf8") : "";
const layoutSource = readFileSync(join(WWW_ROOT, "src", "layouts", "Layout.astro"), "utf8");
const indexSource = readFileSync(join(WWW_ROOT, "src", "pages", "index.astro"), "utf8");
const ogScript = readFileSync(join(WWW_ROOT, "scripts", "generate-og.mjs"), "utf8");
const landingScript = readFileSync(join(WWW_ROOT, "public", "landing.js"), "utf8");

const describeBuilt = describe.skipIf(!built && !required);

/** Every string a satori element tree renders, in document order. */
function renderedText(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) renderedText(child, out);
    return out;
  }
  const children = (node as { props?: { children?: unknown } } | null)?.props?.children;
  if (children !== undefined) renderedText(children, out);
  return out;
}

describe("the product claim has exactly one source", () => {
  it("declares the claim once, as data", () => {
    expect(product.name).toBe("Gridline");
    expect(typeof product.description).toBe("string");
    expect(product.description.length).toBeGreaterThan(40);
    expect(product.description.trim()).toBe(product.description);
  });

  it("is read by the layout, the page and the preview script rather than restated", () => {
    for (const [name, source] of [
      ["src/layouts/Layout.astro", layoutSource],
      ["src/pages/index.astro", indexSource],
      ["scripts/generate-og.mjs", ogScript],
    ] as const) {
      expect(source, `${name} does not read the product claim from src/data/product.json`).toContain(
        "product.json",
      );
      expect(
        source,
        `${name} restates the claim instead of reading it — that is the drift this test exists to stop`,
        ).not.toContain("No paywalls, no tab limits");
    }
  });

  it("is what the preview image renders", () => {
    const text = renderedText(buildOgCard(product));
    expect(text, "the social preview does not render the product name").toContain(product.name);
    expect(
      text,
      "the social preview does not render the shared description — regenerate www/public/og.png",
    ).toContain(product.description);

    // The committed image is the artifact the prebuild regenerates; the tagline
    // cannot be read back out of a PNG, so what is checked here is that the
    // image exists and is the size the card is drawn at.
    const png = readFileSync(join(WWW_ROOT, "public", "og.png"));
    expect(png.subarray(1, 4).toString("ascii"), "www/public/og.png is not a PNG").toBe("PNG");
    expect(png.readUInt32BE(16), "the preview image is not 1200px wide").toBe(1200);
    expect(png.readUInt32BE(20), "the preview image is not 630px tall").toBe(630);
  });
});

describeBuilt("the served page states that one claim everywhere", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("the default description, the social tags and the structured data agree", () => {
    const meta = (attribute: string, key: string) =>
      new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="([^"]*)"`).exec(builtIndexHtml)?.[1];

    expect(meta("name", "description"), "the served page has no description").toBe(product.description);
    expect(meta("property", "og:description")).toBe(product.description);
    expect(meta("name", "twitter:description")).toBe(product.description);

    const structured = [...builtIndexHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map((match) => JSON.parse(match[1]) as { "@type": string; description?: string })
      .filter((entry) => entry.description !== undefined);

    expect(
      structured.map((entry) => entry["@type"]).sort(),
      "the structured data no longer carries a description on both the app and the product",
    ).toEqual(["Product", "SoftwareApplication"]);
    for (const entry of structured) {
      expect(entry.description, `the ${entry["@type"]} structured data disagrees with the page`).toBe(
        product.description,
      );
    }
  });

  it("the page itself makes the same claim", () => {
    // The description must not describe a product the page does not show.
    const served = builtIndexHtml.toLowerCase();
    expect(served, "the description promises no paywalls and the page does not say so").toContain(
      "no paywalls",
    );
    for (const database of ["postgresql", "mysql", "sqlite", "redis"]) {
      expect(served, `the description names ${database} and the page does not`).toContain(database);
    }
  });
});

/**
 * The theme mechanism, proved on the served document. `localStorage` and
 * `matchMedia` are seeded *before* the parser runs, so the assertions describe
 * what a returning visitor gets on their first frame rather than what happens
 * after a deferred script eventually loads.
 */
describeBuilt("a returning visitor's theme is applied before first paint", () => {
  type SystemTheme = "light" | "dark";

  function parse(input: { stored: string | null; system: SystemTheme }): Document {
    return new JSDOM(builtIndexHtml, {
      url: "https://getgridline.app/",
      runScripts: "dangerously",
      beforeParse(window) {
        window.localStorage.setItem("gridline-theme", input.stored ?? "");
        if (input.stored === null) window.localStorage.removeItem("gridline-theme");
        window.matchMedia = ((query: string) => ({
          matches: /prefers-color-scheme:\s*light/.test(query) ? input.system === "light" : input.system === "dark",
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        })) as unknown as typeof window.matchMedia;
      },
    }).window.document;
  }

  const isLight = (document: Document) => document.documentElement.classList.contains("light");

  it("restores a stored light theme", () => {
    expect(isLight(parse({ stored: "light", system: "dark" }))).toBe(true);
  });

  it("restores a stored dark theme", () => {
    expect(isLight(parse({ stored: "dark", system: "light" }))).toBe(false);
  });

  it("follows the system when the visitor has not chosen", () => {
    expect(isLight(parse({ stored: null, system: "light" }))).toBe(true);
    expect(isLight(parse({ stored: null, system: "dark" }))).toBe(false);
  });

  it("is applied by a classic inline script in the head, not by the deferred script", () => {
    const head = /<head>([\s\S]*?)<\/head>/i.exec(builtIndexHtml)?.[1] ?? "";
    expect(head, "the served page has no head").not.toBe("");

    const scripts = [...head.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    const themeScript = scripts.find((match) => match[2].includes("gridline-theme"));

    expect(
      themeScript,
      "no inline script in the head sets the theme — a deferred script paints the wrong theme first",
    ).toBeDefined();
    const attributes = themeScript?.[1] ?? "";
    expect(attributes, "the theme script loads an external file").not.toMatch(/\bsrc=/);
    expect(attributes, "a deferred script runs after the first paint").not.toMatch(/\bdefer\b|\basync\b/);
    expect(attributes, "a module script is deferred by default").not.toMatch(/type=["']module["']/);

    // The script has to come before the body, or it is not before the paint.
    const themeAt = builtIndexHtml.indexOf(themeScript?.[0] ?? "\u0000");
    expect(themeAt).toBeGreaterThan(-1);
    expect(themeAt, "the theme script runs after the body has started").toBeLessThan(
      builtIndexHtml.search(/<body\b/),
    );

    // The toggle in landing.js writes the same key and the same class token, so
    // the two halves of the mechanism cannot drift apart.
    expect(landingScript, "landing.js no longer persists the theme choice").toContain("gridline-theme");
    expect(themeScript?.[2]).toContain("gridline-theme");
    expect(themeScript?.[2]).toContain("light");
  });
});
