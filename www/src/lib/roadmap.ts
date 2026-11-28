/**
 * The roadmap parser: **`ROADMAP.md`'s text in, ordered status groups out.**
 *
 * `ROADMAP.md` at the repository root is the single source of the roadmap — the
 * `/roadmap` page reads that file at build time and carries no copy of it. This
 * module is the part that can be reasoned about on its own: it takes the file's
 * text (never a path), returns the sections in the order the page promises, and
 * knows nothing about Astro, the file system or the network.
 *
 * It is written against the file as it actually is, including the four things a
 * tidier document would not have:
 *
 * - a **versionless** shipped heading (`Shipped — earlier releases (pre-0.7.0)`),
 *   kept as an archive entry rather than dropped for having no `(x.y.z)`;
 * - **non-monotonic** release order in the file, so the archive is ordered by
 *   version and the document's own order is ignored;
 * - an **italic parenthetical** in one release heading (`*(includes 0.7.11: …)*`),
 *   which is a subtitle because it is not part of the version;
 * - in-page links (`#-shipped-080`), whose fragments are GitHub-style heading
 *   slugs — the same algorithm the repository's own anchors are written with, so
 *   a link that works on GitHub works on the page and vice versa.
 */

export type RoadmapGroupKind = "in-development" | "next-up" | "in-the-queue" | "planned";

/** The approved reading order for future work. Only sections the file has are reported. */
export const ROADMAP_GROUP_ORDER = [
  "in-development",
  "next-up",
  "in-the-queue",
  "planned",
] as const satisfies readonly RoadmapGroupKind[];

const ROADMAP_GROUP_LABELS: Record<RoadmapGroupKind, string> = {
  "in-development": "In development",
  "next-up": "Next up",
  "in-the-queue": "In the queue",
  planned: "Planned",
};

/** The repository the file lives in, and the page's link to the file itself. */
export const ROADMAP_REPOSITORY = "https://github.com/AdrianBonpin/gridline";
export const ROADMAP_FILE_URL = `${ROADMAP_REPOSITORY}/blob/prod/ROADMAP.md`;

export type RoadmapBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "heading"; level: number; text: string; id: string };

export interface RoadmapGroup {
  kind: RoadmapGroupKind;
  /** Reader-facing title, without the status glyph: "In development". */
  label: string;
  id: string;
  blocks: RoadmapBlock[];
}

export interface RoadmapRelease {
  /** `null` for the versionless archive heading (`Shipped — earlier releases`). */
  version: string | null;
  /** The heading as a reader should see it, status glyph removed. */
  label: string;
  /** The italic parenthetical some headings carry, or `null`. */
  suffix: string | null;
  id: string;
  blocks: RoadmapBlock[];
}

export interface RoadmapDocument {
  /** Everything written before the first status heading, minus the file's own `#` title. */
  preamble: RoadmapBlock[];
  /** Future work, in the approved order. */
  groups: RoadmapGroup[];
  /** Shipped releases, newest version first, the versionless archive last. */
  releases: RoadmapRelease[];
}

/**
 * A heading slug the way the repository's own anchors are written: the status
 * glyph is dropped, punctuation is removed, letters keep their case folded, and
 * every space becomes a hyphen — so `## 🎯 Next up (0.8.0)` is `-next-up-080`,
 * exactly the fragment the file links with.
 */
export function roadmapSlug(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s\-_]/gu, "")
    .replace(/ /g, "-");
}

const GLYPH_PREFIX = /^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u;

const compareVersions = (left: string, right: string): number => {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);

  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
};

type ClassifiedHeading =
  | { kind: "group"; group: RoadmapGroupKind }
  | { kind: "release"; version: string | null; label: string; suffix: string | null }
  | null;

function classifyStatusHeading(heading: string): ClassifiedHeading {
  const cleaned = heading.replace(GLYPH_PREFIX, "").trim();

  if (/^Shipped\b/i.test(cleaned)) {
    const versioned = /^Shipped\s*\((\d+\.\d+\.\d+)\)\s*(.*)$/i.exec(cleaned);
    if (!versioned) {
      // The versionless archive: `Shipped — earlier releases (pre-0.7.0)`.
      return { kind: "release", version: null, label: cleaned, suffix: null };
    }

    const suffix = versioned[2].replace(/^\*?\(/, "").replace(/\)\*?$/, "").trim();
    return {
      kind: "release",
      version: versioned[1],
      label: `Shipped (${versioned[1]})`,
      suffix: suffix === "" ? null : suffix,
    };
  }

  for (const group of ROADMAP_GROUP_ORDER) {
    const label = ROADMAP_GROUP_LABELS[group];
    if (cleaned.toLowerCase().startsWith(label.toLowerCase())) {
      return { kind: "group", group };
    }
  }

  return null;
}

/**
 * The file's text, parsed into the page's sections.
 *
 * Block parsing is deliberately small: this file writes paragraphs, `- ` lists
 * and `###` sub-headings, and nothing else. Anything unrecognised is kept as a
 * paragraph rather than dropped, so a section cannot lose content because it
 * grew a shape the parser did not anticipate.
 */
export function parseRoadmap(text: string): RoadmapDocument {
  const preamble: RoadmapBlock[] = [];
  const groups = new Map<RoadmapGroupKind, RoadmapGroup>();
  const releases: RoadmapRelease[] = [];

  const usedSlugs = new Map<string, number>();
  const uniqueId = (base: string): string => {
    const seen = usedSlugs.get(base) ?? 0;
    usedSlugs.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen}`;
  };

  let target: RoadmapBlock[] = preamble;
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = (): void => {
    if (paragraph.length === 0) return;
    target.push({ type: "paragraph", text: paragraph.join(" ").trim() });
    paragraph = [];
  };
  const flushList = (): void => {
    if (list.length === 0) return;
    target.push({ type: "list", items: list });
    list = [];
  };
  const flush = (): void => {
    flushParagraph();
    flushList();
  };

  for (const line of text.split(/\r?\n/)) {
    const heading = /^(#{1,6})\s+(.*\S)\s*$/.exec(line);

    if (heading) {
      flush();
      const level = heading[1].length;
      const headingText = heading[2].trim();

      if (level === 1) {
        // The page supplies its own `<h1>`; the file's title is not content.
        target = preamble;
        continue;
      }

      if (level === 2) {
        const classified = classifyStatusHeading(headingText);

        if (classified?.kind === "release") {
          const release: RoadmapRelease = {
            version: classified.version,
            label: classified.label,
            suffix: classified.suffix,
            id: uniqueId(roadmapSlug(headingText)),
            blocks: [],
          };
          releases.push(release);
          target = release.blocks;
          continue;
        }

        if (classified?.kind === "group") {
          const existing = groups.get(classified.group);
          if (existing) {
            // A second section with the same status belongs to the first one.
            target = existing.blocks;
            continue;
          }
          const group: RoadmapGroup = {
            kind: classified.group,
            label: ROADMAP_GROUP_LABELS[classified.group],
            id: uniqueId(roadmapSlug(headingText)),
            blocks: [],
          };
          groups.set(group.kind, group);
          target = group.blocks;
          continue;
        }
      }

      // A sub-heading (or an unrecognised section heading) stays where it is, at
      // its own level, so the page can nest it under its section.
      target.push({
        type: "heading",
        level,
        text: headingText,
        id: uniqueId(roadmapSlug(headingText)),
      });
      continue;
    }

    if (/^\s*---\s*$/.test(line)) {
      // The horizontal rules separate sections; the page's own spacing does that.
      flush();
      continue;
    }

    if (/^\s*$/.test(line)) {
      flush();
      continue;
    }

    const bullet = /^\s*[-*]\s+(.*\S)\s*$/.exec(line);
    if (bullet) {
      flushParagraph();
      list.push(bullet[1]);
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  flush();

  releases.sort((left, right) => {
    if (left.version === null) return right.version === null ? 0 : 1;
    if (right.version === null) return -1;
    return compareVersions(right.version, left.version);
  });

  return {
    preamble,
    groups: ROADMAP_GROUP_ORDER.map((kind) => groups.get(kind)).filter(
      (group): group is RoadmapGroup => group !== undefined,
    ),
    releases,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * A link from the file, resolved for the page. An in-page anchor stays an anchor,
 * an absolute link stays absolute, and a repository-relative path (`./AGENTS.md`)
 * points at the same file on the repository rather than at a route this site
 * does not serve.
 */
function resolveHref(href: string): string {
  if (href.startsWith("#") || /^(?:https?:|mailto:)/i.test(href)) return href;
  return `${ROADMAP_REPOSITORY}/blob/prod/${href.replace(/^\.\//, "")}`;
}

const INLINE = /(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(\*\*[^*]+\*\*)|(\*[^*]+\*)/g;

/**
 * Inline markdown as HTML. The file is trusted, but it is still escaped: the page
 * renders arbitrary text from a document outside the site, and an accidental
 * `<` should never become an element.
 */
export function renderRoadmapInline(text: string): string {
  let html = "";
  let consumed = 0;

  for (const match of text.matchAll(INLINE)) {
    const token = match[0];
    const at = match.index ?? 0;
    html += escapeHtml(text.slice(consumed, at));

    if (token.startsWith("`")) {
      html += `<code>${escapeHtml(token.slice(1, -1))}</code>`;
    } else if (token.startsWith("[")) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      const href = resolveHref(link?.[2] ?? "");
      const external = /^(?:https?:|mailto:)/i.test(href);
      const attributes = external ? ' target="_blank" rel="noopener"' : "";
      html += `<a href="${escapeHtml(href)}"${attributes}>${renderRoadmapInline(link?.[1] ?? "")}</a>`;
    } else if (token.startsWith("**")) {
      html += `<strong>${renderRoadmapInline(token.slice(2, -2))}</strong>`;
    } else {
      html += `<em>${renderRoadmapInline(token.slice(1, -1))}</em>`;
    }

    consumed = at + token.length;
  }

  return html + escapeHtml(text.slice(consumed));
}

/**
 * A section's blocks as HTML. `headingLevel` is the page's level for this
 * section's sub-headings — the section itself is placed by the page, so the
 * outline never skips: `<h2>` section, `<h3>` inside it, `<h4>` inside a release.
 */
export function renderRoadmapBlocks(blocks: RoadmapBlock[], headingLevel: number): string {
  return blocks
    .map((block) => {
      if (block.type === "paragraph") {
        return `<p class="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">${renderRoadmapInline(
          block.text,
        )}</p>`;
      }

      if (block.type === "list") {
        const items = block.items
          .map((item) => `<li>${renderRoadmapInline(item)}</li>`)
          .join("\n");
        return `<ul class="mt-3 pl-5 space-y-2 list-disc text-sm leading-relaxed text-[var(--text-muted)]">${items}</ul>`;
      }

      const tag = `h${headingLevel}`;
      return `<${tag} id="${escapeHtml(block.id)}" class="mt-6 text-lg font-semibold text-[var(--text)]">${renderRoadmapInline(
        block.text,
      )}</${tag}>`;
    })
    .join("\n");
}
