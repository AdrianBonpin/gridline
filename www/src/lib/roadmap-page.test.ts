import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROADMAP_FILE_URL, roadmapSlug } from "./roadmap";
import {
  BUILT_CHANGELOG,
  BUILT_ROADMAP,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * The roadmap page, judged on the served artifact.
 *
 * The parser's own suite (`roadmap.test.ts`) proves the file's text becomes the
 * right sections. This file proves the *page* is that document: the future work
 * comes first in the approved order, the shipped archive follows newest-first,
 * the versionless archive is still there, every in-page link resolves to a
 * heading the page actually renders, and the page says where it comes from.
 *
 * Expected release order is derived from `ROADMAP.md` here, by a local regex and
 * a version sort rather than by calling the parser — so a parser that started
 * echoing document order (the file writes 0.8.0 before 0.8.1) would fail here as
 * well as in its own suite.
 *
 * Like the other built-HTML contracts this reads `www/dist` and skips itself on a
 * checkout that has not built; a flow that must judge the served output sets
 * `GRIDLINE_REQUIRE_BUILT_SITE=1` and then a missing build is a failure.
 */
const required = REQUIRE_BUILT_SITE;
const REPOSITORY_ROOT = join(WWW_ROOT, "..");
const built = builtPage(BUILT_ROADMAP);

const ROADMAP_TEXT = readFileSync(join(REPOSITORY_ROOT, "ROADMAP.md"), "utf8");
const builtHtml = readBuiltPage(BUILT_ROADMAP);

const stripComments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "");

/** Every heading the page renders, in document order. */
function headings(html: string): { level: number; id: string; text: string }[] {
  return [...stripComments(html).matchAll(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/g)].map((match) => ({
    level: Number(match[1]),
    id: /id="([^"]*)"/.exec(match[2])?.[1] ?? "",
    text: match[3].replace(/<[^>]+>/g, "").trim(),
  }));
}

const servedHeadings = headings(builtHtml);
const ids = new Set(servedHeadings.map((heading) => heading.id));

/** The releases the page must show, ordered by version — read from the file, not the page. */
const fileReleaseVersions = [...ROADMAP_TEXT.matchAll(/^##\s+✅\s+Shipped\s+\((\d+\.\d+\.\d+)\)/gm)]
  .map((match) => match[1])
  .sort((left, right) => {
    const a = left.split(".").map(Number);
    const b = right.split(".").map(Number);
    for (let index = 0; index < 3; index += 1) {
      if (a[index] !== b[index]) return b[index] - a[index];
    }
    return 0;
  });

/** The versionless archive, whose heading the parser must not drop. */
const versionlessHeading = /^##\s+✅\s+(Shipped — earlier releases.*)$/m.exec(ROADMAP_TEXT)?.[1] ?? "";

describe.skipIf(!built && !required)("the roadmap page is served from the repository file", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_ROADMAP} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("keeps no copy of ROADMAP.md anywhere in the site", () => {
    const files = (root: string) =>
      readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name));

    const copies = [
      ...files(join(WWW_ROOT, "src")),
      ...files(join(WWW_ROOT, "public")),
      ...files(join(WWW_ROOT, "scripts")),
      // The workspace's own root files: a copy dropped beside package.json would
      // be the nearest ROADMAP.md to a build run from `www/`.
      ...readdirSync(WWW_ROOT, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(WWW_ROOT, entry.name)),
    ].filter((path) => path.endsWith("ROADMAP.md"));

    expect(
      copies,
      `the site carries its own copy of the roadmap (${copies.join(", ")}) — the page must read the file`,
    ).toEqual([]);
  });

  it("states that it mirrors the repository file, and links to it", () => {
    const served = stripComments(builtHtml);

    expect(served, "the page carries no link to the roadmap file it renders").toContain(
      `href="${ROADMAP_FILE_URL}"`,
    );
    expect(served, "the page does not name ROADMAP.md").toContain("ROADMAP.md");
    expect(
      served.replace(/\s+/g, " "),
      "the page does not say that editing the file is the whole change",
    ).toContain("editing the file is the only change");
  });

  it("renders the file's preamble, so the status legend explains the headings", () => {
    expect(builtHtml, "the status legend from the file is not served").toContain("Status legend");
  });

  it("is not a copy restated in the page source", () => {
    const pageSource = readFileSync(join(WWW_ROOT, "src", "pages", "roadmap.astro"), "utf8");

    expect(pageSource, "roadmap.astro does not read ROADMAP.md").toContain("ROADMAP.md");
    // A distinctive sentence from the file would be a copy, not a render.
    expect(pageSource, "roadmap.astro restates content from ROADMAP.md").not.toContain(
      "Third-party catalog listing",
    );
    // It reads the file, so there is nothing to fetch and no route to fetch it from.
    expect(pageSource, "roadmap.astro fetches the roadmap instead of reading it").not.toMatch(/\bfetch\(/);
  });
});

describe.skipIf(!built && !required)("the future comes first, the archive follows", () => {
  it("has one h1, first, with no level skipped", () => {
    const levels = servedHeadings.map((heading) => heading.level);

    expect(levels.length, "the page renders no heading").toBeGreaterThan(0);
    expect(levels.filter((level) => level === 1), "the page must have exactly one <h1>").toHaveLength(1);
    expect(levels[0]).toBe(1);
    for (let index = 1; index < levels.length; index += 1) {
      expect(
        levels[index],
        `the outline jumps from <h${levels[index - 1]}> to <h${levels[index]}>`,
      ).toBeLessThanOrEqual(levels[index - 1] + 1);
    }
  });

  it("serves In development, In the queue and Planned, in the approved order, before any release", () => {
    const positions = servedHeadings.map((heading, index) => ({ ...heading, index }));
    const group = (id: string) => positions.find((heading) => heading.id === id);
    const firstRelease = positions.find((heading) => heading.id.startsWith("-shipped-"));

    expect(group("-in-development"), "In development is not served").toBeDefined();
    expect(group("-in-the-queue"), "In the queue is not served").toBeDefined();
    expect(group("-planned"), "Planned is not served").toBeDefined();
    expect(firstRelease, "no shipped release is served").toBeDefined();

    const order = [group("-in-development")?.index, group("-in-the-queue")?.index, group("-planned")?.index];
    expect(order, "the future sections are not in the approved order").toEqual(
      [...order].sort((left, right) => Number(left) - Number(right)),
    );
    expect(
      order[order.length - 1],
      "a shipped release is served above the planned work",
    ).toBeLessThan(Number(firstRelease?.index));
  });

  it("serves the shipped archive newest-first, by version and not by document order", () => {
    const servedReleases = servedHeadings.filter((heading) => heading.level === 3 && heading.id.startsWith("-shipped-"));

    expect(fileReleaseVersions.length, "ROADMAP.md carries no shipped release").toBeGreaterThan(10);
    expect(servedReleases.length, "the page does not serve one heading per release").toBeGreaterThanOrEqual(
      fileReleaseVersions.length,
    );

    const servedVersions = servedReleases
      .map((heading) => /^Shipped \((\d+\.\d+\.\d+)\)/.exec(heading.text)?.[1] ?? null)
      .filter((version): version is string => version !== null);

    expect(servedVersions, "the served release order is not the file's versions newest-first").toEqual(
      fileReleaseVersions,
    );
    // Document order is not the answer: the file writes 0.8.0 before 0.8.1.
    expect(ROADMAP_TEXT.indexOf("## ✅ Shipped (0.8.0)")).toBeLessThan(
      ROADMAP_TEXT.indexOf("## ✅ Shipped (0.8.1)"),
    );
  });

  it("keeps the versionless archive, last", () => {
    const servedReleases = servedHeadings.filter(
      (heading) => heading.level === 3 && heading.id.startsWith("-shipped-"),
    );
    const last = servedReleases[servedReleases.length - 1];

    expect(versionlessHeading, "ROADMAP.md has no versionless shipped heading").not.toBe("");
    expect(last?.text, "the versionless archive heading was dropped from the page").toContain(
      "earlier releases (pre-0.7.0)",
    );
    expect(last?.id).toBe(roadmapSlug(`✅ ${versionlessHeading}`));
  });
});

describe.skipIf(!built && !required)("every in-page link resolves to a heading the page renders", () => {
  it("resolves every href fragment", () => {
    const fragments = [...stripComments(builtHtml).matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);

    expect(fragments.length, "the page has no in-page link at all").toBeGreaterThan(0);
    for (const fragment of fragments) {
      expect(ids.has(fragment), `the page links to #${fragment}, which no heading answers`).toBe(true);
    }
  });

  it("resolves every aria-labelledby target", () => {
    const labels = [...stripComments(builtHtml).matchAll(/aria-labelledby="([^"]+)"/g)]
      .flatMap((match) => match[1].split(/\s+/))
      .filter(Boolean);

    expect(labels.length, "the page labels no section").toBeGreaterThan(0);
    for (const label of labels) {
      expect(ids.has(label), `aria-labelledby="${label}" names no rendered heading`).toBe(true);
    }
  });

  it("serves the repaired 0.8.0 links pointing at the 0.8.0 section", () => {
    // Four "moved to 0.8.0" notes in the queue link here; the file's dead
    // `#-next-up-080` fragment is behind them, and the page must answer them.
    const links = [...stripComments(builtHtml).matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);

    expect(links).not.toContain("-next-up-080");
    expect(ids.has("-shipped-080"), "the page renders no heading for shipped 0.8.0").toBe(true);
    expect(links.filter((fragment) => fragment === "-shipped-080").length).toBe(4);
  });
});

describe.skipIf(!built && !required)("a long inline code span wraps instead of widening the page", () => {
  it("puts the wrap rule on the page's own column", () => {
    // `brew tap AdrianBonpin/gridline https://…` is one unbreakable token, and at
    // 390px it made the document 395px wide (a 5px sideways scroll) until the
    // column carried `overflow-wrap: anywhere` — an inherited property, so one
    // class covers the file's paragraphs, lists and code spans. A DOM cannot lay
    // text out, so the layout half is confirmed in a browser
    // (`documentElement.scrollWidth === clientWidth === 390`); what is asserted
    // here is that the rule is served and reaches the content.
    const column = /<main[\s\S]*?<div class="([^"]*)"/.exec(stripComments(builtHtml))?.[1] ?? "";

    expect(column, "the page's content column carries no wrap rule").toContain("wrap-anywhere");

    const css = readdirSync(join(DIST, "_astro"))
      .filter((name) => name.endsWith(".css"))
      .map((name) => readFileSync(join(DIST, "_astro", name), "utf8"))
      .join("\n");
    expect(css, "the served stylesheet has no `.wrap-anywhere` rule").toMatch(
      /\.wrap-anywhere\s*\{\s*overflow-wrap:\s*anywhere\s*;?\s*\}/,
    );
  });
});

describe.skipIf(!built && !required)("a link in the roadmap body is recognisable as a link", () => {
  const served = stripComments(builtHtml);

  /** The `main` region of a page, which is where body prose lives. */
  const mainOf = (html: string) => /<main\b[\s\S]*?<\/main>/.exec(stripComments(html))?.[0] ?? "";

  /** Every anchor start tag inside a page's `main`, in document order. */
  const bodyAnchors = (html: string) =>
    [...mainOf(html).matchAll(/<a\b[^>]*>/g)].map((match) => match[0]);

  /** An anchor's `class` attribute, or `""`. */
  const classOf = (tag: string) => /class="([^"]*)"/.exec(tag)?.[1] ?? "";

  /**
   * The treatment `/changelog` renders for a link inside a highlight: the anchors
   * that sit in the `<li>` rows of its entries. Read from the served changelog
   * page rather than restated here, so the two pages are held to *the same*
   * appearance instead of to two strings this test also writes. (The changelog's
   * "GitHub Releases" sentence and its footer links are not rendered prose and
   * carry their own classes; the highlights are the Markdown-rendered ones.)
   */
  const changelogHighlights = builtPage(BUILT_CHANGELOG)
    ? [
        ...mainOf(readBuiltPage(BUILT_CHANGELOG))
          .split("</li>")
          .filter((chunk) => chunk.includes("<li>"))
          .flatMap((chunk) => [...chunk.matchAll(/<a\b[^>]*>/g)].map((match) => match[0])),
      ].map((tag) => classOf(tag))
    : [];
  const treatment = [...new Set(changelogHighlights)].filter(Boolean);

  it("the changelog serves the treatment this page is compared against", () => {
    // Without this the comparison below could be "everything equals nothing".
    expect(treatment, "the changelog serves no rendered-prose link to compare against").toHaveLength(1);
    expect(treatment[0]).toContain("underline");
    expect(treatment[0]).toContain("var(--primary)");
  });

  it("paints every body link the way the changelog paints its own", () => {
    // The defect: 41 of the page's 44 links sat at `rgb(95, 95, 95)` with
    // `text-decoration: none`, so `#153`, `AGENTS.md` and `ADR 0003` read as prose.
    // Every anchor in the body is a link, whichever renderer produced it — the
    // page's own markup and the inline Markdown that turns the file's links into
    // elements — so every one of them is judged.
    const anchors = bodyAnchors(served);
    expect(anchors.length, "the roadmap body serves no links at all").toBeGreaterThan(40);

    const untreated = anchors.filter((tag) => classOf(tag) !== treatment[0]);
    expect(
      untreated.map((tag) => tag.slice(0, 120)),
      "a link in the roadmap body is not drawn like the changelog's links (accent colour and an " +
        "underline), so a reader cannot tell it from the sentence around it",
    ).toEqual([]);
  });

  it("does not rely on colour alone to say 'link'", () => {
    // WCAG 1.4.1: colour may not be the only means of distinguishing a link in
    // body text. The underline is the second cue, and it is what a reader who
    // cannot separate the accent from `--text-muted` actually sees.
    for (const tag of bodyAnchors(served)) {
      expect(classOf(tag), `a roadmap link has no underline: ${tag.slice(0, 120)}`).toContain(
        "underline",
      );
    }
  });
});

describe.skipIf(!built && !required)("the page serves the file's content, not a summary of it", () => {
  const served = stripComments(builtHtml).replace(/\s+/g, " ");

  it.each([
    ["a section of in-development work", "Third-party catalog listing"],
    ["a queued item", "Full Redis Support"],
    ["a planned item", "AI Integration (BYOK)"],
    ["the website item that records this work", "a roadmap page rendered from this file"],
    ["a shipped release note", "SSH host trust before authentication"],
  ])("serves %s", (_description, text) => {
    expect(served, `the page does not serve "${text}"`).toContain(text);
  });
});
