import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { changelogEntries } from "../data/changelog";
import { renderInlineMarkdown } from "./inlineMarkdown";
import {
  BUILT_CHANGELOG,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * The changelog page, judged on the served artifact.
 *
 * The highlights in `src/data/changelog.ts` are written in Markdown — inline code,
 * links, the occasional emphasis — and the page used to render each string as a
 * single text node, so a reader got literal `[SECURITY.md](https://…)` and stray
 * backticks, with one 424px unbreakable token in a 292px column scrolling the
 * whole page sideways on a phone (`documentElement.scrollWidth` 473 against 390,
 * measured at 390×844 before this contract existed).
 *
 * So this file holds the page to what a reader is served, and it derives its
 * expectations from the data rather than restating them:
 *
 * 1. **No Markdown reaches a reader.** No literal `](`, no backtick, no `**`.
 * 2. **Every link in the data is an anchor** pointing where the data points, with
 *    `rel="noopener"`; every code span is a `<code>`.
 * 3. **Long tokens wrap.** The highlight list carries the `wrap-anywhere` utility
 *    and the served stylesheet declares it, because `overflow-wrap` is inherited —
 *    the assertion a DOM can make. A DOM cannot lay text out: the layout half is
 *    confirmed in a browser (390×844: `documentElement.scrollWidth === clientWidth
 *    === 390`, with no element wider than its own client box), and the test below
 *    records what a browser must confirm rather than pretending to measure it.
 *
 * Like the other built-HTML contracts this reads `www/dist` and skips itself on a
 * checkout that has not built; a flow that must judge the served output sets
 * `GRIDLINE_REQUIRE_BUILT_SITE=1` and then a missing build is a failure.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage(BUILT_CHANGELOG);
const builtHtml = readBuiltPage(BUILT_CHANGELOG);

const stripComments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "");

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

/** Text as a reader sees it: tags removed, entities decoded. */
function visibleText(html: string): string {
  return stripComments(html)
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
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

interface ServedLink {
  href: string;
  attributes: string;
  text: string;
}

/** Every anchor the page serves, with its attributes and its text. */
function anchors(html: string): ServedLink[] {
  return [
    ...stripComments(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g),
  ].map((match) => ({
    attributes: match[1],
    href: /href="([^"]*)"/.exec(match[1])?.[1] ?? "",
    text: visibleText(match[2]).trim(),
  }));
}

const highlights = changelogEntries.flatMap((entry) => entry.highlights);

/** The links the data declares, in the order the page renders them. */
const dataLinks = highlights.flatMap((highlight) =>
  [...highlight.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)].map((match) => ({
    text: match[1],
    href: match[2],
  })),
);

/** The inline code spans the data declares. */
const dataCodeSpans = [...new Set(highlights.flatMap((highlight) =>
  [...highlight.matchAll(/`([^`]+)`/g)].map((match) => match[1]),
))];

/** Every stylesheet the build emitted, as one document. */
function servedCss(): string {
  const assets = join(DIST, "_astro");
  return readdirSync(assets)
    .filter((name) => name.endsWith(".css"))
    .map((name) => readFileSync(join(assets, name), "utf8"))
    .join("\n");
}

/**
 * The page's own content, without the shared chrome. Every assertion below is
 * about the changelog's prose; the nav and footer are the frame, they carry their
 * own lists and links, and judging them here would fail on markup this ticket does
 * not own.
 */
function mainOf(html: string): string {
  const stripped = stripComments(html);
  const start = stripped.indexOf("<main");
  const end = stripped.lastIndexOf("</main>");
  return start === -1 || end === -1 ? "" : stripped.slice(start, end);
}

const servedPage = built ? mainOf(builtHtml) : "";
const servedText = visibleText(servedPage);
const servedAnchors = anchors(servedPage);
const css = built ? servedCss() : "";

const LONGEST_UNBREAKABLE = Math.max(
  ...highlights.map((highlight) =>
    Math.max(
      ...visibleText(renderInlineMarkdown(highlight))
        .split(/\s+/)
        .map((token) => token.length),
    ),
  ),
);

describe.skipIf(!built && !required)("the changelog serves prose, not Markdown", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_CHANGELOG} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("has highlights to render at all", () => {
    // A page that rendered nothing would satisfy every assertion below.
    expect(highlights.length).toBeGreaterThan(10);
    expect(dataLinks.length, "the data declares no link, so the link checks prove nothing").toBeGreaterThan(0);
    expect(dataCodeSpans.length, "the data declares no code span").toBeGreaterThan(0);
  });

  it("leaves no link syntax in the text a reader sees", () => {
    expect(servedText, "the page still serves a literal Markdown link").not.toContain("](");
    expect(servedText, "the page still serves an unfinished link").not.toContain("[");
  });

  it("leaves no code-span delimiter or emphasis marker in the text a reader sees", () => {
    expect(servedText, "the page still serves a literal backtick").not.toContain("`");

    // Asterisks that are genuinely part of a token (`pg_get_*def`, `/*! … */`)
    // are fine; a surviving pair is Markdown that was not rendered.
    expect(servedText, "the page still serves literal emphasis").not.toMatch(/\*\*[^*]+\*\*/);
  });

  it("renders every code span the data declares as code", () => {
    for (const span of dataCodeSpans) {
      const escaped = span
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
      expect(servedPage, `the code span \`${span}\` is not served as <code>`).toContain(
        `<code>${escaped}</code>`,
      );
    }
  });

  it("renders every link the data declares as an anchor with its own text", () => {
    for (const link of dataLinks) {
      const served = servedAnchors.find((anchor) => anchor.href === link.href);
      expect(served, `the page serves no anchor to ${link.href}`).toBeDefined();
      expect(served?.text, `the anchor to ${link.href} does not carry its text`).toContain(link.text);
    }
  });

  it("opens a link it serves in its own tab, without a handle on this one", () => {
    for (const link of dataLinks) {
      const served = servedAnchors.find((anchor) => anchor.href === link.href);

      expect(served?.attributes, `${link.href} does not carry rel="noopener"`).toContain(
        'rel="noopener"',
      );
      expect(served?.attributes, `${link.href} does not open in its own tab`).toContain(
        'target="_blank"',
      );
    }
  });

  it("makes a link identifiable as one, rather than body text", () => {
    for (const link of dataLinks) {
      const served = servedAnchors.find((anchor) => anchor.href === link.href);

      expect(served?.attributes, `${link.href} is served with no styling`).toContain("underline");
    }
  });
});

describe.skipIf(!built && !required)("a long token wraps instead of widening the page", () => {
  it("puts the wrap rule on the list that holds the highlights", () => {
    const lists = [...servedPage.matchAll(/<ul\b([^>]*)>/g)].map((match) => match[1]);

    expect(lists.length, "the page serves no highlight list").toBeGreaterThan(0);
    for (const attributes of lists) {
      expect(
        attributes,
        "a highlight list is served without `wrap-anywhere`, so one long token can widen the page",
      ).toContain("wrap-anywhere");
    }
  });

  it("declares the rule in the served stylesheet, where inheritance carries it", () => {
    // `overflow-wrap` is inherited, which is why the class is on the list rather
    // than on each `<code>`: one declaration covers every token inside it.
    expect(css, "the served stylesheet has no `.wrap-anywhere` rule").toMatch(
      /\.wrap-anywhere\s*\{\s*overflow-wrap:\s*anywhere\s*;?\s*\}/,
    );
  });

  it("actually holds a token too long for a phone's text column", () => {
    // If every token were short, the class would be decoration and this contract
    // would prove nothing. Today the longest unbroken run is
    // `<resource_dir>/resources/mysql_tools` — about 330px in the page's 14px type,
    // against a 292px column at a 390px viewport.
    expect(
      LONGEST_UNBREAKABLE,
      "no highlight carries a token long enough to overflow a phone's column — the wrap rule is untested here",
    ).toBeGreaterThan(30);
  });
});
