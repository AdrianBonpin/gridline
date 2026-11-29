/**
 * The Declared Scale — the site's design authority, read rather than restated.
 *
 * `www/DESIGN.md` declares the type, spacing, radius, colour, elevation and
 * motion values the pages may use. This module is the only code that reads that
 * document, and `designScale.test.ts` is the only consumer: it parses
 * `DESIGN.md`, collects every value the site's sources actually write, and
 * fails on any value the document does not declare — naming the value and its
 * `file:line`.
 *
 * Two properties matter and neither is obvious from the outside:
 *
 * 1. **The scale lives in the document, not in this module.** Nothing here
 *    knows what the type scale is; it knows how to read one. A value added to
 *    `DESIGN.md` is permitted immediately, and the code does not have to be
 *    edited to permit it — so the document really is the authority, and it
 *    cannot drift from a hard-coded copy in a test.
 *
 * 2. **The extractors are pure string functions.** The same code that judges
 *    the real pages is fed a doctored snippet in the test that proves an
 *    off-scale value is caught, so the check cannot quietly become vacuous by
 *    finding nothing at all.
 *
 * What it cannot see is deliberate and listed in `DESIGN.md`: taste, structure,
 * values written in a form CSS does not normalise (`calc()`), and anything in
 * an exempt path (the Demo Replica, which mirrors the application's own chrome
 * rather than the site's design).
 */

/** The design authority document, relative to `www/`. */
export const DESIGN_DOCUMENT = "DESIGN.md";

/**
 * The root font size the site is measured against. `rem` values are compared in
 * `px` on this basis; the site never changes the root font size, so a declared
 * `0.75rem` and a written `12px` are the same value.
 */
export const ROOT_FONT_SIZE_PX = 16;

/** The dimensions the Declared Scale governs. */
export type ScaleKind =
  | "type-size"
  | "leading"
  | "tracking"
  | "font"
  | "spacing"
  | "radius"
  | "measure"
  | "stroke"
  | "motion"
  | "elevation"
  | "colour"
  | "token";

/** How each dimension is named in a failure message. */
export const KIND_LABELS: Record<ScaleKind, string> = {
  "type-size": "type size",
  leading: "line height",
  tracking: "letter spacing",
  font: "font family",
  spacing: "spacing",
  radius: "radius",
  measure: "measure (max-width)",
  stroke: "stroke width",
  motion: "motion duration",
  elevation: "elevation",
  colour: "colour",
  token: "custom property",
};

/** A path the check does not govern, with the reason it is exempt. */
export interface ExemptPath {
  glob: string;
  reason: string;
}

/** Everything `DESIGN.md` declares, parsed. Records are `step → value`. */
export interface DeclaredScale {
  /** Paths outside the check, each with a stated reason. */
  exempt: ExemptPath[];
  typography: {
    /** Theme-invariant custom properties: the font stacks. */
    invariant: Record<string, string>;
    /** Named family → the custom property that declares it. */
    families: Record<string, string>;
    size: Record<string, string>;
    leading: Record<string, string>;
    tracking: Record<string, string>;
  };
  /**
   * A local face that wears a web font's measurements, so a font swap does not
   * reflow the page. Declared by name, because the stylesheet writes that name
   * in an `@font-face` and in the family's stack — and the descriptors are
   * measurements of two font files, which belong to the document for the same
   * reason a type size does.
   */
  fontFallbacks: Record<string, FontFallback>;
  spacing: { unit: string; steps: Record<string, string> };
  measure: Record<string, string>;
  radius: Record<string, string>;
  stroke: Record<string, string>;
  motion: { durations: Record<string, string>; easings: Record<string, string> };
  elevation: { tokens: Record<string, string>; keywords: string[] };
  colour: { keywords: string[]; themes: { dark: Record<string, string>; light: Record<string, string> } };
}

/** One metrically matched fallback face, as `DESIGN.md` declares it. */
export interface FontFallback {
  /** The web font this face stands in for (`Literata Variable`). */
  for: string;
  /** The local families it prefers, in order; the stylesheet must name the same ones. */
  local: string[];
  /** `size-adjust` / `ascent-override` / `descent-override` / `line-gap-override`, as written. */
  metrics: Record<string, string>;
}

/** The custom properties a stylesheet declares, split by where they live. */
export interface StylesheetTokens {
  /** `:root` — the dark theme (the site is dark-first). */
  root: Record<string, string>;
  /** `html.light` — the light theme. */
  light: Record<string, string>;
  /** `@theme` — the site's extensions to Tailwind's own scales. */
  theme: Record<string, string>;
}

/** One value a source file writes, with where it is written. */
export interface ValueUsage {
  kind: ScaleKind;
  /** The value as the source writes it: `p-6`, `padding: 1.5rem`, `#ff00aa`. */
  literal: string;
  /** The declared step key for a scale-stepped utility, e.g. `6` for `p-6`. */
  step?: string;
  /** A referenced custom property, without `var()`: `--accent`. */
  token?: string;
  /** The comparable form of the value: `24px`, `0.15em`, `300ms`, `transparent`. */
  value?: string;
  /**
   * Written as an arbitrary value (`p-[18px]`) rather than as a declared step.
   * An arbitrary value is off-scale in a dimension the document declares, even
   * when the pixels happen to match a declared step: the markup is meant to
   * name the scale, not restate it.
   */
  arbitrary?: boolean;
  /** `www/src/pages/index.astro:68`. */
  location: string;
}

/** A value the site uses that the Declared Scale does not permit. */
export interface ScaleProblem {
  kind: ScaleKind;
  value: string;
  location: string;
  message: string;
}

/* ------------------------------------------------------------------------- *
 * Reading DESIGN.md
 * ------------------------------------------------------------------------- */

/**
 * A machine-readable declaration block. The document is prose with these
 * blocks inside it, so the same file is readable as a design document and
 * parseable as the authority — there is no second copy of the scale anywhere.
 */
const DECLARATION_BLOCK = /^```json design-scale[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm;

const BLOCK_KEYS = [
  "scope",
  "typography",
  "font-fallbacks",
  "spacing",
  "measure",
  "radius",
  "stroke",
  "motion",
  "elevation",
  "colour",
] as const;
type BlockKey = (typeof BLOCK_KEYS)[number];

/**
 * The descriptors a metrically matched fallback is made of. They are the whole
 * point of the face, so a fallback that declares only some of them is a
 * half-done match: `size-adjust` alone moves the line breaks, and the overrides
 * alone move the baseline.
 */
export const FONT_METRIC_DESCRIPTORS = [
  "size-adjust",
  "ascent-override",
  "descent-override",
  "line-gap-override",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Coerce a JSON object of `string → string` into a plain record, or `null`. */
function stringRecord(value: unknown): Record<string, string> | null {
  if (!isRecord(value)) return null;
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string") return null;
    out[key] = entry.trim();
  }
  return out;
}

function stringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.every((entry) => typeof entry === "string") ? value.map((entry) => entry.trim()) : null;
}

/** Parse the Declared Scale out of `DESIGN.md`, reporting what is missing. */
export function parseDesignDocument(markdown: string): { scale: DeclaredScale; problems: string[] } {
  const problems: string[] = [];
  const blocks: Partial<Record<BlockKey, Record<string, unknown>>> = {};

  for (const match of markdown.matchAll(DECLARATION_BLOCK)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(match[1]);
    } catch (error) {
      problems.push(`${DESIGN_DOCUMENT}: a declaration block is not valid JSON (${(error as Error).message})`);
      continue;
    }
    if (!isRecord(parsed)) {
      problems.push(`${DESIGN_DOCUMENT}: a declaration block is not a JSON object`);
      continue;
    }
    const key = parsed.scale;
    if (typeof key !== "string" || !(BLOCK_KEYS as readonly string[]).includes(key)) {
      problems.push(
        `${DESIGN_DOCUMENT}: a declaration block names the scale ${JSON.stringify(key)}; expected one of ${BLOCK_KEYS.join(", ")}`,
      );
      continue;
    }
    if (blocks[key as BlockKey]) {
      problems.push(`${DESIGN_DOCUMENT}: declares the ${key} scale twice`);
      continue;
    }
    blocks[key as BlockKey] = parsed;
  }

  for (const key of BLOCK_KEYS) {
    if (!blocks[key]) problems.push(`${DESIGN_DOCUMENT}: declares no ${key} block`);
  }

  const scale: DeclaredScale = {
    exempt: [],
    typography: { invariant: {}, families: {}, size: {}, leading: {}, tracking: {} },
    fontFallbacks: {},
    spacing: { unit: "", steps: {} },
    measure: {},
    radius: {},
    stroke: {},
    motion: { durations: {}, easings: {} },
    elevation: { tokens: {}, keywords: [] },
    colour: { keywords: [], themes: { dark: {}, light: {} } },
  };

  const scope = blocks.scope;
  if (scope) {
    const exempt = scope.exempt;
    if (!Array.isArray(exempt)) {
      problems.push(`${DESIGN_DOCUMENT}: the scope block declares no exempt list (it may be empty)`);
    } else {
      for (const entry of exempt) {
        const record = isRecord(entry) ? entry : null;
        const glob = record && typeof record.glob === "string" ? record.glob.trim() : null;
        const reason = record && typeof record.reason === "string" ? record.reason.trim() : null;
        if (!glob || !reason) {
          problems.push(`${DESIGN_DOCUMENT}: every exempt path needs a glob and a reason`);
          continue;
        }
        scale.exempt.push({ glob, reason });
      }
    }
  }

  const typography = blocks.typography;
  if (typography) {
    const fields: Array<[keyof DeclaredScale["typography"], string]> = [
      ["invariant", "invariant"],
      ["families", "families"],
      ["size", "size"],
      ["leading", "leading"],
      ["tracking", "tracking"],
    ];
    for (const [field, name] of fields) {
      const record = stringRecord(typography[name]);
      if (!record) {
        problems.push(`${DESIGN_DOCUMENT}: the typography block declares no "${name}" map`);
        continue;
      }
      scale.typography[field] = record;
    }
    for (const [name, token] of Object.entries(scale.typography.families)) {
      if (!token.startsWith("--")) {
        problems.push(`${DESIGN_DOCUMENT}: the font family ${name} names ${token}, which is not a custom property`);
      }
    }
  }

  const fallbackBlock = blocks["font-fallbacks"];
  if (fallbackBlock) {
    const entries = isRecord(fallbackBlock.fallbacks) ? fallbackBlock.fallbacks : null;
    if (!entries) {
      problems.push(`${DESIGN_DOCUMENT}: the font-fallbacks block declares no fallbacks map`);
    } else {
      for (const [name, entry] of Object.entries(entries)) {
        const record = isRecord(entry) ? entry : null;
        const standsFor = record && typeof record.for === "string" ? record.for.trim() : "";
        const local = record ? stringList(record.local) : null;
        const metrics = record ? stringRecord(record.metrics) : null;
        if (!standsFor) {
          problems.push(`${DESIGN_DOCUMENT}: the font fallback ${name} does not declare which web font it stands in for`);
        }
        if (!local || local.length === 0) {
          problems.push(`${DESIGN_DOCUMENT}: the font fallback ${name} declares no local families to prefer`);
        }
        if (!metrics) {
          problems.push(`${DESIGN_DOCUMENT}: the font fallback ${name} declares no metrics map`);
        } else {
          for (const descriptor of FONT_METRIC_DESCRIPTORS) {
            if (metrics[descriptor] === undefined) {
              problems.push(`${DESIGN_DOCUMENT}: the font fallback ${name} does not declare ${descriptor}`);
            }
          }
        }
        scale.fontFallbacks[name] = { for: standsFor, local: local ?? [], metrics: metrics ?? {} };
      }
    }
  }

  const spacing = blocks.spacing;
  if (spacing) {
    const unit = typeof spacing.unit === "string" ? spacing.unit.trim() : "";
    const steps = stringRecord(spacing.steps);
    if (!unit) problems.push(`${DESIGN_DOCUMENT}: the spacing block declares no unit`);
    if (!steps) problems.push(`${DESIGN_DOCUMENT}: the spacing block declares no steps map`);
    scale.spacing = { unit, steps: steps ?? {} };
  }

  scale.measure = stringRecord(blocks.measure?.steps) ?? {};
  if (blocks.measure && !stringRecord(blocks.measure.steps)) {
    problems.push(`${DESIGN_DOCUMENT}: the measure block declares no steps map`);
  }

  scale.radius = stringRecord(blocks.radius?.steps) ?? {};
  if (blocks.radius && !stringRecord(blocks.radius.steps)) {
    problems.push(`${DESIGN_DOCUMENT}: the radius block declares no steps map`);
  }

  scale.stroke = stringRecord(blocks.stroke?.widths) ?? {};
  if (blocks.stroke && !stringRecord(blocks.stroke.widths)) {
    problems.push(`${DESIGN_DOCUMENT}: the stroke block declares no widths map`);
  }

  const motion = blocks.motion;
  if (motion) {
    const durations = stringRecord(motion.durations);
    if (!durations) problems.push(`${DESIGN_DOCUMENT}: the motion block declares no durations map`);
    scale.motion = {
      durations: durations ?? {},
      easings: stringRecord(motion.easings) ?? {},
    };
  }

  const elevation = blocks.elevation;
  if (elevation) {
    const tokens = stringRecord(elevation.tokens);
    if (!tokens) problems.push(`${DESIGN_DOCUMENT}: the elevation block declares no tokens map`);
    const keywords = elevation.keywords === undefined ? [] : stringList(elevation.keywords);
    if (keywords === null) problems.push(`${DESIGN_DOCUMENT}: the elevation block's keywords must be a list of strings`);
    scale.elevation = { tokens: tokens ?? {}, keywords: keywords ?? [] };
  }

  const colour = blocks.colour;
  if (colour) {
    const keywords = stringList(colour.keywords) ?? [];
    const themes = isRecord(colour.themes) ? colour.themes : null;
    const dark = stringRecord(themes?.dark);
    const light = stringRecord(themes?.light);
    if (!dark) problems.push(`${DESIGN_DOCUMENT}: the colour block declares no themes.dark map`);
    if (!light) problems.push(`${DESIGN_DOCUMENT}: the colour block declares no themes.light map`);
    scale.colour = {
      keywords: keywords.map((keyword) => keyword.toLowerCase()),
      themes: { dark: dark ?? {}, light: light ?? {} },
    };
  }

  return { scale, problems };
}

/* ------------------------------------------------------------------------- *
 * Reading the stylesheet and Tailwind's own theme
 * ------------------------------------------------------------------------- */

/** Split a block body into `property → value` pairs, tolerating multi-line values. */
export function parseDeclarations(body: string): Array<{ property: string; value: string }> {
  const declarations: Array<{ property: string; value: string }> = [];
  const chunks = body.replace(/\{[^{}]*\}/g, " ").split(";");
  for (const chunk of chunks) {
    const tail = chunk.slice(Math.max(chunk.lastIndexOf("{"), chunk.lastIndexOf("}")) + 1);
    const colon = tail.indexOf(":");
    if (colon === -1) continue;
    const property = tail.slice(0, colon).trim();
    const value = tail
      .slice(colon + 1)
      .replace(/!important/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!property || !value) continue;
    declarations.push({ property, value });
  }
  return declarations;
}

/** The bodies of every rule whose selector list starts with `selector`. */
function ruleBodies(css: string, selector: RegExp): string[] {
  return ruleBlocks(css, selector).map((block) => block.body);
}

/**
 * The same, keeping where each rule starts, so a failure can name a line.
 *
 * The index is the offset of the **selector itself**, not of the match: every
 * selector pattern here begins with a capture that matches the newline or
 * separator before the rule (and may be followed by the rule's indentation), so
 * reporting `match.index` reported the line above the rule — a blank line, or,
 * when the pattern's whitespace ran back through a stripped comment, a line
 * far above it.
 */
function ruleBlocks(css: string, selector: RegExp): Array<{ body: string; index: number }> {
  const blocks: Array<{ body: string; index: number }> = [];
  const source = stripComments(css);
  for (const match of source.matchAll(selector)) {
    const open = source.indexOf("{", match.index);
    if (open === -1) continue;
    const start = match.index + (match[0].length - match[0].trimStart().length);
    let depth = 0;
    for (let index = open; index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      else if (source[index] === "}") {
        depth -= 1;
        if (depth === 0) {
          blocks.push({ body: source.slice(open + 1, index), index: start });
          break;
        }
      }
    }
  }
  return blocks;
}

function declarationsToRecord(bodies: string[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const body of bodies) {
    for (const { property, value } of parseDeclarations(body)) {
      if (!property.startsWith("--")) continue;
      record[property] = value;
    }
  }
  return record;
}

/** The custom properties a site stylesheet declares: `:root`, `html.light`, `@theme`. */
export function parseStylesheetTokens(css: string): StylesheetTokens {
  return {
    root: declarationsToRecord(ruleBodies(css, /(^|\n)[ \t]*:root\b/g)),
    light: {
      ...declarationsToRecord(ruleBodies(css, /(^|\n)[ \t]*html\.light\b/g)),
      ...declarationsToRecord(ruleBodies(css, /(^|\n)[ \t]*\.light\b/g)),
    },
    theme: declarationsToRecord(ruleBodies(css, /(^|\n)[ \t]*@theme\b/g)),
  };
}

/**
 * Tailwind's own theme, as shipped. The declared steps are checked against it,
 * so `DESIGN.md` cannot claim that `text-sm` renders at a size it does not.
 */
export function parseFrameworkTheme(css: string): Record<string, string> {
  return declarationsToRecord(ruleBodies(css, /(^|\n)[ \t]*@theme\b/g));
}

/** One `@font-face` rule, as written. */
export interface FontFaceRule {
  /** The `font-family` descriptor, unquoted. */
  family: string;
  /** The families its `src` prefers, in order (`local(…)` only). */
  locals: string[];
  /** The metric descriptors it declares, as written. */
  metrics: Record<string, string>;
  /** Offset in the stylesheet, for a failure message that names a line. */
  index: number;
}

/** Every `@font-face` a stylesheet writes, with its family and descriptors. */
export function parseFontFaces(css: string): FontFaceRule[] {
  const faces: FontFaceRule[] = [];
  for (const block of ruleBlocks(css, /(^|\n)[ \t]*@font-face\b/g)) {
    const declarations = parseDeclarations(block.body);
    const family = declarations.find((declaration) => declaration.property === "font-family");
    const src = declarations.find((declaration) => declaration.property === "src");
    const metrics: Record<string, string> = {};
    for (const declaration of declarations) {
      if ((FONT_METRIC_DESCRIPTORS as readonly string[]).includes(declaration.property)) {
        metrics[declaration.property] = declaration.value;
      }
    }
    faces.push({
      family: family ? unquoteValue(family.value) : "",
      locals: src ? [...src.value.matchAll(/local\(([^)]*)\)/g)].map((match) => unquoteValue(match[1])) : [],
      metrics,
      index: block.index,
    });
  }
  return faces;
}

/**
 * The declared fallback faces and the stylesheet must agree, in both directions.
 *
 * A metrically matched fallback is a value the site writes — four descriptors,
 * an ordered list of local families and the name in the family's stack — so it
 * is judged like every other value: the document declares it, the stylesheet
 * must write exactly that, and an `@font-face` the document does not declare is
 * a typography decision nobody wrote down.
 */
export function verifyFontFallbacks(
  scale: DeclaredScale,
  css: string,
  path = "www/src/styles/global.css",
): string[] {
  const problems: string[] = [];
  const faces = parseFontFaces(css);
  const declared = Object.entries(scale.fontFallbacks);
  if (declared.length === 0) {
    return [`${DESIGN_DOCUMENT}: declares no font-fallbacks block, so no fallback face can be checked`];
  }

  const stacks = Object.entries(scale.typography.invariant)
    .map(([property, value]) => `${property}: ${value}`)
    .join("\n")
    .toLowerCase();

  for (const [name, fallback] of declared) {
    const matching = faces.filter((face) => face.family.toLowerCase() === name.toLowerCase());
    if (matching.length !== 1) {
      problems.push(
        `the stylesheet writes ${matching.length} @font-face rules for "${name}", but ${DESIGN_DOCUMENT} declares that fallback once`,
      );
      continue;
    }
    const face = matching[0];
    const where = `${path}:${lineAt(css, face.index)}`;

    for (const descriptor of FONT_METRIC_DESCRIPTORS) {
      const declaredValue = fallback.metrics[descriptor];
      const written = face.metrics[descriptor];
      if (declaredValue === undefined) continue;
      if (written === undefined) {
        problems.push(`${where} declares no ${descriptor} for "${name}"; ${DESIGN_DOCUMENT} declares ${declaredValue}`);
      } else if (!sameValue(written, declaredValue)) {
        problems.push(
          `${where} declares ${descriptor}: ${written} for "${name}", but ${DESIGN_DOCUMENT} declares ${declaredValue}`,
        );
      }
    }

    const writtenLocals = face.locals.map((local) => local.toLowerCase());
    const declaredLocals = fallback.local.map((local) => local.toLowerCase());
    if (writtenLocals.join("\n") !== declaredLocals.join("\n")) {
      problems.push(
        `${where} prefers ${face.locals.join(", ") || "no local family"} for "${name}"; ` +
          `${DESIGN_DOCUMENT} declares ${fallback.local.join(", ")}, in that order`,
      );
    }

    if (!stacks.includes(name.toLowerCase())) {
      problems.push(
        `"${name}" is declared in ${DESIGN_DOCUMENT}, but no font stack in its typography block names it, so it never renders`,
      );
    }
    if (fallback.for && !stacks.includes(fallback.for.toLowerCase())) {
      problems.push(
        `"${name}" says it stands in for ${fallback.for}, which no font stack in ${DESIGN_DOCUMENT} names`,
      );
    }
  }

  for (const face of faces) {
    const known = declared.some(([name]) => name.toLowerCase() === face.family.toLowerCase());
    if (!known) {
      problems.push(
        `${path}:${lineAt(css, face.index)} writes an @font-face for ${face.family || "an unnamed family"}, ` +
          `which ${DESIGN_DOCUMENT} does not declare — a font face is a typography decision, so declare it there`,
      );
    }
  }

  return problems;
}

/* ------------------------------------------------------------------------- *
 * Comparing the document with the stylesheet
 * ------------------------------------------------------------------------- */

/** `step → custom property name`, for the dimensions that are Tailwind namespaces. */
const FRAMEWORK_NAMESPACE: Partial<Record<ScaleKind, string>> = {
  "type-size": "text",
  leading: "leading",
  tracking: "tracking",
  measure: "container",
  radius: "radius",
};

function declaredStepMaps(scale: DeclaredScale): Array<[ScaleKind, Record<string, string>]> {
  return [
    ["type-size", scale.typography.size],
    ["leading", scale.typography.leading],
    ["tracking", scale.typography.tracking],
    ["measure", scale.measure],
    ["radius", scale.radius],
  ];
}

/** Every custom property the document declares, from any dimension. */
export function declaredTokenNames(scale: DeclaredScale): Set<string> {
  const names = new Set<string>([
    ...Object.keys(scale.typography.invariant),
    ...Object.keys(scale.elevation.tokens),
    ...Object.keys(scale.colour.themes.dark),
    ...Object.keys(scale.colour.themes.light),
  ]);
  for (const [kind, steps] of declaredStepMaps(scale)) {
    const namespace = FRAMEWORK_NAMESPACE[kind];
    if (!namespace) continue;
    for (const step of Object.keys(steps)) names.add(`--${namespace}-${step}`);
  }
  return names;
}

/**
 * The declared steps must be the steps Tailwind actually renders. A step that
 * Tailwind ships is checked against its value; a step it does not ship must be
 * declared in the stylesheet's `@theme` block with the declared value, and no
 * `@theme` entry may exist that the document does not declare.
 */
export function verifyDeclaredSteps(
  scale: DeclaredScale,
  framework: Record<string, string>,
  extensions: Record<string, string>,
): string[] {
  const problems: string[] = [];

  for (const [kind, steps] of declaredStepMaps(scale)) {
    const namespace = FRAMEWORK_NAMESPACE[kind];
    if (!namespace) continue;
    for (const [step, value] of Object.entries(steps)) {
      const property = `--${namespace}-${step}`;
      const shipped = framework[property];
      const extension = extensions[property];
      if (shipped !== undefined) {
        if (!sameValue(shipped, value)) {
          problems.push(
            `${DESIGN_DOCUMENT} declares ${property}: ${value}, but Tailwind renders ${property}: ${shipped}`,
          );
        }
        continue;
      }
      if (extension === undefined && kind === "radius" && (step === "full" || step === "none")) {
        // Tailwind's static radius utilities: `rounded-full` is
        // `calc(infinity * 1px)`, which is the same pill the document declares.
        continue;
      }
      if (extension === undefined) {
        problems.push(
          `${DESIGN_DOCUMENT} declares ${property}: ${value}, which is neither a Tailwind step nor declared in the stylesheet's @theme block`,
        );
        continue;
      }
      if (!sameValue(extension, value)) {
        problems.push(
          `@theme declares ${property}: ${extension}, but ${DESIGN_DOCUMENT} declares ${value}`,
        );
      }
    }
  }

  const declaredExtensions = new Set<string>();
  for (const [kind, steps] of declaredStepMaps(scale)) {
    const namespace = FRAMEWORK_NAMESPACE[kind];
    if (!namespace) continue;
    for (const step of Object.keys(steps)) declaredExtensions.add(`--${namespace}-${step}`);
  }
  for (const property of Object.keys(extensions)) {
    if (!declaredExtensions.has(property)) {
      problems.push(`the stylesheet's @theme declares ${property}, which ${DESIGN_DOCUMENT} does not declare`);
    }
  }

  if (scale.spacing.unit) {
    const unit = framework["--spacing"];
    if (!unit) {
      problems.push("Tailwind's theme declares no --spacing, so the spacing unit cannot be verified");
    } else if (!sameValue(unit, scale.spacing.unit)) {
      problems.push(`${DESIGN_DOCUMENT} declares the spacing unit ${scale.spacing.unit}, but Tailwind uses ${unit}`);
    }
    for (const [step, value] of Object.entries(scale.spacing.steps)) {
      const multiple = Number(step);
      if (!Number.isFinite(multiple)) {
        problems.push(`${DESIGN_DOCUMENT} declares the spacing step ${step}, which is not a number`);
        continue;
      }
      const expected = `${trimNumber(multiple * lengthInPx(scale.spacing.unit))}px`;
      if (normaliseLength(value).text !== expected) {
        problems.push(
          `${DESIGN_DOCUMENT} declares spacing step ${step} as ${value}, but the ${scale.spacing.unit} grid renders ${expected}`,
        );
      }
    }
  }

  return problems;
}

/**
 * Both themes must resolve from the declared colour tokens, the light theme
 * must change exactly the values the document declares, and every declaration
 * in the stylesheet must be one the document makes.
 */
export function verifyThemeTokens(scale: DeclaredScale, stylesheet: StylesheetTokens): string[] {
  const problems: string[] = [];
  const { dark, light } = scale.colour.themes;
  const invariant = { ...scale.typography.invariant, ...scale.elevation.tokens };

  for (const [property, value] of Object.entries(dark)) {
    const found = stylesheet.root[property];
    if (found === undefined) problems.push(`${DESIGN_DOCUMENT} declares ${property} for the dark theme, but :root does not`);
    else if (!sameValue(found, value)) {
      problems.push(`:root declares ${property}: ${found}, but ${DESIGN_DOCUMENT} declares ${value}`);
    }
  }
  for (const [property, value] of Object.entries(light)) {
    const found = stylesheet.light[property];
    if (found === undefined) {
      problems.push(`${DESIGN_DOCUMENT} declares ${property} for the light theme, but html.light does not`);
    } else if (!sameValue(found, value)) {
      problems.push(`html.light declares ${property}: ${found}, but ${DESIGN_DOCUMENT} declares ${value}`);
    }
  }
  for (const [property, value] of Object.entries(invariant)) {
    const themeValue = stylesheet.root[property] ?? stylesheet.light[property];
    if (themeValue === undefined) {
      problems.push(`${DESIGN_DOCUMENT} declares ${property}, but the stylesheet does not declare it`);
    } else if (!sameValue(themeValue, value)) {
      problems.push(`the stylesheet declares ${property}: ${themeValue}, but ${DESIGN_DOCUMENT} declares ${value}`);
    }
  }

  for (const property of Object.keys(stylesheet.root)) {
    if (property in dark || property in invariant) continue;
    problems.push(`:root declares ${property}, which ${DESIGN_DOCUMENT} does not declare`);
  }
  for (const property of Object.keys(stylesheet.light)) {
    if (property in light) continue;
    problems.push(`html.light declares ${property}, which ${DESIGN_DOCUMENT} does not declare`);
  }

  const darkNames = Object.keys(dark).sort();
  const lightNames = Object.keys(light).sort();
  if (darkNames.join(",") !== lightNames.join(",")) {
    problems.push(
      `the two themes declare different properties, so switching theme changes values the document does not declare: ` +
        `dark has [${darkNames.join(", ")}], light has [${lightNames.join(", ")}]`,
    );
  }

  return problems;
}

/* ------------------------------------------------------------------------- *
 * Reading the values a source writes
 * ------------------------------------------------------------------------- */

/** Length normalisation: `rem` becomes `px` on the root size; keywords stay keywords. */
export function normaliseLength(raw: string): { text: string; keyword: boolean } {
  const value = raw.trim().replace(/!important/i, "").trim().toLowerCase();
  if (value === "") return { text: "", keyword: true };
  if (/^-?0(px|rem|em)?$/.test(value)) return { text: "0px", keyword: false };
  const match = /^(-?\d*\.?\d+)(px|rem|em)$/.exec(value);
  if (match) {
    const amount = Number(match[1]);
    if (match[2] === "rem") return { text: `${trimNumber(amount * ROOT_FONT_SIZE_PX)}px`, keyword: false };
    if (match[2] === "em") return { text: `${trimNumber(amount)}em`, keyword: false };
    return { text: `${trimNumber(amount)}px`, keyword: false };
  }
  if (/^-?\d*\.?\d+$/.test(value)) return { text: value, keyword: false };
  return { text: value.replace(/\s+/g, " "), keyword: true };
}

function trimNumber(amount: number): string {
  return String(Number(amount.toFixed(4)));
}

function lengthInPx(raw: string): number {
  const normalised = normaliseLength(raw);
  const match = /^(-?\d*\.?\d+)px$/.exec(normalised.text);
  return match ? Number(match[1]) : 0;
}

/** Value comparison: case-insensitive, `rem`/`px` normalised, whitespace collapsed. */
function sameValue(a: string, b: string): boolean {
  return normaliseLength(a).text === normaliseLength(b).text;
}

/** Every length-looking token inside a CSS value. */
function lengthTokens(value: string): string[] {
  return value
    .replace(/[()]/g, " ")
    .split(/[\s,/]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

/** The shape of a colour written as a literal: a hex value, a colour function, or a bare word. */
const COLOUR_LITERAL_SHAPE = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(|\b(?:white|black)\b/i;
/**
 * The unambiguous half of the above: a hex value or a colour function. It cannot
 * be a word in a sentence, so it is a colour wherever it is written.
 */
const COLOUR_LITERAL_VALUE = /(#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\))/gi;
/** A bare colour word on its own: the whole value is the colour. */
const COLOUR_WORD_VALUE = /^(?:white|black)$/i;
/** A bare colour word anywhere in a value. */
const COLOUR_WORD = /\b(?:white|black)\b/gi;
const VAR_REFERENCE = /var\(\s*(--[a-z0-9-]+)\s*(?:,[^)]*)?\)/gi;

/** Utility prefixes that carry a spacing step, longest first. */
const SPACING_PREFIXES = [
  "space-y",
  "space-x",
  "gap-x",
  "gap-y",
  "inset-x",
  "inset-y",
  "translate-x",
  "translate-y",
  "min-w",
  "min-h",
  "max-h",
  "scroll-mt",
  "scroll-mb",
  "px",
  "py",
  "pt",
  "pr",
  "pb",
  "pl",
  "ps",
  "pe",
  "mx",
  "my",
  "mt",
  "mr",
  "mb",
  "ml",
  "ms",
  "me",
  "gap",
  "inset",
  "top",
  "right",
  "bottom",
  "left",
  "size",
  "w",
  "h",
  "p",
  "m",
];

const TEXT_WORDS = new Set([
  "center",
  "left",
  "right",
  "start",
  "end",
  "justify",
  "wrap",
  "nowrap",
  "balance",
  "pretty",
  "ellipsis",
  "clip",
]);

const FONT_WEIGHTS = new Set([
  "thin",
  "extralight",
  "light",
  "normal",
  "medium",
  "semibold",
  "bold",
  "extrabold",
  "black",
]);

const COLOUR_NAMES = new Set(["white", "black", "transparent", "current", "inherit"]);

/**
 * Step names that are CSS semantics rather than design values: `w-full`,
 * `min-h-screen`, `mx-auto`, `w-1/2`. They are not scale values, so they are
 * not judged against one (DESIGN.md says so).
 */
const KEYWORD_STEPS = new Set([
  "auto",
  "full",
  "screen",
  "none",
  "min",
  "max",
  "fit",
  "svh",
  "lvh",
  "dvh",
  "svw",
  "lvw",
  "dvw",
]);

const RADIUS_SIDES = /^(?:[trblse]|tl|tr|br|bl|ss|se|es|ee)+$/;

/** Strip responsive/state variants (`hover:`, `md:`, `group-hover:`) from a class. */
function stripVariants(token: string): string {
  let rest = token;
  for (;;) {
    const match = /^(?:[a-z0-9-]+|\[[^\]]*\]|\*|&):/.exec(rest);
    if (!match) return rest;
    rest = rest.slice(match[0].length);
  }
  return rest;
}

/** Strip a trailing opacity modifier (`bg-[var(--x)]/60`). */
function stripOpacityModifier(token: string): string {
  return token.replace(/\/\d+(?:\.\d+)?$/, "");
}

function arbitraryValue(token: string): { prefix: string; inner: string } | null {
  const match = /^(?:([a-z-]+)-)?\[(.+)\]$/.exec(token);
  return match ? { prefix: match[1] ?? "", inner: match[2] } : null;
}

function tokenReference(inner: string): string | null {
  const match = /^var\(\s*(--[a-z0-9-]+)\s*\)$/.exec(inner.trim());
  return match ? match[1] : null;
}

function isLengthLike(inner: string): boolean {
  return /^-?\d*\.?\d+(px|rem|em)$/.test(inner.trim());
}

/**
 * Classify one utility class into the Declared Scale dimensions it draws on.
 * Returns the scale values it uses; an unrecognised class yields `[]` (the
 * check governs values, not utility vocabulary).
 */
export function classifyUtilityClass(rawToken: string): Array<Omit<ValueUsage, "location" | "literal">> {
  const token = stripOpacityModifier(stripVariants(rawToken));
  if (!token) return [];
  const negative = token.startsWith("-");
  const body = negative ? token.slice(1) : token;

  // Motion durations: `duration-300`.
  if (body.startsWith("duration-")) {
    const suffix = body.slice("duration-".length);
    const arbitrary = arbitraryValue(body);
    if (arbitrary) {
      const millis = /^(\d*\.?\d+)(ms|s)$/.exec(arbitrary.inner);
      if (millis) {
        const amount = Number(millis[1]) * (millis[2] === "s" ? 1000 : 1);
        return [{ kind: "motion", value: `${trimNumber(amount)}ms`, arbitrary: true }];
      }
      return [{ kind: "motion", value: arbitrary.inner, arbitrary: true }];
    }
    if (/^\d+$/.test(suffix)) return [{ kind: "motion", value: `${suffix}ms` }];
    return [];
  }

  // Type: `text-*` is a size unless it is alignment, a colour, or a bare token.
  if (body.startsWith("text-")) {
    const suffix = body.slice("text-".length);
    if (TEXT_WORDS.has(suffix)) return [];
    const arbitrary = arbitraryValue(body);
    if (arbitrary) {
      if (isLengthLike(arbitrary.inner)) {
        return [{ kind: "type-size", value: normaliseLength(arbitrary.inner).text, arbitrary: true }];
      }
      if (tokenReference(arbitrary.inner)) return [{ kind: "token", token: tokenReference(arbitrary.inner)! }];
      if (COLOUR_LITERAL_SHAPE.test(arbitrary.inner)) return [{ kind: "colour", value: arbitrary.inner.toLowerCase() }];
      return [];
    }
    if (COLOUR_NAMES.has(suffix)) return [{ kind: "colour", value: suffix === "current" ? "currentcolor" : suffix }];
    if (/^[a-z]+-\d{2,3}$/.test(suffix)) return [{ kind: "colour", value: suffix }];
    if (suffix === "gradient") return [];
    return [{ kind: "type-size", step: suffix }];
  }

  if (body.startsWith("leading-")) {
    const suffix = body.slice("leading-".length);
    const arbitrary = arbitraryValue(body);
    if (arbitrary) return [{ kind: "leading", value: normaliseLength(arbitrary.inner).text, arbitrary: true }];
    return [{ kind: "leading", step: suffix }];
  }

  if (body.startsWith("tracking-")) {
    const suffix = body.slice("tracking-".length);
    const arbitrary = arbitraryValue(body);
    if (arbitrary) return [{ kind: "tracking", value: normaliseLength(arbitrary.inner).text, arbitrary: true }];
    return [{ kind: "tracking", step: suffix }];
  }

  if (body.startsWith("font-")) {
    const suffix = body.slice("font-".length);
    if (FONT_WEIGHTS.has(suffix)) return [];
    return [{ kind: "font", step: suffix }];
  }

  // Measure first: `max-w-*` must not fall through to the `w-*` spacing prefix.
  if (body.startsWith("max-w-")) {
    const suffix = body.slice("max-w-".length);
    const arbitrary = arbitraryValue(body);
    if (arbitrary) {
      if (isLengthLike(arbitrary.inner)) {
        return [{ kind: "measure", value: normaliseLength(arbitrary.inner).text, arbitrary: true }];
      }
      if (tokenReference(arbitrary.inner)) return [{ kind: "token", token: tokenReference(arbitrary.inner)! }];
      return [{ kind: "measure", value: arbitrary.inner.toLowerCase(), arbitrary: true }];
    }
    if (KEYWORD_STEPS.has(suffix) || /^\d+\/\d+$/.test(suffix)) return [];
    return [{ kind: "measure", step: suffix }];
  }

  // Radius: `rounded`, `rounded-xl`, `rounded-t-lg`, `rounded-[10px]`.
  if (body === "rounded" || body.startsWith("rounded-")) {
    const suffix = body === "rounded" ? "DEFAULT" : body.slice("rounded-".length);
    const arbitrary = arbitraryValue(body);
    if (arbitrary) {
      if (isLengthLike(arbitrary.inner)) {
        return [{ kind: "radius", value: normaliseLength(arbitrary.inner).text, arbitrary: true }];
      }
      if (tokenReference(arbitrary.inner)) return [{ kind: "token", token: tokenReference(arbitrary.inner)! }];
      return [{ kind: "radius", value: arbitrary.inner.toLowerCase(), arbitrary: true }];
    }
    const sides = /^([a-z]+)-(.+)$/.exec(suffix);
    if (sides && RADIUS_SIDES.test(sides[1])) return [{ kind: "radius", step: sides[2] }];
    return [{ kind: "radius", step: suffix }];
  }

  // Stroke widths: `border`, `border-b`, `border-2`.
  if (body === "border" || /^border-[xytrblse]$/.test(body) || /^border-\d+$/.test(body)) {
    const width = /^border-(\d+)$/.exec(body);
    return [{ kind: "stroke", value: width ? `${width[1]}px` : "1px" }];
  }

  // Colour-position utilities, other than `text-*` (handled above).
  const colourPrefixes = ["bg", "border", "ring", "outline", "fill", "stroke", "from", "via", "to", "decoration", "caret", "accent", "shadow", "divide", "placeholder"];
  for (const prefix of colourPrefixes) {
    if (body !== prefix && !body.startsWith(`${prefix}-`)) continue;
    const suffix = body === prefix ? "" : body.slice(prefix.length + 1);
    const arbitrary = arbitraryValue(body);
    if (arbitrary) {
      if (tokenReference(arbitrary.inner)) return [{ kind: "token", token: tokenReference(arbitrary.inner)! }];
      if (COLOUR_LITERAL_SHAPE.test(arbitrary.inner)) return [{ kind: "colour", value: arbitrary.inner.toLowerCase() }];
      if (isLengthLike(arbitrary.inner)) {
        return [{ kind: prefix === "border" ? "stroke" : "spacing", value: normaliseLength(arbitrary.inner).text }];
      }
      return [];
    }
    if (!suffix) return [];
    if (COLOUR_NAMES.has(suffix)) return [{ kind: "colour", value: suffix === "current" ? "currentcolor" : suffix }];
    if (/^[a-z]+-\d{2,3}$/.test(suffix)) return [{ kind: "colour", value: suffix }];
    return [];
  }

  // Spacing, sizing and positioning.
  for (const prefix of SPACING_PREFIXES) {
    if (!body.startsWith(`${prefix}-`)) continue;
    const suffix = body.slice(prefix.length + 1);
    const arbitrary = arbitraryValue(body);
    if (arbitrary) {
      if (tokenReference(arbitrary.inner)) return [{ kind: "token", token: tokenReference(arbitrary.inner)! }];
      if (isLengthLike(arbitrary.inner)) {
        const length = normaliseLength(arbitrary.inner).text;
        return [{ kind: "spacing", value: negative ? `-${length}` : length, arbitrary: true }];
      }
      return [];
    }
    if (suffix === "px") return [{ kind: "spacing", value: "1px" }];
    if (KEYWORD_STEPS.has(suffix) || /^\d+\/\d+$/.test(suffix)) return [];
    return [{ kind: "spacing", step: suffix }];
  }

  return [];
}

/* ------------------------------------------------------------------------- *
 * Reading a source file
 * ------------------------------------------------------------------------- */

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, " "));
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let cursor = 0; cursor < index && cursor < source.length; cursor += 1) {
    if (source[cursor] === "\n") line += 1;
  }
  return line;
}

/** Every class string in a markup or script source, with its offset. */
export function extractClassStrings(source: string): Array<{ value: string; index: number }> {
  const strings: Array<{ value: string; index: number }> = [];
  const cleaned = stripComments(source);

  for (const match of cleaned.matchAll(/\bclass(?::list)?\s*=\s*|className\s*=\s*/g)) {
    const start = (match.index ?? 0) + match[0].length;
    const next = cleaned[start];
    if (next === '"' || next === "'") {
      const end = cleaned.indexOf(next, start + 1);
      if (end === -1) continue;
      strings.push({ value: cleaned.slice(start + 1, end), index: start });
      continue;
    }
    if (next === "{") {
      let depth = 0;
      let end = start;
      for (; end < cleaned.length; end += 1) {
        if (cleaned[end] === "{") depth += 1;
        else if (cleaned[end] === "}") {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      const expression = cleaned.slice(start + 1, end);
      for (const literal of expression.matchAll(/(["'`])((?:\\.|(?!\1)[\s\S])*)\1/g)) {
        strings.push({ value: literal[2].replace(/\$\{[^}]*\}/g, " "), index: start });
      }
    }
  }

  for (const match of cleaned.matchAll(/\bclassList\.(?:add|remove|toggle)\(([^\n;]*)\)/g)) {
    const index = match.index ?? 0;
    for (const literal of match[1].matchAll(/(["'])((?:\\.|(?!\1)[\s\S])*)\1/g)) {
      strings.push({ value: literal[2], index });
    }
  }

  return strings;
}

/**
 * A CSS declaration: a property, a colon, and a value that runs to the next
 * `;`, `{` or `}`. Multi-line values are included, which is why the stylesheet
 * may be formatted either way.
 */
const CSS_DECLARATION = /(^|[{}\s;])((?:--)?[a-zA-Z][a-zA-Z0-9-]*)\s*:\s*([^;{}]+)/g;

function declarationsIn(body: string, base: number): Array<{ property: string; value: string; index: number }> {
  const declarations: Array<{ property: string; value: string; index: number }> = [];
  for (const match of body.matchAll(CSS_DECLARATION)) {
    const rest = body.slice((match.index ?? 0) + match[0].length).trimStart();
    // A selector (`a:hover {`) is not a declaration: its value runs into a brace.
    if (rest.startsWith("{")) continue;
    const value = match[3]
      .replace(/!important/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!value) continue;
    declarations.push({
      property: match[2].toLowerCase(),
      value,
      index: base + (match.index ?? 0) + match[0].indexOf(match[2]),
    });
  }
  return declarations;
}

/** Every CSS declaration in a stylesheet, or in the `<style>` blocks of a page. */
export function extractCssDeclarations(source: string, options: { markup?: boolean } = {}): Array<{ property: string; value: string; index: number }> {
  const cleaned = stripComments(source);
  if (!options.markup) return declarationsIn(cleaned, 0);

  const declarations: Array<{ property: string; value: string; index: number }> = [];
  for (const match of cleaned.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    const base = (match.index ?? 0) + match[0].indexOf(">") + 1;
    declarations.push(...declarationsIn(match[1], base));
  }
  return declarations;
}

/**
 * `bareWords: "anywhere"` — the value is known to be a CSS value.
 * `bareWords: "whole-value"` — the value is only *scanned* as if it were CSS, so
 * a bare colour word counts only when it is the whole value: `answer: "… the
 * black-window report …"` is a sentence that contains a colour word, not a
 * colour. Hex values and colour functions are unambiguous either way and are
 * always reported.
 */
type BareWordRule = "anywhere" | "whole-value";

/** Literal colours and `var()` references inside one CSS declaration value. */
function colourUsages(
  value: string,
  bareWords: BareWordRule = "anywhere",
): Array<Omit<ValueUsage, "location" | "literal">> {
  const usages: Array<Omit<ValueUsage, "location" | "literal">> = [];
  for (const match of value.matchAll(VAR_REFERENCE)) usages.push({ kind: "token", token: match[1] });
  for (const match of value.matchAll(COLOUR_LITERAL_VALUE)) {
    usages.push({ kind: "colour", value: match[0].toLowerCase() });
  }
  if (bareWords === "anywhere") {
    for (const match of value.matchAll(COLOUR_WORD)) usages.push({ kind: "colour", value: match[0].toLowerCase() });
  } else {
    // A value quoted as a string (`answer: "black"`) is still the colour `black`.
    const bare = unquoteValue(value);
    if (COLOUR_WORD_VALUE.test(bare)) usages.push({ kind: "colour", value: bare.toLowerCase() });
  }
  return usages;
}

/** A value with a trailing separator, one layer of quotes and the space removed. */
function unquoteValue(value: string): string {
  let text = value.trim().replace(/[,;]$/, "").trim();
  const quote = text[0];
  if ((quote === '"' || quote === "'" || quote === "`") && text.length > 1 && text.endsWith(quote)) {
    text = text.slice(1, -1).trim();
  }
  return text;
}

const SPACING_PROPERTIES = new Set([
  "padding",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "padding-inline",
  "padding-block",
  "padding-inline-start",
  "padding-inline-end",
  "padding-block-start",
  "padding-block-end",
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "margin-inline",
  "margin-block",
  "margin-inline-start",
  "margin-inline-end",
  "gap",
  "row-gap",
  "column-gap",
  "inset",
  "top",
  "right",
  "bottom",
  "left",
  "width",
  "height",
  "min-width",
  "min-height",
  "max-height",
]);

const RADIUS_PROPERTIES = /^border-(?:[a-z]+-)?radius$/;
const STROKE_PROPERTIES = /^(?:border|border-width|border-(?:top|right|bottom|left|inline|block)(?:-width)?)$/;

function classifyDeclaration(
  property: string,
  value: string,
  bareWords: BareWordRule = "anywhere",
): Array<Omit<ValueUsage, "location" | "literal">> {
  const usages: Array<Omit<ValueUsage, "location" | "literal">> = [];

  // A dimension expressed as a declared custom property is a token reference,
  // not a value: `font-family: var(--font-sans)` is the declared family.
  const whole = tokenReference(value);
  if (whole && property !== "box-shadow" && property !== "text-shadow") {
    usages.push({ kind: "token", token: whole });
    usages.push(...colourUsages(value, bareWords));
    return usages;
  }

  if (property === "font-size") {
    usages.push({ kind: "type-size", value: normaliseLength(value).text });
  } else if (property === "line-height") {
    usages.push({ kind: "leading", value: normaliseLength(value).text });
  } else if (property === "letter-spacing") {
    usages.push({ kind: "tracking", value: normaliseLength(value).text });
  } else if (property === "font-family") {
    usages.push({ kind: "font", value: value.toLowerCase() });
  } else if (property === "max-width") {
    for (const token of lengthTokens(value)) usages.push({ kind: "measure", value: normaliseLength(token).text });
  } else if (SPACING_PROPERTIES.has(property)) {
    for (const token of lengthTokens(value)) {
      const normalised = normaliseLength(token);
      if (normalised.keyword) continue;
      usages.push({ kind: "spacing", value: normalised.text });
    }
  } else if (RADIUS_PROPERTIES.test(property)) {
    for (const token of lengthTokens(value)) usages.push({ kind: "radius", value: normaliseLength(token).text });
  } else if (STROKE_PROPERTIES.test(property)) {
    for (const token of lengthTokens(value)) {
      const normalised = normaliseLength(token);
      if (normalised.keyword || !normalised.text.endsWith("px")) continue;
      usages.push({ kind: "stroke", value: normalised.text });
    }
  } else if (property === "transition" || property === "transition-duration" || property === "animation" || property === "animation-duration" || property === "transition-delay" || property === "animation-delay") {
    for (const match of value.matchAll(/(\d*\.?\d+)(ms|s)\b/g)) {
      const millis = Number(match[1]) * (match[2] === "s" ? 1000 : 1);
      usages.push({ kind: "motion", value: `${trimNumber(millis)}ms` });
    }
    for (const match of value.matchAll(/cubic-bezier\([^)]*\)/g)) {
      usages.push({ kind: "motion", value: match[0].replace(/\s+/g, " ").toLowerCase() });
    }
  } else if (property === "transform") {
    for (const match of value.matchAll(/translate[XY3d]*\(\s*(-?[\d.]+(?:px|rem|em|%))[^)]*\)/gi)) {
      const normalised = normaliseLength(match[1]);
      if (!normalised.keyword) usages.push({ kind: "spacing", value: normalised.text });
    }
  } else if (property === "box-shadow" || property === "text-shadow") {
    const reference = tokenReference(value);
    if (reference) usages.push({ kind: "elevation", token: reference });
    else if (value.trim().toLowerCase() === "none") usages.push({ kind: "elevation", value: "none" });
    else usages.push({ kind: "elevation", value: value.toLowerCase() });
  }

  if (!property.startsWith("--")) usages.push(...colourUsages(value, bareWords));
  return usages;
}

/** Collect every declared-scale value a governed source writes. */
export function collectUsedValues(source: { path: string; text: string }): ValueUsage[] {
  const usages: ValueUsage[] = [];

  for (const entry of extractClassStrings(source.text)) {
    for (const rawToken of entry.value.split(/\s+/)) {
      if (!rawToken) continue;
      for (const usage of classifyUtilityClass(rawToken)) {
        usages.push({
          ...usage,
          literal: rawToken,
          location: `${source.path}:${lineAt(source.text, entry.index)}`,
        });
      }
    }
  }

  // A stylesheet is CSS by construction: a `.css` file, or a page's `<style>`
  // block (the only declarations the markup branch extracts). Everything else —
  // a data module, a script, an island — is only *scanned* as if it were CSS, so
  // a declaration-shaped line there may be prose: `answer: "… the black-window
  // report …"` is a sentence, not a colour. In that case a bare colour word is
  // judged as a value only when it is the whole value.
  const markup = /\.astro$/.test(source.path);
  const cssByConstruction = markup || /\.css$/.test(source.path);
  const bareWords: BareWordRule = cssByConstruction ? "anywhere" : "whole-value";
  for (const declaration of extractCssDeclarations(source.text, { markup })) {
    if (declaration.property.startsWith("--")) continue;
    for (const usage of classifyDeclaration(declaration.property, declaration.value, bareWords)) {
      usages.push({
        ...usage,
        literal: `${declaration.property}: ${declaration.value}`,
        location: `${source.path}:${lineAt(source.text, declaration.index)}`,
      });
    }
  }

  return usages;
}

/* ------------------------------------------------------------------------- *
 * Judging the values against the document
 * ------------------------------------------------------------------------- */

/** The declared map a dimension draws on (`{}` for the dimensions without steps). */
function stepsFor(scale: DeclaredScale, kind: ScaleKind): Record<string, string> {
  switch (kind) {
    case "type-size":
      return scale.typography.size;
    case "leading":
      return scale.typography.leading;
    case "tracking":
      return scale.typography.tracking;
    case "radius":
      return scale.radius;
    case "measure":
      return scale.measure;
    case "stroke":
      return scale.stroke;
    case "spacing":
      return scale.spacing.steps;
    default:
      return {};
  }
}

function declaredValues(map: Record<string, string>): string[] {
  return Object.values(map).map((value) => normaliseLength(value).text);
}

function listFor(map: Record<string, string>): string {
  const steps = Object.keys(map);
  return steps.length === 0 ? "(nothing is declared)" : steps.join(", ");
}

/** Does this usage resolve to a declared value? */
function resolves(scale: DeclaredScale, usage: ValueUsage): boolean {
  if (usage.arbitrary) return false;
  switch (usage.kind) {
    case "token":
      return usage.token !== undefined && declaredTokenNames(scale).has(usage.token);
    case "colour":
      return usage.value !== undefined && scale.colour.keywords.includes(usage.value.toLowerCase());
    case "elevation":
      if (usage.token !== undefined) return usage.token in scale.elevation.tokens;
      return usage.value !== undefined && scale.elevation.keywords.includes(usage.value.toLowerCase());
    case "font":
      if (usage.step !== undefined) return usage.step in scale.typography.families;
      // A `font-family` written in CSS (an `@font-face`'s own name, or a stack)
      // resolves when it names a declared fallback face. The faces in a stack
      // are not values: `Georgia`, `serif` and `system-ui` are what the fallback
      // face prefers on a machine, not something the site chose.
      if (usage.value !== undefined) {
        const family = unquoteValue(usage.value).toLowerCase();
        return Object.keys(scale.fontFallbacks).some((name) => name.toLowerCase() === family);
      }
      return false;
    case "motion": {
      const values = declaredValues(scale.motion.durations);
      if (usage.value && values.includes(usage.value)) return true;
      return usage.value !== undefined && Object.values(scale.motion.easings).some((easing) => sameValue(easing, usage.value!));
    }
    case "spacing": {
      if (usage.step !== undefined) return usage.step in scale.spacing.steps;
      if (!usage.value) return false;
      const candidates = [...declaredValues(scale.spacing.steps), ...declaredValues(scale.stroke)];
      return candidates.some((candidate) => sameMagnitude(candidate, usage.value!));
    }
    default: {
      const map = stepsFor(scale, usage.kind);
      if (usage.step !== undefined) return usage.step in map;
      if (!usage.value) return false;
      return sameDeclaredValue(map, usage.value);
    }
  }
}

/** A negative offset mirrors a declared positive step (`-2px` is `-1 × 2px`). */
function sameMagnitude(declared: string, value: string): boolean {
  if (declared === value) return true;
  if (value.startsWith("-")) return declared === value.slice(1);
  return false;
}

function sameDeclaredValue(map: Record<string, string>, value: string): boolean {
  return Object.values(map).some((declared) => normaliseLength(declared).text === value);
}

function problemFor(scale: DeclaredScale, usage: ValueUsage): ScaleProblem {
  const label = KIND_LABELS[usage.kind];
  const value = usage.token ?? usage.value ?? usage.step ?? usage.literal;

  if (usage.kind === "token") {
    return {
      kind: usage.kind,
      value,
      location: usage.location,
      message:
        `${usage.location} references ${usage.token} in ${usage.literal}, which ${DESIGN_DOCUMENT} does not declare — ` +
        `declare the property there or use one of: ${[...declaredTokenNames(scale)].sort().join(", ")}`,
    };
  }
  if (usage.kind === "colour") {
    return {
      kind: usage.kind,
      value,
      location: usage.location,
      message:
        `${usage.location} uses the colour ${value} in ${usage.literal}, which is not a declared token — ` +
        `colours belong to the colour block of ${DESIGN_DOCUMENT} and are used as var(--token)`,
    };
  }
  if (usage.kind === "elevation") {
    return {
      kind: usage.kind,
      value,
      location: usage.location,
      message:
        `${usage.location} writes a shadow in ${usage.literal}; elevation is a declared token — ` +
        `use one of: ${listFor(scale.elevation.tokens)}`,
    };
  }
  if (usage.kind === "font") {
    return {
      kind: usage.kind,
      value,
      location: usage.location,
      message:
        `${usage.location} uses the font family ${value} in ${usage.literal}; declared families: ${listFor(scale.typography.families)}` +
        `, declared fallback faces: ${listFor(scale.fontFallbacks)}`,
    };
  }
  if (usage.kind === "motion") {
    return {
      kind: usage.kind,
      value,
      location: usage.location,
      message:
        `${usage.location} uses the motion value ${value} in ${usage.literal}, which the motion set does not declare — ` +
        `durations: ${listFor(scale.motion.durations)}`,
    };
  }

  const map = stepsFor(scale, usage.kind);
  if (usage.arbitrary) {
    return {
      kind: usage.kind,
      value,
      location: usage.location,
      message:
        `${usage.location} writes the ${label} ${value} as an arbitrary value in ${usage.literal}; ` +
        `${DESIGN_DOCUMENT} declares this dimension as named steps — ${listFor(map)} — ` +
        `so write the step, or declare this value in www/${DESIGN_DOCUMENT} and use a named utility.`,
    };
  }
  return {
    kind: usage.kind,
    value,
    location: usage.location,
    message:
      `${usage.location} uses the ${label} ${value} in ${usage.literal}, which is off the declared scale — ` +
      `declared steps: ${listFor(map)}. Declare the value in www/${DESIGN_DOCUMENT} or use a declared one.`,
  };
}

/** Every value a governed source uses that the Declared Scale does not permit. */
export function findOffScaleValues(scale: DeclaredScale, usages: ValueUsage[]): ScaleProblem[] {
  return usages.filter((usage) => !resolves(scale, usage)).map((usage) => problemFor(scale, usage));
}

/** Turn a glob (`**`, `*`) into a matcher for `www/`-relative paths. */
export function matchesGlob(path: string, glob: string): boolean {
  // The placeholders matter: `**` is replaced by `.*` and a single `*` by
  // `[^/]*`, so expanding `**` first would have its own `*` expanded again
  // (`src/a/**` became `src/a/.[^/]*`, which matches only one level and quietly
  // exempted nothing nested). Each wildcard is parked under a scanner no other
  // rule matches, then restored last.
  const pattern = glob
    .replace(/[.+^${}()|\\]/g, "\\$&")
    .replace(/\*\*\//g, "\u0000")
    .replace(/\*\*/g, "\u0001")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0001/g, ".*")
    .replace(/\u0000/g, "(?:.*/)?");
  return new RegExp(`^${pattern}$`).test(path);
}
