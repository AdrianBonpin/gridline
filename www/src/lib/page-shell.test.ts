import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The page shell and voice: **the frame the page lives in, judged on the
 * served artifact.**
 *
 * Four properties this file owns, none of which a visual pass can prove:
 *
 * 1. **One heading outline per page.** Exactly one `<h1>`, sections beneath it,
 *    no level skipped — on `/`, `/changelog`, `/roadmap` and `/404`, because the
 *    footer is shared chrome and a skipped level there is a skipped level
 *    everywhere.
 * 2. **The approved section order, each section once, with the anchors that
 *    other pages and the marketing copy link to still resolving with scripts
 *    blocked** (`#features`, `#download`, `#faq`).
 * 3. **Chrome that only offers destinations that exist.** Nav and footer point
 *    at routes the site serves (or at the approved roadmap route, which ticket
 *    08 creates — the link target is asserted, not the page's presence today)
 *    and every in-page anchor they use resolves in the served home page.
 * 4. **One voice, and it is tea.** The footer signs off with `Steeped in tea.`
 *    and every support link carries 🍵; no coffee wording or glyph survives
 *    anywhere in the built pages or the site's own sources.
 *
 * It also asserts the structure that keeps the *next* ticket cheap: every
 * section is rendered from its own module under `src/components/sections/`, and
 * `index.astro` composes them without carrying a section's markup itself — so a
 * later ticket replaces one section by editing one file.
 *
 * Like the visibility contract, this reads `www/dist` and skips itself on a
 * checkout that has not built; a flow that must judge the served output sets
 * `GRIDLINE_REQUIRE_BUILT_SITE=1` and then a missing build is a failure.
 */
const required = process.env.GRIDLINE_REQUIRE_BUILT_SITE === "1";

const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DIST = join(WWW_ROOT, "dist");
const BUILT_INDEX = join(DIST, "index.html");
const built = existsSync(BUILT_INDEX);

const BUILD_HINT =
  "the built site is missing — run `bun run build:www` before the tests (this file " +
  "judges the served markup, not the source templates)";

/** Every page the site publishes, with the route a reader reaches it by. */
const PAGES = [
  { route: "/", file: "index.html" },
  { route: "/changelog", file: "changelog/index.html" },
  { route: "/roadmap", file: "roadmap/index.html" },
  { route: "/404", file: "404.html" },
] as const;

const readPage = (file: string) => readFileSync(join(DIST, file), "utf8");

/**
 * The approved page shape, in order (spec → Implementation Decisions → Page
 * shape), minus the sections later tickets create: the guided tour inside the
 * hero, the pinned feature timeline (14). A section that is not built yet
 * cannot be asserted, so this is compared as an ordered subsequence — but every
 * section that *is* served has to appear exactly once and in this order.
 */
const APPROVED_SECTION_ORDER = ["hero", "download", "features", "oss", "faq"] as const;

/**
 * The internal destinations the navigation and the footer may offer. Everything
 * the site serves today, plus `/roadmap` — the approved destination for the
 * roadmap link, which ticket 08 creates (this ticket only moves the link from
 * the GitHub file to that route). An external destination (the repository, the
 * issue tracker, the socials, the tip jar) is not this site's route namespace
 * and is only required to be a well-formed URL.
 */
const APPROVED_INTERNAL_DESTINATIONS = [
  "/",
  "/#download",
  "/#features",
  "/#faq",
  "/changelog",
  "/roadmap",
] as const;

/** The in-page anchors the rest of the site links to, and which must resolve. */
const REQUIRED_ANCHORS = ["features", "download", "faq"] as const;

const stripComments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "");

function region(html: string, tag: string): string {
  const match = new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`).exec(stripComments(html));
  expect(match, `the served page has no <${tag}> element`).not.toBeNull();
  return match?.[0] ?? "";
}

function hrefs(markup: string): string[] {
  return [...markup.matchAll(/href=["']([^"']*)["']/g)].map((match) => match[1]);
}

/** Every heading level in document order. */
function headingLevels(html: string): number[] {
  return [...stripComments(html).matchAll(/<h([1-6])\b/gi)].map((match) => Number(match[1]));
}

const builtIndexHtml = built ? readPage("index.html") : "";

/** The site's own text sources: the pages, layouts, components and scripts it ships. */
function siteTextSources(): { path: string; text: string }[] {
  const sources: { path: string; text: string }[] = [];

  for (const entry of readdirSync(join(WWW_ROOT, "src"), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const absolute = join(entry.parentPath, entry.name);
    if (!/\.(astro|ts|tsx)$/.test(absolute) || /\.test\.tsx?$/.test(absolute)) continue;
    sources.push({ path: absolute, text: readFileSync(absolute, "utf8") });
  }
  for (const entry of readdirSync(join(WWW_ROOT, "public"), { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
    sources.push({ path: join(WWW_ROOT, "public", entry.name), text: readFileSync(join(WWW_ROOT, "public", entry.name), "utf8") });
  }
  for (const entry of readdirSync(join(WWW_ROOT, "scripts"), { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(mjs|js)$/.test(entry.name)) continue;
    const absolute = join(WWW_ROOT, "scripts", entry.name);
    sources.push({ path: absolute, text: readFileSync(absolute, "utf8") });
  }

  return sources.sort((a, b) => a.path.localeCompare(b.path));
}

const siteSources = siteTextSources();

/**
 * Coffee, in the words and the glyph a page can carry. `\blatte\b` is bounded
 * because "flattens" is an ordinary English word this site uses; `brew` is not
 * on the list at all because "Homebrew" is the name of a package manager.
 */
const COFFEE = /\bcoffee\b|\bcaffeine\b|cappuccino|espresso|\blatte\b|\bmocha\b|caf[eé]\b|☕/i;

describe.skipIf(!built && !required)("the served pages have one hierarchical heading outline", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  for (const page of PAGES) {
    it(`${page.route} has exactly one h1, first, with no level skipped`, () => {
      const html = readPage(page.file);
      const levels = headingLevels(html);

      expect(levels.length, `${page.route} renders no heading at all`).toBeGreaterThan(0);
      expect(
        levels.filter((level) => level === 1),
        `${page.route} must have exactly one <h1>`,
      ).toHaveLength(1);
      expect(levels[0], `${page.route} starts its outline at an <h${levels[0]}>, not an <h1>`).toBe(1);

      // No level skipped: a heading may be the same level as the one before it,
      // one deeper, or any number shallower — never more than one deeper.
      for (let index = 1; index < levels.length; index += 1) {
        const previous = levels[index - 1];
        const current = levels[index];
        expect(
          current <= previous + 1,
          `${page.route} jumps from <h${previous}> to <h${current}>, skipping a level ` +
            `(${headingLevels(html).length} headings in the page)`,
        ).toBe(true);
      }
    });
  }
});

describe.skipIf(!built && !required)("the home page is one scroll of sections in the approved order", () => {
  it("serves every approved section, exactly once, in order", () => {
    const positions = APPROVED_SECTION_ORDER.map((id) => ({
      id,
      count: (builtIndexHtml.match(new RegExp(`id="${id}"`, "g")) ?? []).length,
      at: builtIndexHtml.indexOf(`id="${id}"`),
    }));

    for (const section of positions) {
      expect(section.count, `the home page has ${section.count} elements with id="${section.id}"`).toBe(1);
    }

    const order = positions.map((section) => section.at);
    expect(
      order,
      `the sections are not in the approved order (hero → build offer → feature → open source → FAQ): ${positions
        .map((section) => `#${section.id}`)
        .join(", ")}`,
    ).toEqual([...order].sort((a, b) => a - b));
  });

  it("resolves every in-page anchor with scripts blocked", () => {
    for (const anchor of REQUIRED_ANCHORS) {
      expect(builtIndexHtml, `#${anchor} does not resolve in the served page`).toContain(`id="${anchor}"`);
    }
  });

  it("indexes the FAQ it shows: the crawled questions are the served ones, in order", () => {
    // The page is indexed as it reads: a structured-data question that is not a
    // visible question (or is worded differently) is a crawler reading a page
    // the visitor never saw.
    const served = [
      ...builtIndexHtml.matchAll(/class="faq-summary"[^>]*>\s*<span>([\s\S]*?)<\/span>/g),
    ].map((match) => match[1].trim());
    expect(served.length, "the served page has no FAQ summaries").toBeGreaterThan(0);

    const crawled = [...builtIndexHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map((match) => JSON.parse(match[1]) as { "@type": string; mainEntity?: { name: string }[] })
      .filter((entry) => entry["@type"] === "FAQPage")
      .flatMap((entry) => entry.mainEntity ?? [])
      .map((question) => question.name.trim());

    expect(crawled, "the structured data disagrees with the FAQ the page shows").toEqual(served);
  });

  it("renders each section from its own module, and index.astro only composes them", () => {
    const sectionsDir = join(WWW_ROOT, "src", "components", "sections");
    expect(existsSync(sectionsDir), "there is no src/components/sections/ directory").toBe(true);

    const modules = readdirSync(sectionsDir).filter((name) => name.endsWith(".astro"));
    const indexSource = readFileSync(join(WWW_ROOT, "src", "pages", "index.astro"), "utf8");

    for (const id of APPROVED_SECTION_ORDER) {
      const declaring = modules.filter((name) =>
        readFileSync(join(sectionsDir, name), "utf8").includes(`id="${id}"`),
      );
      expect(
        declaring,
        `id="${id}" must be declared by exactly one module under src/components/sections/ — ` +
          `a section that a later ticket cannot replace by editing one file is the defect this catches`,
      ).toHaveLength(1);
    }

    // Every section module is composed by the page, so a module that exists but
    // is not rendered fails here rather than shipping nothing.
    for (const name of modules) {
      const component = name.replace(/\.astro$/, "");
      expect(
        indexSource.includes(`<${component}`),
        `src/components/sections/${name} is never rendered by index.astro`,
      ).toBe(true);
    }

    // The page composes; a section's markup belongs to the section's module.
    expect(indexSource, "index.astro still carries section markup; compose modules instead").not.toMatch(
      /<section\b|<header\b/,
    );
  });
});

describe.skipIf(!built && !required)("the navigation and footer offer only destinations that exist", () => {
  it("every internal destination is a route the site serves", () => {
    const chrome = `${region(builtIndexHtml, "nav")}\n${region(builtIndexHtml, "footer")}`;
    const destinations = hrefs(chrome);

    expect(destinations.length, "nav and footer offer no destination at all").toBeGreaterThan(0);

    for (const destination of destinations) {
      const external = /^(?:https?:|mailto:|tel:)/.test(destination);
      expect(
        destination === "" || external || (APPROVED_INTERNAL_DESTINATIONS as readonly string[]).includes(destination),
        `nav/footer link "${destination}" is not a route the site serves — approved: ${APPROVED_INTERNAL_DESTINATIONS.join(", ")}`,
      ).toBe(true);
    }
  });

  it("every in-page anchor the chrome uses resolves in the served page", () => {
    const chrome = `${region(builtIndexHtml, "nav")}\n${region(builtIndexHtml, "footer")}`;

    for (const destination of hrefs(chrome)) {
      const anchor = /^\/#(.+)$/.exec(destination)?.[1];
      if (!anchor) continue;
      expect(
        builtIndexHtml,
        `the chrome links to ${destination}, but the home page serves no element with id="${anchor}"`,
      ).toContain(`id="${anchor}"`);
    }
  });

  it("reaches the roadmap from the navigation and from the footer", () => {
    // `/roadmap` is created by ticket 08 (blocked by this one), so what is
    // asserted here is the approved destination, not the page's existence.
    expect(hrefs(region(builtIndexHtml, "nav")), "the navigation does not reach the roadmap").toContain(
      "/roadmap",
    );
    expect(hrefs(region(builtIndexHtml, "footer")), "the footer does not reach the roadmap").toContain(
      "/roadmap",
    );
  });
});

describe.skipIf(!built && !required)("the chrome's controls are served on every page", () => {
  for (const page of PAGES) {
    it(`${page.route} loads the script behind the theme toggle`, () => {
      // The toggle button is shared chrome, so the script that operates it has
      // to be too: on a page that served the button without the script the
      // control is inert and its icon is the theme the visitor did not choose.
      const html = readPage(page.file);
      expect(html, `${page.route} renders the theme toggle without the script that drives it`).toMatch(
        /<script\b[^>]*src="\/landing\.js"/,
      );
    });
  }

  it("the nav's download destination works from a page with no #download section", () => {
    // The chrome rewires `[data-download]` links on load, so the fallback a Mac
    // or Linux visitor gets has to be an absolute route — a bare `#download`
    // would be a no-op on /changelog and /404.
    const landing = readFileSync(join(WWW_ROOT, "public", "landing.js"), "utf8");
    expect(landing, "the download choices route is page-relative").toContain('"\/#download"');
  });
});

describe.skipIf(!built && !required)("the site's voice is tea", () => {
  for (const page of PAGES) {
    it(`${page.route} signs off in tea and puts the same glyph on the support link`, () => {
      const footer = region(readPage(page.file), "footer");

      expect(footer, "the footer sign-off is not the approved line").toContain("Steeped in tea.");
      expect(footer, "the footer still carries the retired sign-off").not.toContain("Coffee-powered");

      const links = [...footer.matchAll(/<(a)\b[^>]*href=["'](https:\/\/ko-fi\.com\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/g)];
      expect(links.length, `${page.route} has no support link in its footer`).toBeGreaterThan(0);
      for (const link of links) {
        expect(link[3], `the support link (${link[2]}) does not carry the tea glyph`).toContain("🍵");
      }
    });
  }

  it("every support link on the home page carries the tea glyph", () => {
    const links = [
      ...builtIndexHtml.matchAll(/<a\b[^>]*href=["'](https:\/\/ko-fi\.com\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/g),
    ];
    expect(links.length, "the home page has fewer support links than it used to").toBeGreaterThanOrEqual(2);
    for (const link of links) {
      expect(link[2], `the support link (${link[1]}) does not carry the tea glyph`).toContain("🍵");
    }
  });

  it("leaves no coffee wording or glyph in the served pages", () => {
    const pages = readdirSync(DIST, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
      .map((entry) => join(entry.parentPath, entry.name));

    expect(pages.length, "the build emitted no HTML").toBeGreaterThan(0);
    for (const page of pages) {
      const found = COFFEE.exec(readFileSync(page, "utf8"));
      expect(found?.[0], `${page.replace(`${WWW_ROOT}/`, "")} still says ${found?.[0]}`).toBeUndefined();
    }
  });

  it("leaves no coffee wording or glyph in the site's own sources", () => {
    expect(siteSources.length, "no site sources were read").toBeGreaterThan(5);
    for (const source of siteSources) {
      const found = COFFEE.exec(source.text);
      expect(
        found?.[0],
        `${source.path.replace(`${WWW_ROOT}/`, "")} still says ${found?.[0]} — the sign-off is tea`,
      ).toBeUndefined();
    }
  });
});
