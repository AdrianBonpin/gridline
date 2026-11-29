import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { AA_NORMAL_TEXT, contrastRatio, parseColour, type Rgba } from "./textContrast";
import { abbreviateType, tableByName } from "../components/hero/demoData";
import {
  BUILT_INDEX,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "./builtSite";
import { matchesGlob, parseDesignDocument } from "./designScale";

/**
 * The themes-and-accents showcase: **a minor feature, and a CSS-only one.**
 *
 * The landing page never mentioned that the app is themeable. The maintainer
 * asked for that gap closed as a *minor* showcase — the themes and the ten
 * accent presets, visualised — and the page's JavaScript budget is down to its
 * last few hundred bytes, which another ticket needs. So this contract is the
 * guarantee that the showcase stays a picture made of markup and CSS:
 *
 * 1. **It ships no JavaScript at all.** No island, no inline script, no addition
 *    to `landing.js`. The picker is ten native radio inputs and a `<label>` each,
 *    so it works with scripts disabled — which is also the page's standing rule.
 *    Its one import is the demo database's own data module, read at build time:
 *    an `.astro` file's frontmatter never reaches the browser, and the payload
 *    test measures that claim rather than trusting it.
 * 2. **It shows a populated app view, not a diagram of one.** After the first
 *    revision (three miniature windows of bars and dots) the maintainer asked for
 *    a real table: the showcase now draws the demo database's `users` table, with
 *    the app's column headers, abbreviated column types and row values — the same
 *    rows the Guided Tour's replica shows, imported rather than retyped so the
 *    picture cannot drift from the demo.
 * 3. **One container, two palettes, one slant.** The window is painted twice, in
 *    the app's dark palette and its light palette, and the light copy is clipped
 *    to the right of a slanted boundary. The slant is what carries the third mode:
 *    the app opens on System, so the boundary between the two palettes is the
 *    thing that moves. That is asserted in the *served* stylesheet, not just in
 *    the source, because a clip-path that never reaches the build is a vertical
 *    seam and the picture would still look fine.
 * 4. **The values it shows are the app's real ones**, read from `desktop/src`
 *    rather than typed from memory: the ten presets in `AccentPicker.tsx` order,
 *    and the dark/light palettes from `desktop/src/index.css`. The app's default
 *    accent is `#2563EB` (blue) — the maintainer's own instance is violet because
 *    they picked a preset, so violet must never be presented as the default.
 * 5. **One swatch repaints both halves.** The nine selectors that are not the
 *    first preset, the rule that carries `--app-accent` into the picture, and the
 *    fact that it is layer-agnostic (so the clipped copy is painted with the same
 *    accent) are all asserted here.
 * 6. **The app's palette stays in a bounded element.** The swatches and the window
 *    carry the application's values, so they live in `src/styles/app-preview.css`,
 *    which `www/DESIGN.md` declares exempt beside the Demo Replica's token layer.
 *    That file paints — backgrounds, text and hairline colours — and nothing else:
 *    no layout, no spacing, no radius, no motion, and no rule that escapes its own
 *    scope. The slant and the interaction states are site chrome and live in
 *    `global.css`, where the site's own scale governs them.
 * 7. **The controls are usable without sight of the colour.** A named radio
 *    group, keyboard operation (native radios), and a selected state drawn as a
 *    hairline ring plus a size change — never the swatch's hue alone.
 *
 * The artifact contracts read `www/dist` and skip themselves on a checkout that
 * has not built; `GRIDLINE_REQUIRE_BUILT_SITE=1` makes a missing build a failure,
 * the same shape as every other served-HTML contract in this suite.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();
const builtIndexHtml = readBuiltPage();

/** The repository root, so the app's own source is the authority for the values. */
const REPO_ROOT = join(WWW_ROOT, "..");
const COMPONENT = join(WWW_ROOT, "src/components/sections/ThemeShowcase.astro");
const STYLESHEET = join(WWW_ROOT, "src/styles/app-preview.css");
const GLOBAL_STYLESHEET = join(WWW_ROOT, "src/styles/global.css");
const DESIGN_DOCUMENT = join(WWW_ROOT, "DESIGN.md");

const componentSource = existsSync(COMPONENT) ? readFileSync(COMPONENT, "utf8") : "";
const stylesheetSource = existsSync(STYLESHEET) ? readFileSync(STYLESHEET, "utf8") : "";
const globalStylesheetSource = existsSync(GLOBAL_STYLESHEET)
  ? readFileSync(GLOBAL_STYLESHEET, "utf8")
  : "";

/** Every stylesheet the build emitted, as one string (the site ships one bundle). */
function servedCss(): string {
  const astro = join(DIST, "_astro");
  if (!existsSync(astro)) return "";
  return readdirSync(astro)
    .filter((name) => name.endsWith(".css"))
    .map((name) => readFileSync(join(astro, name), "utf8"))
    .join("\n");
}

/** The showcase's own markup, sliced out of the served page. */
function servedShowcase(): string {
  const start = builtIndexHtml.indexOf('data-showcase="themes"');
  if (start === -1) return "";
  const end = builtIndexHtml.indexOf("</section>", start);
  return end === -1 ? "" : builtIndexHtml.slice(start, end);
}

/** The served header row of the picture — the row that draws the column names. */
function servedHeaderRow(): string {
  const section = servedShowcase();
  const marker = section.indexOf('class="app-mock__row grid grid-cols-12 border-b');
  expect(marker, "the served picture draws no header row").toBeGreaterThan(-1);
  const start = section.lastIndexOf("<div", marker);
  const next = section.indexOf('<div class="app-mock__row', marker);
  expect(next, "the served picture serves no rows under its header").toBeGreaterThan(-1);
  return section.slice(start, next);
}

/** Each header cell's classes and the markup inside it, in the picture's order. */
function servedHeaderCells(): Array<{ classes: string[]; inner: string; typeClasses: string[] }> {
  return [...servedHeaderRow().matchAll(/<div class="(app-mock__cell[^"]*)">([\s\S]*?)<\/div>/g)].map(
    (match) => ({
      classes: match[1].split(/\s+/),
      inner: match[2],
      typeClasses: (/<span class="(app-mock__muted[^"]*)">/.exec(match[2])?.[1] ?? "").split(/\s+/),
    }),
  );
}

/** The demo's own `users` table: what the picture is a picture of. */
const USERS = tableByName("users");

/** The four columns the picture shows, in the app's grid order. */
const SHOWN_COLUMNS = ["id", "name", "email", "role"] as const;

/** The demo rows the picture serves, as the strings a visitor reads. */
const SHOWN_ROWS = USERS.rows.slice(0, 6).map((row) =>
  SHOWN_COLUMNS.map((name) => String(row[USERS.columns.findIndex((column) => column.name === name)])),
);

/* ------------------------------------------------------------------------- *
 * The app's real values, read from the desktop application
 * ------------------------------------------------------------------------- */

/** `ACCENT_PRESETS` from `desktop/src/components/ui/AccentPicker.tsx`, in order. */
function appAccentPresets(): string[] {
  const source = readFileSync(join(REPO_ROOT, "desktop/src/components/ui/AccentPicker.tsx"), "utf8");
  const block = /const ACCENT_PRESETS = \[([\s\S]*?)\]/.exec(source);
  expect(block, "desktop/src/components/ui/AccentPicker.tsx declares no ACCENT_PRESETS array").not.toBeNull();
  return [...block![1].matchAll(/"(#[0-9a-fA-F]{6})"/g)].map((match) => match[1].toUpperCase());
}

/** One `:root… { … }` (or `@theme { … }`) block from the app's stylesheet, as property → value. */
function appCssBlock(selector: RegExp): Record<string, string> {
  const css = readFileSync(join(REPO_ROOT, "desktop/src/index.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const match = selector.exec(css);
  expect(match, `desktop/src/index.css has no ${selector} block`).not.toBeNull();
  const body = css.slice(css.indexOf("{", match!.index) + 1, css.indexOf("}", match!.index));
  const declarations: Record<string, string> = {};
  for (const declaration of body.split(";")) {
    const colon = declaration.indexOf(":");
    if (colon === -1) continue;
    const property = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (property.startsWith("--color-")) declarations[property] = value;
  }
  return declarations;
}

const APP_DARK = appCssBlock(/(^|\n)@theme\b/);
const APP_LIGHT = appCssBlock(/(^|\n):root\.light\b/);
const APP_PRESETS = appAccentPresets();

/** The app's default accent — the value its settings store starts on. */
function appDefaultAccent(): string {
  const schema = readFileSync(
    join(REPO_ROOT, "desktop/src-tauri/src/store/settings_schema.rs"),
    "utf8",
  );
  const entry = /key: "accent_color",[\s\S]*?default: "(#[0-9a-fA-F]{6})"/.exec(schema);
  expect(entry, "the settings schema declares no accent_color default").not.toBeNull();
  return entry![1].toUpperCase();
}

/**
 * The custom properties `src/styles/app-preview.css` declares in its base
 * `.app-palette` block — the palette itself, before any `:checked` override.
 */
function paletteTokens(): Array<{ property: string; value: string }> {
  const css = stylesheetSource.replace(/\/\*[\s\S]*?\*\//g, "");
  const open = /\.app-palette\s*\{/.exec(css);
  if (!open) return [];
  const body = css.slice(open.index + open[0].length, css.indexOf("}", open.index));
  return [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;{}]+)/g)].map((match) => ({
    property: match[1],
    value: match[2].trim(),
  }));
}

const rawToken = (name: string): string | undefined =>
  paletteTokens().find((declaration) => declaration.property === name)?.value;

/** A token's value, as written (hexes compared case-insensitively where it matters). */
const tokenValue = (name: string): string | undefined => rawToken(name)?.toUpperCase();

/** A token's colour, following `var(--…)` indirection to its own declarations. */
function resolvedToken(name: string): string | undefined {
  let value = rawToken(name);
  for (let hops = 0; hops < 4 && value; hops += 1) {
    const reference = /^var\((--[a-z0-9-]+)\)$/.exec(value.trim());
    if (!reference) break;
    value = rawToken(reference[1]);
  }
  return value?.toUpperCase();
}

/** Every rule in a stylesheet, as `{ selectors, body }` — whitespace-insensitive. */
function cssRules(css: string): Array<{ selectors: string; body: string }> {
  const rules: Array<{ selectors: string; body: string }> = [];
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const match of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1].trim();
    if (!selectors || selectors.startsWith("@")) continue;
    rules.push({ selectors, body: match[2].replace(/\s+/g, " ").trim() });
  }
  return rules;
}

/* ------------------------------------------------------------------------- *
 * The values it shows are the app's, not invented
 * ------------------------------------------------------------------------- */

describe("the showcase shows the application's real palette", () => {
  it("declares all ten accent presets, in the app's own order", () => {
    expect(APP_PRESETS, "the app's presets could not be read").toHaveLength(10);
    const declared = APP_PRESETS.map((_, index) => tokenValue(`--accent-${index + 1}`));
    expect(declared, "src/styles/app-preview.css does not declare the app's ten presets, in order").toEqual(
      APP_PRESETS,
    );
  });

  it("paints the picture with the app's own accent until a visitor picks one", () => {
    // The app's default is blue; the maintainer's violet is a user preference he
    // chose, never the product's identity.
    const defaultAccent = appDefaultAccent();
    expect(APP_PRESETS[0], "the app's own default accent is not its first preset").toBe(defaultAccent);
    expect(resolvedToken("--app-accent"), "the picture does not start on the app's default accent").toBe(
      defaultAccent,
    );
    const checked = /<input[^>]*id="showcase-accent-1"[^>]*\bchecked\b/.test(servedShowcase());
    expect(checked, "the first preset (the app's default) is not the served selection").toBe(true);
  });

  it("tints the one selected row with the tint the app gives a selected row", () => {
    // The picture draws *a selected row*, so its tint is the app's selected-row
    // tint and not a nearby number. The app's grid is the authority
    // (`VirtualDataGrid.tsx`): a selected row is `bg-accent/5`, while `bg-accent/10`
    // is the one *active cell* — with an inset accent ring — which the picture does
    // not draw. The value and the sentence beside it must both say so.
    const source = readFileSync(join(REPO_ROOT, "desktop/src/components/grid/VirtualDataGrid.tsx"), "utf8");
    const selected = /isSelected \? "bg-accent\/(\d+)"/.exec(source);
    expect(selected, "the app's grid no longer tints a selected row with bg-accent/N").not.toBeNull();
    const percent = Number(selected![1]);
    expect(
      rawToken("--app-accent-tint"),
      `the picture's selected-row tint is not the app's bg-accent/${percent}`,
    ).toBe(`color-mix(in srgb, var(--app-accent) ${percent}%, transparent)`);
    expect(
      stylesheetSource.includes(`bg-accent/${percent}`),
      `app-preview.css's --app-accent-tint comment does not name the app's bg-accent/${percent}, ` +
        "so the value asserts no provenance it actually has",
    ).toBe(true);
  });

  it("carries the app's dark palette, value for value", () => {
    for (const [property, value] of Object.entries(APP_DARK)) {
      if (property === "--color-accent" || property === "--color-accent-hover" || property === "--color-accent-muted") {
        continue; // the accent is the picker's, not a palette constant
      }
      const ours = tokenValue(property.replace("--color-", "--app-").concat("-dark"));
      expect(ours, `the dark half does not carry the app's ${property} (${value})`).toBe(value.toUpperCase());
    }
  });

  it("carries the app's light palette, value for value", () => {
    for (const [property, value] of Object.entries(APP_LIGHT)) {
      if (property.startsWith("--color-accent")) continue;
      const ours = tokenValue(property.replace("--color-", "--app-").concat("-light"));
      expect(ours, `the light half does not carry the app's ${property} (${value})`).toBe(value.toUpperCase());
    }
  });

  it("ships both palettes and every preset in the served stylesheet", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const css = servedCss();
    expect(css, "the build emitted no stylesheet").not.toBe("");
    const shipped = new Set(
      [...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((match) => {
        // Lightning CSS minifies `#ffffff` to `#fff`, so the served form is
        // compared expanded rather than as written.
        const written = match[0].slice(1);
        const expanded =
          written.length === 3 || written.length === 4
            ? written
                .split("")
                .map((character) => character + character)
                .join("")
            : written;
        return `#${expanded.slice(0, 6).toUpperCase()}`;
      }),
    );
    for (const [property, value] of Object.entries({ ...APP_DARK, ...APP_LIGHT })) {
      if (property.startsWith("--color-accent")) continue;
      expect(shipped.has(value.toUpperCase()), `${value} (${property}) never reaches the served stylesheet`).toBe(
        true,
      );
    }
    for (const preset of APP_PRESETS) {
      expect(shipped.has(preset), `the preset ${preset} never reaches the served stylesheet`).toBe(true);
    }
  });

  it("keeps every text weight readable on the surface the picture puts it on", () => {
    // Requirement 8, measured rather than eyeballed: the picture paints text with
    // the app's own tokens, so those tokens have to clear AA on every surface the
    // picture puts text on. No dimmer value is invented to get there.
    //
    // The pairing is the picture's, and it is not uniform, for a measured reason:
    // the app's own muted weight on its own raised surface measures 4.40:1 in the
    // light palette (`#71717A` on `#F4F4F5`), under AA. So the picture keeps the
    // muted weight on the canvas and the surface, and puts only the full text
    // weight on the raised one (the grid's status line). Painting muted text there
    // would be a contrast defect inherited from a surface this page cannot change;
    // dimming the token to "fix" it would be inventing a colour the app does not
    // have.
    const painted: Array<{ weight: string; surfaces: string[] }> = [
      { weight: "text", surfaces: ["canvas", "surface", "surface-raised"] },
      { weight: "text-muted", surfaces: ["canvas", "surface"] },
    ];
    for (const tone of ["dark", "light"] as const) {
      for (const { weight, surfaces } of painted) {
        for (const surface of surfaces) {
          const backdrop = parseColour(rawToken(`--app-${surface}-${tone}`) ?? "");
          expect(backdrop, `the ${tone} palette declares no ${surface} colour`).not.toBeNull();
          const ink = parseColour(rawToken(`--app-${weight}-${tone}`) ?? "");
          expect(ink, `the ${tone} palette declares no ${weight} colour`).not.toBeNull();
          const ratio = contrastRatio(ink as Rgba, backdrop as Rgba);
          expect(
            ratio,
            `${rawToken(`--app-${weight}-${tone}`)} on ${rawToken(`--app-${surface}-${tone}`)} ` +
              `(${tone} ${surface}) measures ${ratio.toFixed(2)}:1, under the ${AA_NORMAL_TEXT}:1 floor`,
          ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
        }
      }
    }
  });
});

/* ------------------------------------------------------------------------- *
 * One container, populated, painted twice
 * ------------------------------------------------------------------------- */

describe("the showcase draws one populated app view, not three diagrams", () => {
  it("serves a single split container instead of a row of miniature windows", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const section = servedShowcase();
    expect(section, "the served page carries no themes showcase").not.toBe("");
    expect(
      (section.match(/app-mock--split/g) ?? []).length,
      "the showcase does not serve exactly one split container",
    ).toBe(1);
    // The three side-by-side miniatures are what the maintainer asked to replace;
    // the third mode is now the slanted boundary rather than a third picture.
    expect(section, "a third miniature window is still served").not.toMatch(/app-mock--system/);
    expect(
      (section.match(/<figure\b/g) ?? []).length,
      "the container is not served as one figure",
    ).toBe(1);
  });

  it("serves the demo's real column headers, types and cell values", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const section = servedShowcase();
    for (const column of SHOWN_COLUMNS) {
      const declared = USERS.columns.find((candidate) => candidate.name === column)!;
      expect(section, `the picture's header never names the column ${column}`).toContain(`>${column}<`);
      expect(
        section,
        `the picture does not print the app's abbreviated type for ${column} (${abbreviateType(declared.data_type)})`,
      ).toContain(`>${abbreviateType(declared.data_type)}<`);
    }
    for (const row of SHOWN_ROWS) {
      for (const value of row) {
        expect(section, `the picture never serves the demo value "${value}"`).toContain(value);
      }
    }
    expect(section, "the picture does not report how many rows it shows").toContain(
      `${SHOWN_ROWS.length} rows`,
    );
  });

  it("paints the whole view twice, once per palette, so the halves cannot drift", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const section = servedShowcase();
    expect((section.match(/app-mock--dark/g) ?? []).length, "the picture has no dark half").toBe(1);
    expect((section.match(/app-mock--light/g) ?? []).length, "the picture has no light half").toBe(1);
    // Every value of the demo appears once per half: the light copy is a duplicate
    // of the same markup, not a second, hand-made picture that could disagree. (A
    // value the demo repeats is expected as many times as it occurs in the rows,
    // twice over; the id column is skipped because `split("1")` would count class
    // names like `h-1`.)
    for (const value of new Set(SHOWN_ROWS.flat().filter((cell) => /[a-z]/i.test(cell)))) {
      const occurrences = SHOWN_ROWS.flat().filter((cell) => cell === value).length;
      expect(
        section.split(value).length - 1,
        `"${value}" is not painted once in each half`,
      ).toBe(occurrences * 2);
    }
  });

  it("hides the picture from the accessibility tree and names both halves beside it", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const section = servedShowcase();
    for (const match of section.matchAll(/<div class="app-mock--(?:dark|light) app-mock__layer"[^>]*>/g)) {
      expect(match[0], `a palette layer is exposed to the accessibility tree: ${match[0]}`).toContain(
        'aria-hidden="true"',
      );
    }
    const caption = /<figcaption[^>]*>([\s\S]*?)<\/figcaption>/.exec(section);
    expect(caption, "the split container carries no caption").not.toBeNull();
    const text = caption![1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    expect(text, "the caption does not label the left half").toContain("Dark");
    expect(text, "the caption does not label the right half").toContain("Light");
    expect(text.toLowerCase(), "the caption does not say what the boundary is").toContain("system");
  });

  it("worries about the narrow viewport structurally: hidden columns, truncation, no fixed widths", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const section = servedShowcase();
    // At 390 px the picture drops its widest column rather than scrolling a table
    // the container cannot fit: the email column is `hidden` and returns at `md`.
    // (A browser still has to confirm the page itself does not scroll sideways;
    // the measured screenshot at 390 is what says that.)
    const layer = /<div class="app-mock--dark app-mock__layer"[\s\S]*?<div class="app-mock--light/.exec(section);
    expect(layer, "the dark half is not served before the light one").not.toBeNull();
    const dark = layer![0];
    const cells = [...dark.matchAll(/<div class="([^"]*\bcol-span-[^"]*)"/g)].map((match) =>
      match[1].split(/\s+/),
    );
    expect(cells.length, "the picture serves no grid cells").toBeGreaterThan(0);
    expect(
      cells.some((classes) => classes.includes("hidden") && classes.includes("md:block")),
      "no column is dropped for the narrow viewport, so the widest one would be clipped",
    ).toBe(true);
    for (const classes of cells) {
      expect(classes, `a cell does not truncate: ${classes.join(" ")}`).toContain("truncate");
      expect(
        classes.some((name) => /^(?:w|min-w)-\[/.test(name)),
        `a cell writes a fixed width, which cannot fit a 390 px container: ${classes.join(" ")}`,
      ).toBe(false);
    }
    // Four columns per row: two mobile spans (the email cell is hidden) and four
    // from `md` up, each summing to the grid's twelve.
    for (let row = 0; row < cells.length; row += SHOWN_COLUMNS.length) {
      const group = cells.slice(row, row + SHOWN_COLUMNS.length);
      const base = group.filter((classes) => !classes.includes("hidden"));
      const sum = (tokens: string[], prefix: string) =>
        tokens.reduce((total, name) => {
          const match = new RegExp(`^${prefix}:?col-span-(\\d+)$`).exec(name);
          return total + (match ? Number(match[1]) : 0);
        }, 0);
      expect(
        sum(base.flat(), ""),
        `a row does not fill the 12-column grid at the base breakpoint: ${JSON.stringify(base)}`,
      ).toBe(12);
      expect(
        sum(group.flat(), "md"),
        `a row does not fill the 12-column grid at md: ${JSON.stringify(group)}`,
      ).toBe(12);
    }
  });

  it("serves every header label edge to edge, so no collapsed space can eat it", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    // The defect this test exists for: a header cell is drawn as `px-3` (24 px),
    // the primary key's 4 px dot and its `mr-1` margin, and the label at 12 px
    // mono. A newline between two inline elements collapses to one space — 7.2 px
    // at this size — and the `id` cell has none to spare: with the space it needs
    // 54 px against a 47 px cell at 390 px, and a browser answers that by drawing
    // `• …` with the label gone. So the children of a header cell are written with
    // no whitespace between them, and the gap is the margin alone.
    const cells = servedHeaderCells();
    expect(cells.length, "the served picture carries no header cells").toBe(SHOWN_COLUMNS.length);
    for (const [index, cell] of cells.entries()) {
      const name = SHOWN_COLUMNS[index];
      const type = abbreviateType(USERS.columns.find((column) => column.name === name)!.data_type);
      expect(
        cell.inner,
        `the header cell for \`${name}\` serves collapsible whitespace between its inline boxes, ` +
          "which costs the cell a space it does not have",
      ).not.toMatch(/>\s+</);
      const label = /<span class="app-mock__text">([^<]*)<\/span>/.exec(cell.inner);
      expect(label, `the header cell for \`${name}\` serves no label span`).not.toBeNull();
      expect(label![1], `the header cell's label is not the column name`).toBe(name);
      // The cell's served text is the label and the type, run together: no space
      // anywhere, and certainly not a label that is empty beside its dot.
      expect(
        cell.inner.replace(/<[^>]+>/g, ""),
        `the header cell for \`${name}\` serves text other than its label and its type`,
      ).toBe(`${name}${type}`);
    }
  });

  it("gives the primary key column room at every step, and shows types only where there is room", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const cells = servedHeaderCells();
    const spanAt = (cell: { classes: string[] }, prefix: string): number => {
      const pattern = prefix ? new RegExp(`\\b${prefix}:col-span-(\\d+)`) : /(?:^|\s)col-span-(\d+)/;
      const match = pattern.exec(cell.classes.join(" "));
      expect(match, `a header cell carries no ${prefix || "base"} span: ${cell.classes.join(" ")}`).not.toBeNull();
      return Number(match![1]);
    };

    // Below `md` the picture is the full width of a phone; at 320 px its grid is
    // 220 px, so two of twelve columns are 36 px against the 47 px `id` needs with
    // its dot. Three columns are 55 px — room, not a sub-pixel coincidence — and
    // `role` gives one back (`admin`/`editor`/`viewer` and, below `lg`, no type at
    // all need far less than `id`'s dot + label).
    expect(spanAt(cells[0], ""), "the id column is not widened below md").toBeGreaterThanOrEqual(3);
    expect(spanAt(cells[3], ""), "the role column does not take the width the id column needed").toBe(4);

    // From `md` the picture is the right-hand eight columns of a two-column
    // layout — 423 px of grid at 768 px — which is narrower than the full-width
    // phone picture at 620 px. Four type-decorated header cells each need ~80–100
    // px of content there, so the types wait for `lg` instead of being clipped at
    // `md`.
    for (const cell of cells) {
      expect(
        cell.typeClasses,
        `a header cell's type is not gated to lg, where the picture's widest step has room for it: ` +
          cell.typeClasses.join(" "),
      ).toContain("lg:inline");
      expect(
        cell.typeClasses,
        "a header cell's type still appears at md, where four type-decorated cells do not fit",
      ).not.toContain("md:inline");
    }
  });
});

/* ------------------------------------------------------------------------- *
 * It is delivered as markup and CSS, with no JavaScript anywhere
 * ------------------------------------------------------------------------- */

describe("the showcase adds no JavaScript", () => {
  it("its component is a template, its stylesheet and the demo's own data", () => {
    expect(componentSource, "the showcase component is missing").not.toBe("");
    for (const construct of [
      { pattern: /<script\b/i, what: "a <script> element" },
      { pattern: /\bclient:[a-z]/i, what: "a hydration directive" },
      { pattern: /\bis:inline\b/i, what: "an inline script directive" },
      { pattern: /\bon(?:click|change|input|submit)=/i, what: "an inline event handler" },
      { pattern: /addEventListener|querySelector|document\./i, what: "a DOM script" },
    ]) {
      expect(construct.pattern.test(componentSource), `ThemeShowcase.astro carries ${construct.what}`).toBe(false);
    }
    // One import, and only one: the demo database's data module, read while the
    // page is built. An `.astro` frontmatter never reaches the browser, so this is
    // markup and CSS like everything else here — `panel-payload.test.ts` measures
    // the claim, and so does the reviewer's `scripts/measure-payload.ts`.
    const imports = [...componentSource.matchAll(/^\s*import\s+[\s\S]*?\bfrom\s+["']([^"']+)["']/gm)].map(
      (match) => match[1],
    );
    expect(imports, "the showcase imports something other than the demo's data").toEqual([
      "../hero/demoData",
    ]);
  });

  it("its stylesheet paints and nothing else", () => {
    // The exemption `www/DESIGN.md` declares is for the *application's palette*
    // inside a bounded element: the backgrounds, the text and the hairlines the
    // window is drawn with. Layout, spacing, radii, the slant and the interaction
    // states are site decisions and belong in the governed markup and
    // `global.css`, so they may not appear here.
    const css = stylesheetSource.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css, "src/styles/app-preview.css is missing").not.toBe("");
    for (const match of css.matchAll(/(^|[{};]\s*)([a-z-]+)\s*:\s*([^;{}]+)/g)) {
      const property = match[2].trim();
      const value = match[3].trim();
      if (property.startsWith("--")) continue;
      expect(
        ["background-color", "color", "border-color"],
        `app-preview.css writes ${property}: ${value}; the exemption is for paint only`,
      ).toContain(property);
      expect(value, `app-preview.css writes ${property}: ${value}, which is not one of its own tokens`).toMatch(
        /^var\(--[a-z0-9-]+\)$/,
      );
    }
    const declared = new Set(paletteTokens().map((declaration) => declaration.property));
    for (const name of declared) {
      expect(
        /^--(?:accent-\d+|app-)/.test(name),
        `app-preview.css declares ${name}, which is outside the application's palette namespace`,
      ).toBe(true);
    }
  });

  it("every selector it writes stays inside its own scope", () => {
    const css = stylesheetSource.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const match of css.matchAll(/(^|\n)\s*([^{}\n][^{}]*)\{/g)) {
      const selectorList = match[2].trim();
      if (!selectorList || selectorList.startsWith("@")) continue;
      for (const selector of selectorList.split(",")) {
        expect(
          /^\.(?:app-palette|app-mock)(?:$|[^a-z0-9])/.test(selector.trim()),
          `app-preview.css styles ${selector.trim()}, which is outside the showcase's scope — ` +
            `the exemption must not reach site chrome`,
        ).toBe(true);
      }
    }
  });

  it("ships every preset and no foreign hex, so the exemption cannot grow", () => {
    const allowed = new Set<string>([...APP_PRESETS, ...Object.values(APP_DARK), ...Object.values(APP_LIGHT)]);
    const written = [...stylesheetSource.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((match) => match[0].toUpperCase());
    expect(written.length, "app-preview.css declares no colour at all").toBeGreaterThan(0);
    for (const hex of written) {
      expect(allowed.has(hex), `app-preview.css writes ${hex}, which is not a value the application declares`).toBe(
        true,
      );
    }
  });

  it("is the exemption www/DESIGN.md declares, and only that", () => {
    const { scale } = parseDesignDocument(readFileSync(DESIGN_DOCUMENT, "utf8"));
    const exemption = scale.exempt.find((entry) => matchesGlob("src/styles/app-preview.css", entry.glob));
    expect(
      exemption,
      "www/DESIGN.md does not exempt src/styles/app-preview.css, so the palette it carries would be judged " +
        "against the website's scale instead of the application's",
    ).toBeDefined();
    expect(exemption!.reason.length, "the exemption carries no reason").toBeGreaterThan(80);
  });

  it("served the page without a script tag or an island in the showcase", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const section = servedShowcase();
    expect(section, "the served page carries no themes showcase").not.toBe("");
    expect(section).not.toMatch(/<script\b/i);
    expect(section).not.toMatch(/astro-island/i);
  });
});

/* ------------------------------------------------------------------------- *
 * The slant: one boundary, drawn in CSS, in the artifact a visitor gets
 * ------------------------------------------------------------------------- */

describe("the two halves are divided by a real slanted edge", () => {
  /** The `clip-path` polygon the served stylesheet gives the light half. */
  function servedSlant(): { selectors: string; body: string; points: Array<[number, number]> } | null {
    for (const rule of cssRules(servedCss())) {
      const polygon = /clip-path: ?polygon\(([^)]*)\)/.exec(rule.body);
      if (!polygon) continue;
      const points = polygon[1]
        .split(",")
        .map((pair) => pair.trim().split(/\s+/))
        .map(([x, y]) => [Number.parseFloat(x), Number.parseFloat(y)] as [number, number]);
      return { selectors: rule.selectors, body: rule.body, points };
    }
    return null;
  }

  it("clips the light copy rather than painting a vertical seam", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const slant = servedSlant();
    expect(slant, "the served stylesheet carries no clip-path, so the halves meet on a vertical line").not.toBeNull();
    expect(slant!.selectors, "the clip-path is not applied to the light half alone").toContain("app-mock--light");
    expect(slant!.body, "the clipped half is not laid over the other one").toMatch(/position: ?absolute/);
    expect(slant!.body, "the two halves are not the same box").toMatch(/inset: ?0/);

    // Four corners, and the left edge leans: the points where the boundary starts
    // (the dark/light seam) are diagonal, not vertical. Reading the polygon is the
    // assertion that the division is a slant and not a seam that merely looks fine.
    expect(slant!.points, "the clip-path is not a polygon of four corners").toHaveLength(4);
    const leftEdge = slant!.points.filter(([x]) => x !== 0 && x !== 100);
    expect(leftEdge, "the polygon has no slanted edge").toHaveLength(2);
    const [top, bottom] = leftEdge;
    expect(
      top[0],
      `the boundary runs from ${top[0]}% at the top to ${bottom[0]}% at the bottom: that is a vertical seam`,
    ).not.toBe(bottom[0]);
    expect(top[0], "the boundary does not pass through the middle of the window").toBeGreaterThan(50);
    expect(bottom[0], "the boundary does not pass through the middle of the window").toBeLessThan(50);
  });

  it("keeps the slant a slant on a phone, where a percentage leans less", () => {
    // The angle is a fraction of the container's width, so the same fraction is a
    // smaller lean in a 300 px window. Below `md` the boundary leans further, so
    // the picture reads as a slash on a phone instead of a nearly straight seam.
    // Both polygons live in `global.css`: geometry is site chrome, not palette.
    const polygons = [...globalStylesheetSource.matchAll(/clip-path: polygon\(([^)]*)\)/g)];
    expect(polygons.length, "global.css declares no slant at all").toBeGreaterThanOrEqual(1);
    expect(
      polygons.length,
      "the slant has no narrow-viewport form, so it flattens to a seam at 390 px",
    ).toBeGreaterThanOrEqual(2);
    expect(globalStylesheetSource, "the narrow slant is not behind a media query").toMatch(
      /@media[^{]*\(max-width: ?48rem\)[^{]*\{[\s\S]*?clip-path: polygon/,
    );
    // ... and the palette stylesheet is not where any of that lives.
    expect(stylesheetSource, "app-preview.css carries geometry, which is not the palette").not.toMatch(
      /clip-path/,
    );
  });
});

/* ------------------------------------------------------------------------- *
 * What a visitor gets: every preset, every half, and a usable control
 * ------------------------------------------------------------------------- */

describe.skipIf(!built && !required)("the served showcase", () => {
  it("serves all ten accents, in order, as text a screen reader can read", () => {
    const section = servedShowcase();
    const positions = APP_PRESETS.map((preset) => section.indexOf(preset));
    for (const [index, at] of positions.entries()) {
      expect(at, `the served showcase never names the preset ${APP_PRESETS[index]}`).toBeGreaterThan(-1);
    }
    expect([...positions].sort((a, b) => a - b), "the presets are not served in the app's order").toEqual(positions);
  });

  it("groups the accent picker under one label, and names every option", () => {
    const section = servedShowcase();
    expect(section, "the accent picker is not a fieldset").toMatch(/<fieldset\b/);
    const legend = /<legend[^>]*>([\s\S]*?)<\/legend>/.exec(section);
    expect(legend, "the accent fieldset carries no legend").not.toBeNull();
    expect(legend![1].replace(/<[^>]+>/g, "").trim()).toBe("Accent");

    const inputs = [...section.matchAll(/<input\b[^>]*>/g)].map((match) => match[0]);
    expect(inputs, "the showcase serves no accent control at all").toHaveLength(APP_PRESETS.length);
    const names = new Set<string>();
    const ids: string[] = [];
    for (const input of inputs) {
      expect(input, "an accent control is not a radio, so it cannot be operated as a group").toMatch(/type="radio"/);
      const name = /name="([^"]+)"/.exec(input)?.[1];
      const id = /id="([^"]+)"/.exec(input)?.[1];
      expect(name, `an accent control has no group name: ${input}`).toBeDefined();
      expect(id, `an accent control has no id for its label to point at: ${input}`).toBeDefined();
      names.add(name!);
      ids.push(id!);
    }
    expect(names.size, "the accent controls are not one radio group").toBe(1);
    expect(ids, "the accent controls do not serve one option per preset").toEqual(
      APP_PRESETS.map((_, index) => `showcase-accent-${index + 1}`),
    );

    for (const [index, id] of ids.entries()) {
      const label = new RegExp(`<label[^>]*for="${id}"[^>]*>([\\s\\S]*?)</label>`).exec(section);
      expect(label, `no <label for="${id}"> — the control has no accessible name`).not.toBeNull();
      expect(
        label![1].replace(/<[^>]+>/g, "").trim(),
        `the label for ${id} does not name its preset`,
      ).toBe(APP_PRESETS[index]);
    }
  });

  it("keeps the controls focusable: visually hidden, never display:none", () => {
    const section = servedShowcase();
    for (const input of [...section.matchAll(/<input\b[^>]*>/g)].map((match) => match[0])) {
      const classes = /class="([^"]*)"/.exec(input)?.[1]?.split(/\s+/) ?? [];
      expect(classes, `an accent control is removed from the page instead of being visually hidden: ${input}`).toContain(
        "sr-only",
      );
      expect(classes, `an accent control is display:none, so it cannot be focused: ${input}`).not.toContain("hidden");
      expect(input, `an accent control is taken out of the tab order: ${input}`).not.toMatch(/tabindex="-/);
    }
  });

  it("repaints both halves from one checked radio, with no script", () => {
    // Nine of the ten presets are overrides of the first; all ten are asserted so
    // a preset cannot be left painting only one half (or nothing).
    const css = servedCss().replace(/\s+/g, " ");
    for (const [index, preset] of APP_PRESETS.entries()) {
      const position = index + 1;
      const override = new RegExp(
        `\\.app-palette:has\\(#showcase-accent-${position}:checked\\)\\{--app-accent: ?var\\(--accent-${position}\\)\\}`,
      );
      expect(
        override.test(css),
        `the served stylesheet has no \`:has(#showcase-accent-${position}:checked)\` rule setting ` +
          `--app-accent to --accent-${position} (${preset}), so that swatch repaints nothing`,
      ).toBe(true);
    }

    // The accent is inherited by both layers, so the rule that paints with it must
    // not be bound to one palette. If it were, one half would keep the old accent.
    const accentRules = cssRules(stylesheetSource).filter((rule) =>
      /background-color: ?var\(--app-accent/.test(rule.body),
    );
    expect(accentRules.length, "app-preview.css paints nothing with the accent, so picking a swatch shows no change").toBeGreaterThan(0);
    for (const rule of accentRules) {
      expect(
        rule.selectors,
        `the accent is painted by ${rule.selectors}, which is bound to one palette — the other half would not repaint`,
      ).not.toMatch(/app-mock--(?:dark|light)/);
    }
    // ... and both halves are inside the scope that carries the checked radio.
    const section = servedShowcase();
    const scope = section.indexOf("app-palette");
    expect(scope, "the container is not inside the accent picker's scope").toBeGreaterThan(-1);
    expect(section.indexOf("app-mock--dark"), "the dark half is outside the accent scope").toBeGreaterThan(scope);
    expect(section.indexOf("app-mock--light"), "the light half is outside the accent scope").toBeGreaterThan(scope);
  });

  it("marks the selection with a ring and a size change, not with the swatch's colour", () => {
    const css = servedCss().replace(/\s+/g, " ");
    const checked = /input:checked\s*\+\s*label[^{]*\{([^}]*)\}/.exec(css);
    expect(checked, "the served stylesheet has no rule for the checked accent, so the selection draws nothing").not.toBeNull();
    expect(checked![1], "the selected accent is marked by nothing but its fill").toMatch(/outline: ?1px solid var\(--text\)/);
    expect(checked![1], "the selected accent does not also change shape, so the cue is colour-only").toMatch(
      /transform: ?scale\(/,
    );

    const focus = /input:focus-visible\s*\+\s*label[^{]*\{([^}]*)\}/.exec(css);
    expect(focus, "the served stylesheet draws nothing for a keyboard-focused accent swatch").not.toBeNull();
    expect(focus![1], "the focus ring is not drawn from the site's own tokens").toMatch(/var\(--text\)/);
    expect(
      /(?:outline|border-color):/.test(focus![1]),
      "the focus state draws nothing",
    ).toBe(true);
    // Selected and focused are two different marks, so a keyboard visitor can tell
    // "the one I chose" from "the one I am on".
    expect(focus![1], "focus and selection are marked the same way").not.toBe(checked![1]);
  });

  it("names the accent the app starts on, so the default is stated rather than implied", () => {
    const section = servedShowcase();
    expect(section, "the showcase does not say which accent the app starts on").toContain(appDefaultAccent());
    // Exactly one option is served checked, and it is the app's default — never
    // the maintainer's own preset (violet), which is a choice, not the product.
    const checked = section.match(/<input\b[^>]*\bchecked\b[^>]*>/g) ?? [];
    expect(checked, "the served picker has no selection at all").toHaveLength(1);
    expect(checked[0], "the served picker starts on a preset the app does not default to").toContain(
      appDefaultAccent(),
    );
  });

  it("reads as supporting detail beside the features, not as a second hero", () => {
    // The request was explicitly a *minor* feature. It is not a full-width
    // section of its own: no `py-20 md:py-28` section band, and its heading is a
    // section-detail <h3>, not a page-level claim.
    const source = componentSource;
    expect(source, "the showcase opened a full page section of its own").not.toMatch(/class="section-animate[^"]*py-20/);
    expect(source, "the showcase's heading is not a detail heading below the Features section").toMatch(
      /<h3[^>]*id="themes-heading"/,
    );
    const section = servedShowcase();
    expect(section, "the showcase does not point at its own heading").toContain('aria-labelledby="themes-heading"');
  });
});

describe.skipIf(!built && !required)("the landing page still composes the showcase", () => {
  it("serves it exactly once, between the features and the timeline", () => {
    expect((builtIndexHtml.match(/data-showcase="themes"/g) ?? []).length).toBe(1);
    const showcase = builtIndexHtml.indexOf('data-showcase="themes"');
    const features = builtIndexHtml.indexOf('id="features"');
    const timeline = builtIndexHtml.indexOf('id="timeline"');
    expect(features, "the features section is not served").toBeGreaterThan(-1);
    expect(showcase, "the showcase is not served").toBeGreaterThan(features);
    if (timeline > -1) expect(showcase, "the showcase is not next to the features detail").toBeLessThan(timeline);
    expect(BUILT_INDEX.endsWith("index.html")).toBe(true);
  });
});
