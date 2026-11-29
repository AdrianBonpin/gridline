/**
 * Inline Markdown as HTML: **the one renderer the site's two Markdown-sourced
 * pages share.**
 *
 * `/roadmap` renders the repository's `ROADMAP.md` and `/changelog` renders
 * `src/data/changelog.ts`; both texts are written in Markdown and both pages ship
 * static HTML, so both need the same small job done at build time: turn the
 * inline subset those documents actually use — links, inline code, bold, italic —
 * into elements. That renderer used to live in `roadmap.ts`, which meant the
 * changelog had no renderer at all and served its Markdown literally. This module
 * is that renderer lifted out, unchanged in behaviour: `roadmap.ts` still exports
 * `renderRoadmapInline`, now a delegate that supplies its own href resolution, and
 * its tests still hold the exact output.
 *
 * Two rules, in this order:
 *
 * 1. **Escape first.** The text is data — a roadmap line, a changelog highlight —
 *    and it arrives from a file outside the site's own templates. Every character
 *    that reaches the output as text is escaped, and every attribute value is
 *    escaped, *before* any tag is built, so an accidental `<script>` in a
 *    highlight is characters a reader sees, never an element a browser runs.
 * 2. **Then render.** Only the four constructs above become elements, and only
 *    where the pattern matches; everything else stays escaped text.
 *
 * It is a deliberately small subset rather than a Markdown library: a link, a
 * code span, bold and italic are everything these two documents use, and a
 * renderer with no parser dependency cannot gain a feature (raw HTML passthrough,
 * say) that would undo rule 1.
 */

/** HTML-escape text for use as element content or inside a quoted attribute. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The subset, in one pass: code span, link, bold, italic. */
const INLINE = /(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(\*\*[^*]+\*\*)|(\*[^*]+\*)/g;

/**
 * How a link **inside rendered prose** looks, in one place.
 *
 * Both Markdown-sourced pages paint links the same way, so both name this
 * constant rather than each writing the classes out: the accent colour says
 * "link", and the underline is the affordance that does not depend on seeing
 * colour — on `/roadmap` the links sit inside `--text-muted` copy, where a colour
 * alone was measured at `rgb(95, 95, 95)` with `text-decoration: none`, i.e. 41 of
 * the page's 44 links were indistinguishable from the sentence around them.
 *
 * It is the page's appearance, not the renderer's decision (hence an option on
 * `renderInlineMarkdown` and not a rule inside it), but it is one appearance and
 * it lives here so `/roadmap` and `/changelog` cannot drift apart.
 */
export const BODY_LINK_CLASS =
  "text-[var(--primary)] hover:text-[var(--primary-hover)] underline";

export interface InlineMarkdownOptions {
  /**
   * Where a link points on the page being rendered. The default is the href the
   * document wrote, which is right for a document whose links are already
   * absolute (`changelog.ts`). The roadmap passes its own resolver, because a
   * repository-relative path there (`./AGENTS.md`) has to point at the file on
   * the repository rather than at a route this site does not serve.
   */
  resolveHref?: (href: string) => string;
  /**
   * Class(es) for a rendered `<a>`, or omitted for none. The page owns how a
   * link looks — the roadmap and the changelog want the same accent colour but
   * declare it in their own markup, and `roadmap.ts` must keep emitting the HTML
   * its tests already assert. `BODY_LINK_CLASS` above is that one appearance.
   */
  linkClass?: string;
}

/** Whether a resolved href leaves the page, and so opens in its own tab. */
function isExternal(href: string): boolean {
  return /^(?:https?:|mailto:)/i.test(href);
}

/**
 * Inline Markdown as HTML.
 *
 * Nested content recurses through this same function, so bold inside a link is
 * rendered and escaped like everything else; the recursion is what keeps rule 1
 * true for every path through the text.
 */
export function renderInlineMarkdown(text: string, options: InlineMarkdownOptions = {}): string {
  const resolveHref = options.resolveHref ?? ((href: string) => href);
  const linkClass = options.linkClass ? ` class="${escapeHtml(options.linkClass)}"` : "";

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
      // A link that leaves the page opens in its own tab and does not get a
      // handle on this one. A link that stays (an in-page anchor) is navigated
      // normally, so the reader's cursor stays in the page they are reading.
      const attributes = isExternal(href) ? ' target="_blank" rel="noopener"' : "";
      html += `<a href="${escapeHtml(href)}"${linkClass}${attributes}>${renderInlineMarkdown(
        link?.[1] ?? "",
        options,
      )}</a>`;
    } else if (token.startsWith("**")) {
      html += `<strong>${renderInlineMarkdown(token.slice(2, -2), options)}</strong>`;
    } else {
      html += `<em>${renderInlineMarkdown(token.slice(1, -1), options)}</em>`;
    }

    consumed = at + token.length;
  }

  return html + escapeHtml(text.slice(consumed));
}
