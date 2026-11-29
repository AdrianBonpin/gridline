import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { buildOfferById, type BuildOfferId } from "./buildOffers";
import {
  BUILT_INDEX,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * The download section at a 320 px viewport: **a file name may break, and the
 * page may not**.
 *
 * A release file name is one unbroken token (`Gridline_0.9.2_aarch64.dmg`), and
 * a grid item's automatic minimum size is its **min-content** width — for an
 * unbreakable token, the whole token. So the row's floor was the file name, and
 * at a 320 px viewport the page was 362 px wide:
 *
 * | viewport | `documentElement.scrollWidth` | `.build-offer-column` | its `scrollWidth` |
 * | :--- | :--- | :--- | :--- |
 * | 320 px | **362** | 272 | 338 |
 * | 360 px | **362** | 312 | 338 |
 *
 * The emphasised build's file measured 287.9 px inside a 272 px column (the
 * name at 14 px mono is 239.9 px, plus the pill's `1.5rem` padding on each
 * side), and `white-space: nowrap` on the emphasised pill applied at every
 * width, so the name could not give a single pixel. The rows that are not
 * emphasised were narrower than the column and never involved.
 *
 * **What only a browser can confirm, and what this file therefore does not
 * claim:** that the layout measures out. These assertions are structural — the
 * *cause* of the floor (a whole name with no place to break, held on one line)
 * and the *shape* of the fix (break opportunities inside the name; `nowrap`
 * only where the split layout gives the file its own track). The geometry was
 * measured in Chrome against the built site, and after the fix
 * `scrollWidth === clientWidth` at 320, 360, 390, 414, 768, 1024 and 1440 px,
 * with the column and all three lists fitting their container at each one. A
 * run that re-measures it is the release review; a run that restores the
 * `nowrap` at narrow widths fails here first.
 *
 * One engine note, from the same measurements: Chrome breaks at a `<wbr>` even
 * under `white-space: nowrap` (the pill wrapped, two line boxes, with the
 * property still reading `nowrap`), so the break opportunities alone removed
 * the measured overflow *there*. The `nowrap` is gated to the split layout all
 * the same, because CSS makes `nowrap` suppress the wrap opportunities `<wbr>`
 * introduces and only Chrome was measured — the gate is what makes the fix not
 * depend on one engine's reading of the two. Restoring the `nowrap` at every
 * width is the mutation this file was checked against, and it fails on the
 * assertion below rather than looking cosmetic.
 */

const required = REQUIRE_BUILT_SITE;
const built = builtPage();
const builtHtml = readBuiltPage();

const PAGE_SOURCE = readFileSync(join(WWW_ROOT, "src", "pages", "index.astro"), "utf8");
const VERSION = /const version = "([^"]+)"/.exec(PAGE_SOURCE)?.[1] ?? "";

/**
 * The longest run of characters a file name may have no break opportunity in.
 *
 * The tightest box a file name has to fit is the promoted build's pill at a
 * 320 px viewport, and it is measured, not guessed: 320 px minus the page's
 * `px-6` (24 px each side) is a 272 px column; the card's own `1.5rem` padding
 * and hairline border leave 222 px of card; the pill's `1.5rem` padding on each
 * side leaves **174 px** for the name at the pill's 14 px `Space Mono`, whose
 * advance measures 8.57 px per character — 20 characters. A run longer than
 * that is a run the narrow column cannot fit, which is exactly the floor this
 * file exists to keep out. The names the release serves today split into runs
 * of 9 (`Gridline_`, `.AppImage`) or fewer.
 */
const NARROW_RUN_BUDGET = 20;

/**
 * Every stylesheet the visitor is served, as one document.
 *
 * The site ships one bundle in `_astro/`, but Astro inlines a small component's
 * scoped styles into the page itself — and this section's are inlined, so the
 * rule this file judges arrives inside `index.html` rather than in the bundle.
 * Reading only the bundle would have found no `.build-offer-file` rule at all and
 * made every assertion below vacuous, which is why the count is asserted too.
 */
function servedCss(html: string): string {
  const assets = join(DIST, "_astro");
  const bundled = existsSync(assets)
    ? readdirSync(assets)
        .filter((name) => name.endsWith(".css"))
        .map((name) => readFileSync(join(assets, name), "utf8"))
    : [];
  const inlined = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1]);
  return [...bundled, ...inlined].join("\n");
}

interface CssRule {
  /** The `@media …` / `@supports …` preludes the rule sits inside. */
  context: string[];
  selectors: string[];
  declarations: { property: string; value: string }[];
}

/**
 * A block reader for the served stylesheet: each rule with the at-rule context
 * it sits in, its selector list, and its declarations. That is all this file
 * needs to answer "does this declaration apply at 320 px?".
 */
function readCss(css: string): CssRule[] {
  const rules: CssRule[] = [];

  const walk = (source: string, context: string[]) => {
    let prelude = "";
    let index = 0;
    while (index < source.length) {
      const char = source[index];
      if (char === "{") {
        let depth = 1;
        let end = index + 1;
        while (end < source.length && depth > 0) {
          if (source[end] === "{") depth += 1;
          else if (source[end] === "}") depth -= 1;
          end += 1;
        }
        const body = source.slice(index + 1, end - 1);
        const head = prelude.trim();
        if (head.startsWith("@")) {
          walk(body, [...context, head]);
        } else if (head) {
          rules.push({
            context,
            selectors: head.split(",").map((selector) => selector.trim()),
            declarations: body
              .split(";")
              .map((declaration) => {
                const [property, ...rest] = declaration.split(":");
                if (!property || rest.length === 0) return null;
                return {
                  property: property.trim().toLowerCase(),
                  value: rest.join(":").replace(/!important/i, "").trim().toLowerCase(),
                };
              })
              .filter((declaration): declaration is { property: string; value: string } =>
                declaration !== null,
              ),
          });
        }
        prelude = "";
        index = end;
        continue;
      }
      if (char === ";") {
        prelude = "";
        index += 1;
        continue;
      }
      prelude += char;
      index += 1;
    }
  };

  walk(css.replace(/\/\*[\s\S]*?\*\//g, ""), []);
  return rules;
}

/** A media query that only applies at or above `48rem` (768 px). */
const WIDE_ONLY = /\(\s*(?:min-)?width\s*[:>]=?\s*([0-9.]+)rem\s*\)/;

function isWideOnly(context: string[]): boolean {
  return context.some((prelude) => {
    const match = WIDE_ONLY.exec(prelude);
    return match !== null && Number.parseFloat(match[1]) >= 48;
  });
}

const css = servedCss(builtHtml);
const rules = readCss(css);

/** Rules that style a file name, whichever state and width they are written for. */
const fileRules = rules.filter((rule) =>
  rule.selectors.some((selector) => /\.build-offer-file(?![-\w])/.test(selector)),
);

/** The download section's own markup, sliced out of the served page. */
function servedSection(): string {
  const start = builtHtml.indexOf("data-build-offer-section");
  if (start === -1) return "";
  const end = builtHtml.indexOf("</section>", start);
  return end === -1 ? "" : builtHtml.slice(start, end);
}

/** The served file-name element of every offer, as a DOM element. */
function servedFileNames(): { id: string; element: Element }[] {
  const document_ = new JSDOM(builtHtml || "<!doctype html><html><body></body></html>").window.document;
  return [...document_.querySelectorAll("[data-build-offer]")].map((row) => ({
    id: row.getAttribute("data-build-offer") ?? "",
    element: row.querySelector(".build-offer-file") as Element,
  }));
}

describe.skipIf(!built && !required)("the download section fits a 320 px viewport", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
    expect(VERSION, "src/pages/index.astro has no `const version`").not.toBe("");
  });

  it("gives every file name somewhere to break", () => {
    // The defect, restated as markup: a name is one token, so a layout narrower
    // than the name has no line to put it on. The `<wbr>` elements are the
    // break opportunities that let the row shrink instead of the page growing.
    const served = servedFileNames();
    expect(served, "the served page renders no build offers").toHaveLength(6);

    for (const { id, element } of served) {
      expect(
        element.querySelectorAll("wbr").length,
        `${id}'s file name has no break opportunity, so it is the row's minimum width ` +
          "(at 320 px the pill holding it measured 287.9 px inside a 272 px column)",
      ).toBeGreaterThan(0);
    }
  });

  it("keeps every unbroken run of a file name within the narrow column's budget", () => {
    // A break opportunity the name cannot use is no help: what has to fit is the
    // longest run *between* two opportunities.
    const served = servedFileNames();
    const overBudget = served.flatMap(({ id, element }) =>
      element.innerHTML
        .split(/<wbr[^>]*>/)
        .map((part) => part.replace(/<[^>]+>/g, "").trim())
        .filter((part) => part.length > NARROW_RUN_BUDGET)
        .map((part) => `${id}: \`${part}\` (${part.length} > ${NARROW_RUN_BUDGET} characters)`),
    );

    expect(
      overBudget,
      "a run of a file name has no break opportunity inside it and is longer than the " +
        "narrow column can hold, so it floors the row and the page scrolls sideways",
    ).toEqual([]);
  });

  it("splits the name, it does not shorten it", () => {
    // The extension is what a visitor is looking for, so the fix must not touch a
    // character of the name: no ellipsis, no dropped version, no reordered parts.
    for (const { id, element } of servedFileNames()) {
      const offer = buildOfferById(id as BuildOfferId);
      expect(offer, `${id} is not a resolver offer`).toBeDefined();
      const served = (element.textContent ?? "").replace(/\s+/g, " ").trim();
      expect(
        served,
        `${id}'s file name is not served whole — breaking the name must add nothing and lose ` +
          "nothing (a `<wbr>` carries no text)",
      ).toBe(`${offer.assetName(VERSION)} →`);
    }
  });

  it("holds a file name on one line only where the layout gives it room", () => {
    // The cause, judged on the served stylesheet: `nowrap` applied at every width
    // is what turned the name into the row's floor. It is allowed only behind a
    // `min-width: 48rem` query, where the split layout gives the file its own
    // `auto` track and the name always has room. Below that, the name wraps.
    const oneLine = fileRules.flatMap((rule) =>
      rule.declarations
        .filter(
          (declaration) => declaration.property === "white-space" && declaration.value !== "normal",
        )
        .map((declaration) => ({ declaration, context: rule.context, selector: rule.selectors.join(", ") })),
    );

    expect(
      oneLine.length,
      "the served stylesheet sets no `white-space` on a file name at all, so this check proves " +
        "nothing — the wide layout is supposed to keep the name on one line",
    ).toBeGreaterThan(0);

    const appliedAtNarrowWidths = oneLine
      .filter((entry) => !isWideOnly(entry.context))
      .map((entry) => `${entry.selector} { white-space: ${entry.declaration.value} } (${entry.context.join(" ") || "no media query"})`);

    expect(
      appliedAtNarrowWidths,
      "a file name is held on one line at a narrow width. Its minimum width is the whole name " +
        "(287.9 px measured for `Gridline_0.9.2_aarch64.dmg` at 14 px mono), which floors the row " +
        "and scrolls the page sideways at 320 px (362 px). Keep `white-space: nowrap` behind a " +
        "`min-width: 48rem` query — above the split the name has a track of its own",
    ).toEqual([]);
  });

  it("does not make the row fit by hiding the part that does not", () => {
    // The other way to make a name stop flooring its row is to clip it. That
    // would close the symptom and trade it for a filename a visitor cannot read.
    const clipping = rules.flatMap((rule) =>
      rule.selectors
        .filter((selector) => /\.build-offer(?:-file|-list|-column)?(?![-\w])/.test(selector))
        .flatMap((selector) =>
          rule.declarations
            .filter(
              (declaration) =>
                (declaration.property === "overflow" ||
                  declaration.property === "overflow-x" ||
                  declaration.property === "text-overflow" ||
                  declaration.property === "overflow-wrap") &&
                /hidden|clip|ellipsis/.test(declaration.value),
            )
            .map((declaration) => `${selector} { ${declaration.property}: ${declaration.value} }`),
        ),
    );

    expect(
      clipping,
      "the download section hides the overflow a file name causes. The name is what a visitor " +
        "came for: it wraps (at its own separators) rather than being clipped",
    ).toEqual([]);
  });

  it("serves the whole section: six offers, every link, nothing dropped", () => {
    // A no-script visitor is the page's default, and this change is CSS plus
    // break opportunities — it may not add, remove or re-point a single offer.
    const section = servedSection();
    expect(section, "the served page has no Build Offer section").not.toBe("");

    const document_ = new JSDOM(`<!doctype html><html><body>${section}</body></html>`).window.document;
    const offers = [...document_.querySelectorAll("[data-build-offer]")] as HTMLAnchorElement[];

    expect(offers).toHaveLength(6);
    for (const offer of offers) {
      const id = offer.getAttribute("data-build-offer") ?? "";
      expect(offer.getAttribute("href"), `${id} serves no download link`).toContain("/download/v");
      expect(
        offer.getAttribute("href"),
        `${id} does not link to its own release asset`,
      ).toContain(buildOfferById(id as BuildOfferId).assetName(VERSION));
    }
  });
});

describe.skipIf(!built && !required)("the served stylesheet is the artifact this file judges", () => {
  it("reads the rules it claims to check", () => {
    // Every assertion above is vacuous against a stylesheet that was never read.
    expect(css.length, "no stylesheet was emitted into www/dist").toBeGreaterThan(0);
    expect(
      fileRules.length,
      "no served rule styles `.build-offer-file`, so the checks above would pass on anything",
    ).toBeGreaterThan(0);
  });
});
