import { describe, expect, it } from "vitest";
import { escapeHtml, renderInlineMarkdown } from "./inlineMarkdown";

/**
 * The shared inline-Markdown renderer, on its own.
 *
 * Two contracts live here, and both are why this module exists rather than a
 * renderer inside each page:
 *
 * 1. **Escape first, then render.** The text it is given is data — a changelog
 *    highlight, a `ROADMAP.md` line — and data must never become markup. Every
 *    hostile input below is written the way a data file would carry it, and the
 *    assertion is on the *output characters*, not on the absence of a crash.
 * 2. **The page owns the link's appearance.** The renderer decides that something
 *    is a link and where it points; the class it carries is the caller's. That is
 *    what lets `/roadmap` keep emitting exactly the HTML its own suite asserts
 *    while `/changelog` styles its links like the rest of its page.
 */
describe("inline markdown rendering escapes before it renders", () => {
  it("renders plain text unchanged", () => {
    expect(renderInlineMarkdown("SSH tunnels no longer hang.")).toBe("SSH tunnels no longer hang.");
  });

  it("escapes the four characters that could become markup", () => {
    expect(escapeHtml(`<&>"`)).toBe("&lt;&amp;&gt;&quot;");
  });

  it("escapes a whole element a data file might carry", () => {
    expect(renderInlineMarkdown("<script>alert(1)</script>")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
  });

  it("escapes markup inside a code span instead of rendering it", () => {
    expect(renderInlineMarkdown("`<b>bold</b>`")).toBe("<code>&lt;b&gt;bold&lt;/b&gt;</code>");
  });

  it("escapes an attribute-breaking href", () => {
    const html = renderInlineMarkdown('[x](https://example.com/?a=1&b="2")');

    // Neither the `"` nor the `&` can end the attribute or start an entity of the
    // document's own: the href stays one escaped value however the URL is written.
    expect(html).toContain('href="https://example.com/?a=1&amp;b=&quot;2&quot;"');
  });

  it("escapes markup inside a link's text", () => {
    expect(renderInlineMarkdown("[<img onerror=x>](https://example.com/)")).toContain(
      "&lt;img onerror=x&gt;",
    );
  });
});

describe("the subset the site's documents actually use", () => {
  it("renders bold, code and italics", () => {
    expect(renderInlineMarkdown("**bold** and `code` and *italic*")).toBe(
      "<strong>bold</strong> and <code>code</code> and <em>italic</em>",
    );
  });

  it("keeps a single asterisk that is not a pair, like pg_get_*def", () => {
    expect(renderInlineMarkdown("pg_get_*def")).toBe("pg_get_*def");
  });

  it("keeps asterisks inside a code span", () => {
    expect(renderInlineMarkdown("`pg_get_*def`")).toBe("<code>pg_get_*def</code>");
  });

  it("leaves text it does not recognise exactly as written", () => {
    expect(renderInlineMarkdown("[not a link](and no paren")).toBe("[not a link](and no paren");
  });
});

describe("links", () => {
  it("opens an external link in its own tab, without a handle on this one", () => {
    const html = renderInlineMarkdown("[#62](https://github.com/AdrianBonpin/gridline/issues/62)");

    expect(html).toContain('href="https://github.com/AdrianBonpin/gridline/issues/62"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener"');
  });

  it("navigates an in-page anchor in place", () => {
    const html = renderInlineMarkdown("[0.8.0](#-shipped-080)");

    expect(html).toContain('href="#-shipped-080"');
    expect(html).not.toContain("target=");
  });

  it("resolves an href through the caller's resolver when it supplies one", () => {
    const html = renderInlineMarkdown("[AGENTS.md](./AGENTS.md)", {
      resolveHref: (href) => `https://example.com/${href.replace(/^\.\//, "")}`,
    });

    expect(html).toContain('href="https://example.com/AGENTS.md"');
  });

  it("carries the caller's class, and no class when the caller supplies none", () => {
    const styled = renderInlineMarkdown("[x](https://example.com/)", { linkClass: "underline" });
    expect(styled).toContain('class="underline"');

    expect(renderInlineMarkdown("[x](https://example.com/)")).not.toContain("class=");
  });
});
