import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ROADMAP_FILE_URL,
  ROADMAP_GROUP_ORDER,
  parseRoadmap,
  renderRoadmapBlocks,
  renderRoadmapInline,
  roadmapSlug,
  type RoadmapBlock,
  type RoadmapDocument,
} from "./roadmap";

/**
 * The roadmap parser: **a pure function over `ROADMAP.md`'s text.**
 *
 * The repository file is the source of truth and the page renders it rather than
 * a copy, so the parser has to accept the file as it actually is, not as a
 * tidier document would be. Four irregularities are real and each one is a way a
 * naive parser breaks:
 *
 * 1. A **versionless** shipped heading — `Shipped — earlier releases
 *    (pre-0.7.0)` — which an "extract `(x.y.z)`" parser silently drops.
 * 2. **Non-monotonic release order** in the file (0.9.2, 0.8.4, 0.8.0, 0.8.1, …),
 *    so document order is not release order. The archive is ordered by version,
 *    newest first.
 * 3. **One italic parenthetical** inside a heading (`*(includes 0.7.11: …)*`),
 *    which belongs beside the version, not inside it.
 * 4. **Four dead in-document links** (`#-next-up-080`) that no heading answers.
 *    The file is repaired, and this test is what keeps it repaired: every
 *    in-page link must name an id the document actually produces.
 *
 * The check reads the real file — a parser that quietly returned nothing would
 * pass a shape-only assertion, so the assertions are about this document's
 * content, and the fixture at the bottom proves the parser is not vacuous: a
 * second, differently-shaped file parses to what is expected rather than to the
 * real file's answer.
 */

const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const REPOSITORY_ROOT = join(WWW_ROOT, "..");
const ROADMAP_TEXT = readFileSync(join(REPOSITORY_ROOT, "ROADMAP.md"), "utf8");

const roadmap: RoadmapDocument = parseRoadmap(ROADMAP_TEXT);

const headingIds = (blocks: RoadmapBlock[]): string[] =>
  blocks.flatMap((block) => (block.type === "heading" ? [block.id] : []));

/** Every id the parsed document produces, across every section. */
function documentIds(document: RoadmapDocument): string[] {
  return [
    ...document.groups.flatMap((group) => [group.id, ...headingIds(group.blocks)]),
    ...document.releases.flatMap((release) => [release.id, ...headingIds(release.blocks)]),
  ];
}

/** Every in-page link target (`#…`) the file writes. */
function inPageLinks(text: string): string[] {
  return [...text.matchAll(/\]\(#([^)\s]+)\)/g)].map((match) => match[1]);
}

describe("the roadmap file is parsed as it is, not as it should be", () => {
  it("parses a document with every status section and every shipped release", () => {
    expect(roadmap.groups.length, "no status section was parsed").toBeGreaterThan(0);
    expect(roadmap.releases.length, "no shipped release was parsed").toBeGreaterThan(10);
  });

  it("keeps the versionless shipped heading instead of dropping it", () => {
    const versionless = roadmap.releases.filter((release) => release.version === null);

    expect(versionless, "the versionless `Shipped — earlier releases` heading was dropped").toHaveLength(1);
    expect(versionless[0].label).toContain("earlier releases (pre-0.7.0)");
    expect(versionless[0].label, "the heading's own status glyph leaked into its label").not.toContain("✅");
  });

  it("reads the version out of the heading, including the one with an italic parenthetical", () => {
    const withSuffix = roadmap.releases.find((release) => release.version === "0.7.12");

    expect(withSuffix, "0.7.12 was not parsed").toBeDefined();
    expect(withSuffix?.suffix, "the italic parenthetical was swallowed into the version").toContain(
      "includes 0.7.11",
    );
    expect(withSuffix?.suffix, "the italic markers leaked into the rendered suffix").not.toContain("*");
    expect(withSuffix?.label, "the italic parenthetical is part of the label").not.toContain("includes");
  });

  it("nests a release's own sub-headings inside it rather than promoting them", () => {
    const release = roadmap.releases.find((item) => item.version === "0.7.7");
    const headings = release?.blocks.filter((block) => block.type === "heading") ?? [];

    expect(headings.map((block) => block.type === "heading" && block.text)).toEqual([
      "Admin follow-up",
      "Table & relationship management",
    ]);
    // And they are not mistaken for status sections or releases.
    expect(roadmap.groups.map((group) => group.label)).not.toContain("Admin follow-up");
    expect(roadmap.releases.map((item) => item.label)).not.toContain("Admin follow-up");
  });

  it("tolerates a status section that is not in the file", () => {
    // The legend names "Next up"; the file has no such section right now. The
    // parser reports the sections the file has, in the approved order, and does
    // not invent the missing one.
    const kinds = roadmap.groups.map((group) => group.kind);

    expect(kinds).not.toContain("next-up");
    expect(kinds).toEqual(ROADMAP_GROUP_ORDER.filter((kind) => kinds.includes(kind)));
    expect(kinds).toEqual(["in-development", "in-the-queue", "planned"]);
  });

  it("drops the file's own title into the preamble without a second level-one heading", () => {
    const preambleHeadings = roadmap.preamble.filter((block) => block.type === "heading");
    const paragraphs = roadmap.preamble.filter((block) => block.type === "paragraph");

    expect(preambleHeadings, "the preamble carries a heading").toHaveLength(0);
    expect(
      paragraphs.map((block) => block.type === "paragraph" && block.text).join(" ").length,
      "the preamble lost the file's status legend",
    ).toBeGreaterThan(0);
    expect(JSON.stringify(roadmap.preamble)).toContain("Status legend");
  });

  it("produces one id per heading, and no duplicates", () => {
    const ids = documentIds(roadmap);

    expect(new Set(ids).size, `duplicate heading ids: ${ids.join(", ")}`).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(roadmap.releases.length + roadmap.groups.length);
  });
});

describe("the archive is ordered by version, newest first", () => {
  it("places the future sections first, in the approved order, then the archive", () => {
    expect(roadmap.groups.map((group) => group.kind)).toEqual(["in-development", "in-the-queue", "planned"]);
    expect(roadmap.releases.length).toBeGreaterThan(0);
  });

  it("orders releases by version, not by document order", () => {
    const parsed = roadmap.releases.map((release) => release.version);

    expect(parsed[0], "the newest release is not first").toBe("0.9.2");
    expect(parsed.slice(0, 4), `release order is not newest-first: ${parsed.join(", ")}`).toEqual([
      "0.9.2",
      "0.8.4",
      "0.8.1",
      "0.8.0",
    ]);

    // The file itself is out of order — 0.8.0 is written before 0.8.1 — so this
    // assertion cannot pass by echoing document order.
    expect(ROADMAP_TEXT.indexOf("## ✅ Shipped (0.8.0)")).toBeLessThan(
      ROADMAP_TEXT.indexOf("## ✅ Shipped (0.8.1)"),
    );
    expect(parsed.indexOf("0.8.1")).toBeLessThan(parsed.indexOf("0.8.0"));
  });

  it("puts the versionless archive last, after every release", () => {
    expect(roadmap.releases[roadmap.releases.length - 1].version).toBeNull();
  });

  it("never sorts a release above a higher version", () => {
    const versions = roadmap.releases
      .map((release) => release.version)
      .filter((version): version is string => version !== null)
      .map((version) => version.split(".").map(Number));

    for (let index = 1; index < versions.length; index += 1) {
      const [major, minor, patch] = versions[index - 1];
      const [nextMajor, nextMinor, nextPatch] = versions[index];
      const descending =
        major > nextMajor ||
        (major === nextMajor &&
          (minor > nextMinor || (minor === nextMinor && patch >= nextPatch)));
      expect(descending, `release order breaks at ${versions[index - 1].join(".")} → ${versions[index].join(".")}`).toBe(
        true,
      );
    }
  });
});

describe("every in-page link resolves to a heading that exists", () => {
  it("the four dead `#-next-up-080` links are repaired in the file itself", () => {
    expect(ROADMAP_TEXT, "a dead `#-next-up-080` link survived in ROADMAP.md").not.toContain("next-up-080");
    expect(
      ROADMAP_TEXT.match(/\]\(#-shipped-080\)/g) ?? [],
      "the four links that moved to 0.8.0 do not all point at its shipped section",
    ).toHaveLength(4);
  });

  it("every in-page link in the file names an id the document produces", () => {
    const ids = new Set(documentIds(roadmap));
    const links = inPageLinks(ROADMAP_TEXT);

    expect(links.length, "the file writes no in-page link at all").toBeGreaterThan(0);
    for (const link of links) {
      expect(ids.has(link), `ROADMAP.md links to #${link}, which no heading produces`).toBe(true);
    }
  });

  it("resolves the shipped 0.8.0 link to the heading for 0.8.0", () => {
    const target = roadmap.releases.find((release) => release.version === "0.8.0");

    expect(target?.id).toBe("-shipped-080");
  });
});

describe("heading levels are placed, not guessed", () => {
  it("keeps a section's own sub-headings at their source level, for the page to nest", () => {
    const group = roadmap.groups.find((item) => item.kind === "in-development");
    const headings = (group?.blocks ?? []).filter((block) => block.type === "heading");

    expect(headings.length, "the in-development section lost its sub-heading").toBeGreaterThan(0);
    for (const heading of headings) {
      expect(heading.type === "heading" && heading.level).toBe(3);
    }
  });

  it("renders a list, a paragraph and a heading as separate blocks", () => {
    const rendered = renderRoadmapBlocks(
      [
        { type: "heading", level: 3, text: "A sub-heading", id: "a-sub-heading" },
        { type: "paragraph", text: "A **sentence**." },
        { type: "list", items: ["one", "two"] },
      ],
      3,
    );

    expect(rendered).toContain("<h3 id=\"a-sub-heading\"");
    expect(rendered).toContain("<strong>sentence</strong>");
    expect(rendered).toContain("<li");
    expect(rendered.match(/<li/g) ?? []).toHaveLength(2);
  });
});

describe("inline markdown is rendered as text, never as markup", () => {
  it("renders bold, code and italics", () => {
    expect(renderRoadmapInline("**bold** and `code` and *italic*")).toBe(
      "<strong>bold</strong> and <code>code</code> and <em>italic</em>",
    );
  });

  it("escapes HTML the file might carry", () => {
    expect(renderRoadmapInline("<script>alert(1)</script>")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
  });

  it("leaves an in-page anchor as it is", () => {
    expect(renderRoadmapInline("[0.8.0](#-shipped-080)")).toContain('href="#-shipped-080"');
  });

  it("resolves a repository-relative link against the file's own home", () => {
    expect(renderRoadmapInline("[AGENTS.md](./AGENTS.md)")).toContain(
      'href="https://github.com/AdrianBonpin/gridline/blob/prod/AGENTS.md"',
    );
  });

  it("opens an external link without leaking the page's context", () => {
    const html = renderRoadmapInline("[#72](https://github.com/AdrianBonpin/gridline/issues/72)");

    expect(html).toContain('href="https://github.com/AdrianBonpin/gridline/issues/72"');
    expect(html).toContain('rel="noopener"');
  });

  it("names the repository file it mirrors", () => {
    expect(ROADMAP_FILE_URL).toBe("https://github.com/AdrianBonpin/gridline/blob/prod/ROADMAP.md");
  });
});

describe("the parser is not vacuous: a differently shaped file parses differently", () => {
  /**
   * A fixture that shares the file's grammar and none of its content: versions
   * out of order, one versionless archive with different wording, a status
   * section the real file does not currently have, and a sub-heading. The
   * expected values are written out here, so a parser that answered from the
   * real file (or from a hard-coded list) fails.
   */
  const FIXTURE = [
    "# Fixture roadmap",
    "",
    "Standing note for the fixture.",
    "",
    "## ✅ Shipped (0.3.0)",
    "",
    "- third release note",
    "",
    "## 🎯 Next up (0.4.0)",
    "",
    "### Something next",
    "",
    "- a planned bullet",
    "",
    "## ✅ Shipped (0.1.0)",
    "",
    "- first release note",
    "",
    "## ✅ Shipped (0.2.0)",
    "",
    "- second release note",
    "",
    "## ✅ Shipped — very old releases",
    "",
    "- ancient note",
    "",
  ].join("\n");

  const fixture = parseRoadmap(FIXTURE);

  it("orders the fixture's releases by version and keeps its versionless heading", () => {
    expect(fixture.releases.map((release) => release.version)).toEqual(["0.3.0", "0.2.0", "0.1.0", null]);
    expect(fixture.releases[3].label).toBe("Shipped — very old releases");
  });

  it("reads the fixture's own status section, and only that one", () => {
    expect(fixture.groups.map((group) => group.kind)).toEqual(["next-up"]);
    expect(fixture.groups[0].label).toBe("Next up");
    expect(fixture.groups[0].id).toBe("-next-up-040");
  });

  it("keeps the fixture's preamble, its list items and its sub-heading", () => {
    expect(JSON.stringify(fixture.preamble)).toContain("Standing note for the fixture.");

    const nextUp = fixture.groups[0];
    expect(JSON.stringify(nextUp.blocks), "the fixture's list was lost").toContain("a planned bullet");
    expect(headingIds(nextUp.blocks)).toEqual(["something-next"]);
    expect(JSON.stringify(fixture.releases[0].blocks)).toContain("third release note");
  });

  it("does not invent a link target from a fixture without that heading", () => {
    const ids = new Set(documentIds(fixture));

    expect(ids.has("-shipped-080"), "the fixture produced the real file's ids").toBe(false);
  });

  it("slugs a heading the way the repository's own anchors are written", () => {
    // The file writes `#-next-up-080`, so the emoji is dropped and the space
    // before "Next" becomes a leading hyphen. If this drifts, the repaired links
    // stop resolving and this test says why.
    expect(roadmapSlug("🎯 Next up (0.8.0)")).toBe("-next-up-080");
    expect(roadmapSlug("✅ Shipped (0.9.2)")).toBe("-shipped-092");
    expect(roadmapSlug("✅ Shipped — earlier releases (pre-0.7.0)")).toBe(
      "-shipped--earlier-releases-pre-070",
    );
    expect(roadmapSlug("Same name")).toBe(roadmapSlug("Same name"));
  });

  it("gives two same-named headings distinct ids", () => {
    const duplicate = parseRoadmap(
      ["# Fixture", "## ✅ Shipped (0.2.0)", "### Notes", "## ✅ Shipped (0.1.0)", "### Notes"].join("\n"),
    );
    const ids = documentIds(duplicate);

    expect(new Set(ids).size).toBe(ids.length);
  });
});
