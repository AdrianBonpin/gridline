/**
 * WCAG contrast, computed from the tokens the stylesheet declares.
 *
 * `www/DESIGN.md` declares the site's colour tokens, and `designScale.ts` is the
 * only code that reads them. What neither can see is a *computed* property of
 * those tokens: whether the text they paint can be read. This module judges that
 * property, and it reads nothing itself — `parseStylesheetTokens` hands it the
 * values `www/src/styles/global.css` actually declares, so a token cannot drift
 * out of the check's reach by being restated here.
 *
 * Two rules are asserted by `textContrast.test.ts` for the site's own text, and
 * they are related:
 *
 * 1. **WCAG AA for normal text: 4.5:1.** Every text token must clear it on every
 *    surface the site paints text on, in **both** themes. The light theme is the
 *    one that broke, and it is the one that is easy to miss on a dark-first site:
 *    a translucent black at the same alpha as a translucent white does not carry
 *    the same luminance, so a value chosen by eye in dark mode landed under the
 *    AA line in light (`--text-subtle` at 35% measured 2.43:1 on the light
 *    canvas and 3.14:1 on the dark one, against 4.5:1 required). The accent is
 *    held to this rule too, because the site paints *text* with it — the section
 *    eyebrows, the promoted download card's machine label, the build switches,
 *    the replica rail's active destination — and it measured 3.05:1 on the light
 *    canvas and 2.67:1 on that card. It is not exempt for being a colour: a
 *    12px label a visitor was never able to read is a defect however handsome the
 *    hue. Only the *decoration* accent (`--accent-decoration`) is out of scope,
 *    because a fill, a border and a ring are shapes rather than letters, and
 *    WCAG's 3:1 non-text rule is a different question with a different answer.
 * 2. **A hierarchy that still reads.** `--text` > `--text-muted` > `--text-subtle`,
 *    separated by `MINIMUM_TIER_GAP` of contrast on every surface. Raising a token
 *    to reach AA is exactly the change that can flatten three weights into two, or
 *    invert them, so the gap is part of the rule rather than a nicety: a
 *    "subtle" that measures the same as "muted" is a token that no longer means
 *    anything. The light theme has the least room for this — an AA floor on text
 *    presses hard against its secondary weight — which is why the gap is measured
 *    rather than assumed. The accent is measured but **not ranked**: it is a hue
 *    beside the weights, not a fourth weight, so the gap rule skips it (see
 *    `TextTier.ranked`).
 *
 * Two more families are judged by the same arithmetic and are *not* the site's own
 * page text, which is why each is a table of its own rather than another row here:
 *
 * - **A filled control's label** ({@link CONTROL_LABELS}). The primary button is
 *   white on a blue fill, and neither a text token nor a page surface describes it
 *   — the page's text tokens are never painted on the button, and white is never
 *   painted on the page. Measuring that as a cross product would report nonsense
 *   (light body copy on the blue fill, the white label on the light canvas) and
 *   bury the one real finding, so a control is the **pair** it is: one ink, one
 *   opaque fill. It shipped white on `#3b82f6`, which is 3.68:1 — under AA at the
 *   16px/500 the label is set in.
 * - **The Demo Replica's text** ({@link REPLICA_TEXT_TIERS} on
 *   {@link REPLICA_TEXT_SURFACES}). The replica is the application's palette, so it
 *   paints on the app's surfaces; its text is still text a visitor reads, and it
 *   failed where the light theme passed (accent labels at 3.83:1 on the app's
 *   canvas, line numbers at 2.92:1).
 *
 * Colours are composited the way a browser composites them: a translucent token is
 * painted over the surface beneath it, so the ratio is computed for the pixels a
 * reader actually sees, never for the raw alpha.
 */

/** A colour, with channels as 0–1 fractions and alpha from transparent (0) to opaque (1). */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/**
 * WCAG 2.x AA, normal text. Large text is allowed 3:1; nothing on this site uses
 * that allowance, because whether a caption is "large" depends on the reader's
 * viewport, and a rule that changes with a media query is not a rule.
 */
export const AA_NORMAL_TEXT = 4.5;

/**
 * The contrast two adjacent text tiers must differ by, in ratio points, before a
 * reader can see two tiers instead of one. Measured on this site's own palette:
 * `--text-muted` against `--text-subtle` steps 1.11–1.28 points in dark and
 * 0.47–1.26 in light, and that is the smallest step that still reads as a
 * hierarchy in both. Anything under this is a flattening, not a refinement.
 */
export const MINIMUM_TIER_GAP = 0.25;

/** The contrast is measured against opaque pixels, so a surface chain must end opaque. */
const FULLY_OPAQUE = 1;
const NOTHING_PAINTED: Rgba = { r: 0, g: 0, b: 0, a: 0 };

/** The two themes the site serves, in the order the stylesheet declares them. */
export type ThemeName = "dark" | "light";

/** A theme's tokens: the `:root` declarations and the `html.light` overrides. */
export interface ThemeTokens {
  root: Record<string, string>;
  light: Record<string, string>;
}

/** One text weight, and what it is for. Ordered strong to weak. */
export interface TextTier {
  /** The custom property that paints it. */
  property: string;
  /** What the weight is for, as a failure message reads it. */
  role: string;
  /**
   * Whether the colour takes part in the strength hierarchy, so the gap rule
   * applies between it and the colour above it. Defaults to true.
   *
   * The accent is the one colour that sets this false, and the reason is that it
   * is a **hue, not a weight**: it is not a quieter third of `--text`, it is a
   * second axis. Holding it to `MINIMUM_TIER_GAP` below `--text-subtle` would
   * demand it be *weaker* than tertiary copy, which is the opposite of what an
   * accent is for — in light it measures 5.95:1 against tertiary's 4.89:1, and it
   * is meant to. It is still measured on every surface for AA; it is just not
   * ranked.
   */
  ranked?: boolean;
}

/** One surface, declared as the layers that paint it (outermost first). */
export interface TextSurface {
  /** How a failure message names it. */
  role: string;
  /** The custom properties that paint it, outermost first; the last must be opaque. */
  chain: readonly string[];
}

/**
 * Every colour the site paints text with: the grey weights, strongest first,
 * then the accent.
 *
 * `--border` is deliberately absent: a hairline is not text, and WCAG's 3:1
 * non-text rule is a different question with a different answer. `--accent-decoration`
 * is absent for the same reason — it is the accent as a fill, a border and a
 * ring, and measuring it here would be gating a shape. `--text-subtle` is here
 * because the site really does paint text with it — the tour's figcaption, the
 * themes note and the replica's panel-loading placeholder — which is what made
 * its old 35% a defect rather than a stylistic choice.
 *
 * `--accent` is here because it is text everywhere the site uses it: the 12px
 * section eyebrows, the promoted download card's 12px "For this machine" label,
 * the 14px build switches that are *how a visitor picks the right download*, the
 * replica rail's active destination and the links' hover colour. It shipped at
 * 3.05:1 in light — measured on the canvas, and 2.67:1 on the promoted card's —
 * which is why the light theme's accent is a text value and the accent as
 * decoration moved to `--accent-decoration`.
 */
export const TEXT_TIERS: readonly TextTier[] = [
  { property: "--text", role: "body copy" },
  { property: "--text-muted", role: "secondary copy" },
  { property: "--text-subtle", role: "tertiary copy" },
  { property: "--accent", role: "accent-coloured text", ranked: false },
];

/**
 * Every surface the site paints text on, as the stylesheet declares it.
 *
 * A translucent surface is declared over the canvas it sits on (`--surface` is a
 * 4% white veil over `--bg`, `--canvas` is `--bg`), so the measured background is
 * the composited one. `--surface-elevated` is checked on the canvas rather than
 * nested inside another surface: that is the strongest claim the tokens make on
 * their own, and nesting would keep moving the goalposts as sections are restyled.
 * A new surface that carries text belongs in this list — the check reads it, the
 * test asserts every entry is measured.
 *
 * **The replica is a second surface family, measured by a second table.**
 * `www/src/styles/replica.css` is the *application's* token layer
 * (`DESIGN.md` → Exemptions), so a replica panel paints on the app's surfaces —
 * `#0A0A0B`, `#18181B`, `#27272A` in dark, `#FAFAFA`, `#FFFFFF`, `#F4F4F5` in
 * light — not on the four above. Its text is still text a visitor reads inside the
 * tour, so it is held to the same 4.5:1 rule by {@link REPLICA_TEXT_TIERS} and
 * {@link REPLICA_TEXT_SURFACES}, which this module's walk accepts as an argument
 * rather than a second implementation of the arithmetic. The one place the replica
 * *also* reads a site token is `hero/panels/PanelSlot.tsx`'s "Loading <panel>…"
 * placeholder, which the site's own table covers with `--text-subtle`.
 *
 * The app's neutral weights (`--color-text`, `--color-text-muted`) are **not** in
 * the replica's table, and the reason is the app's own palette rather than an
 * oversight: muted on the app's raised surface measures 4.40:1 in its light
 * palette (`#71717A` on `#F4F4F5`), which `theme-showcase.test.ts` records as an
 * inherited defect of the app's colours and deliberately does not "fix" by
 * inventing a value the app does not ship. Gating a pair that cannot pass without
 * diverging further from the application would make this check the thing that
 * repaints the replica, so only the tokens a *fix* can honestly own are gated:
 * the accent as text, and the editor's line numbers — both of which failed in the
 * dark theme and both of which now pass, by measurement, in both themes.
 *
 * **What that exemption still means, and what it does not.** The replica's palette
 * is the app's and is judged by the app, but the literal steps it paints are not
 * left unmeasured: `text-amber-300` for a SQL string, `text-blue-400` for a
 * keyword, `text-emerald-400` for a type name and for the `Development` badge,
 * `text-red-400` for a destructive hint do not move with the app's token switch
 * (they resolve Tailwind's own `--color-<step>`, which the dark-first app never
 * re-values), so `src/styles/replica.css` re-values them for the light theme and
 * `src/lib/replica-theme.test.ts` measures every one against the app's three light
 * surfaces — AA, 4.5:1, on each. The three translucent `--color-text-muted` steps
 * are re-expressed at the alpha that reproduces their dark-theme contrast and
 * checked the same way. So the point of the exemption above is which *authority*
 * the values answer to — `desktop/src/index.css`, not this document — not whether
 * anyone measures them. The wording changed because the replica used to paint the
 * dark-theme palette on light surfaces, and that was a defect rather than a
 * palette choice.
 */
export const TEXT_SURFACES: readonly TextSurface[] = [
  { role: "the canvas", chain: ["--canvas"] },
  { role: "a quiet surface", chain: ["--surface", "--canvas"] },
  // The promoted download card (`[data-emphasised]` in BuildOfferSection.astro)
  // paints exactly this: one `--surface-elevated` layer over the canvas, with no
  // quiet surface beneath it. It is named rather than declared twice, so the card
  // is measurably covered without pretending it is a second pixel.
  { role: "an elevated surface (the promoted build card)", chain: ["--surface-elevated", "--canvas"] },
  { role: "a popover", chain: ["--popover-bg"] },
];

/**
 * Read one declared colour: a hex triplet/quad, or `rgb()`/`rgba()` in the
 * integer-and-alpha form the stylesheet writes. Anything else is `null`, which
 * becomes a failure rather than a silent pass.
 */
export function parseColour(value: string): Rgba | null {
  const text = value.trim().toLowerCase();

  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text);
  if (hex) {
    const digits =
      hex[1].length === 3
        ? [...hex[1]]
            .map((digit) => digit + digit)
            .join("")
        : hex[1];
    return {
      r: parseInt(digits.slice(0, 2), 16) / 255,
      g: parseInt(digits.slice(2, 4), 16) / 255,
      b: parseInt(digits.slice(4, 6), 16) / 255,
      a: FULLY_OPAQUE,
    };
  }

  const functional = /^rgba?\(([^)]*)\)$/.exec(text);
  if (!functional) return null;
  const parts = functional[1].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) return null;

  const channel = (raw: string): number | null => {
    const percent = raw.endsWith("%");
    const number = Number(percent ? raw.slice(0, -1) : raw);
    if (!Number.isFinite(number)) return null;
    return percent ? number / 100 : number / 255;
  };
  const alpha = (raw: string): number | null => {
    const percent = raw.endsWith("%");
    const number = Number(percent ? raw.slice(0, -1) : raw);
    if (!Number.isFinite(number)) return null;
    return percent ? number / 100 : number;
  };

  const [r, g, b] = parts.slice(0, 3).map(channel);
  const a = parts.length === 4 ? alpha(parts[3]) : FULLY_OPAQUE;
  if (r === null || g === null || b === null || a === null) return null;
  return { r, g, b, a };
}

/**
 * Paint `foreground` over `backdrop` — source-over alpha compositing, the same
 * arithmetic a browser performs, so the result is the pixel a reader sees.
 */
export function composite(foreground: Rgba, backdrop: Rgba): Rgba {
  const alpha = foreground.a + backdrop.a * (1 - foreground.a);
  // Nothing opaque anywhere: there is no pixel to measure, and it is the caller's
  // job to have built a chain that ends opaque (see `resolveSurface`).
  if (alpha === 0) return NOTHING_PAINTED;
  return {
    r: (foreground.r * foreground.a + backdrop.r * backdrop.a * (1 - foreground.a)) / alpha,
    g: (foreground.g * foreground.a + backdrop.g * backdrop.a * (1 - foreground.a)) / alpha,
    b: (foreground.b * foreground.a + backdrop.b * backdrop.a * (1 - foreground.a)) / alpha,
    a: alpha,
  };
}

/** WCAG 2.x relative luminance of an opaque colour. */
export function relativeLuminance(colour: Rgba): number {
  const linear = (channel: number): number =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(colour.r) + 0.7152 * linear(colour.g) + 0.0722 * linear(colour.b);
}

/** WCAG 2.x contrast between two opaque colours, as `1:1`–`21:1` in ratio points. */
export function contrastRatio(first: Rgba, second: Rgba): number {
  const one = relativeLuminance(first);
  const other = relativeLuminance(second);
  const lighter = Math.max(one, other);
  const darker = Math.min(one, other);
  return (lighter + 0.05) / (darker + 0.05);
}

/** A colour as a browser reports it: rounded 8-bit channels. */
export function formatColour(colour: Rgba): string {
  const channel = (value: number): number => Math.round(value * 255);
  return `rgb(${channel(colour.r)}, ${channel(colour.g)}, ${channel(colour.b)})`;
}

/** One measurement: a text weight, a surface, and what a reader's eye gets. */
export interface ContrastReading {
  theme: ThemeName;
  /** The custom property that painted the text. */
  tier: string;
  /** The surface it was painted on. */
  surface: string;
  /** The token value, exactly as the stylesheet declares it. */
  value: string;
  /** The opaque colour the text is painted in. */
  rendered: string;
  /** The opaque surface colour. */
  background: string;
  /** `rendered` against `background`, in ratio points. */
  ratio: number;
}

/**
 * A filled control: one ink token, painted on one opaque fill token.
 *
 * A button is not a surface plus a weight — the page's text tokens are never
 * painted on it and its label is never painted on the page — so it is declared as
 * the pair it is rather than as a row of a cross product that would measure
 * combinations nobody sees.
 */
export interface ControlLabel {
  /** The custom property that paints the label. */
  label: string;
  /** The custom property that fills the control behind it; must be opaque. */
  fill: string;
  /** How a failure message names the control. */
  role: string;
}

/**
 * Every filled control that paints a label, and the fill it sits on.
 *
 * The primary action is the page's one filled control (`Layout.astro`'s
 * `.primary-btn` and `BuildOfferSection.astro`'s `.build-offer-file`, both
 * `background: var(--primary-fill); color: var(--on-primary)`), and the label is
 * white at 16px/500 — normal text, not the large-text allowance. On the fill this
 * site used to paint (`--primary`, `#3b82f6`) it measured 3.68:1, which is why the
 * fill has a token of its own: `--primary` still paints links, the nav underline
 * and focus rings, and darkening *it* would have repainted all of those to fix a
 * label. The hover fill is measured too — a control is not readable only until the
 * pointer arrives.
 */
export const CONTROL_LABELS: readonly ControlLabel[] = [
  { label: "--on-primary", fill: "--primary-fill", role: "the primary action's fill" },
  { label: "--on-primary", fill: "--primary-fill-hover", role: "the primary action's hover fill" },
];

/**
 * The application's text weights, as `www/src/styles/replica.css` declares them.
 *
 * These are not the site's tokens and not judged against the site's surfaces: the
 * replica is a port of the desktop app, so it paints on the app's own
 * canvas/surface/surface-raised. What it shares with the site is the rule —
 * 4.5:1 for normal text, in both themes — because the replica's text is text a
 * visitor reads, not a picture of text.
 *
 * `--color-text` is the app's body copy. `--color-accent-muted` is the app's
 * **accent as text** — the token `desktop/src/index.css` derives as
 * `color-mix(in srgb, var(--color-accent) 70%, white)` and the app itself writes
 * for 12px accent notes (`connections/GeneralTab.tsx`, `ProviderSetupGuide.tsx`,
 * `ui/Toast.tsx`). The replica used to paint its accent labels with
 * `--color-accent`, the app's *fill* (`#2563EB`, 3.83:1 on the canvas and 3.43:1
 * on the app's surface) — the exact mistake the site made with `--accent` before
 * it was split — so the labels moved to the token the app uses for text and the
 * fill did not move at all.
 *
 * `--color-editor-line-number` is the SQL editor's gutter: a 13px digit a reader
 * reads, not a rule. The app's Monaco theme names `#5b5b5e` for it, which is
 * 2.92:1 on the app's canvas — too dim to read — so the replica keeps that value in
 * the light theme (6.48:1 there) and raises it in dark.
 */
export const REPLICA_TEXT_TIERS: readonly TextTier[] = [
  { property: "--color-text", role: "the app's body copy" },
  { property: "--color-accent-muted", role: "the app's accent-coloured text", ranked: false },
  { property: "--color-editor-line-number", role: "the editor's line numbers", ranked: false },
];

/**
 * The app's surfaces, as `replica.css` declares them: the canvas, the surface and
 * the raised surface, in both themes. They are opaque by declaration, unlike the
 * site's translucent veils.
 *
 * The app's muted weight is not measured here; see {@link REPLICA_TEXT_TIERS} for
 * the measured reason (its light value is 4.40:1 on the raised surface, which is
 * the app's palette rather than something a replica value can fix honestly).
 */
export const REPLICA_TEXT_SURFACES: readonly TextSurface[] = [
  { role: "the app's canvas", chain: ["--color-canvas"] },
  { role: "the app's surface", chain: ["--color-surface"] },
  { role: "the app's raised surface", chain: ["--color-surface-raised"] },
];

/** A reading plus whether its colour is ranked, which only the walk uses. */
type RankedReading = ContrastReading & Pick<TextTier, "ranked">;

/** Everything measured, and everything wrong with it. */
export interface ContrastReport {
  readings: ContrastReading[];
  problems: string[];
}

/** The opaque colour a surface chain paints, or the reason it cannot be resolved. */
function resolveSurface(
  tokens: Record<string, string>,
  chain: readonly string[],
): { colour: Rgba } | { problem: string } {
  let painted = NOTHING_PAINTED;
  // The chain is declared outermost first, so it is composited from the bottom up.
  for (const property of [...chain].reverse()) {
    const value = tokens[property];
    if (value === undefined) return { problem: `${property} is not declared, so ${chain.join(" over ")} cannot be painted` };
    const colour = parseColour(value);
    if (!colour) return { problem: `${property} is "${value}", which this check cannot read as a colour` };
    painted = composite(colour, painted);
  }
  if (painted.a < FULLY_OPAQUE) {
    return { problem: `${chain.join(" over ")} never becomes opaque, so there is no pixel to measure text against` };
  }
  return { colour: painted };
}

/**
 * Measure every text weight on every surface, in both themes, and report what
 * fails: a ratio below AA, a missing or unreadable token, or two tiers that no
 * longer step.
 */
export function checkTextContrast(
  tokens: ThemeTokens,
  options: {
    minimum?: number;
    minimumGap?: number;
    /** Which weights to measure; the site's by default. */
    tiers?: readonly TextTier[];
    /** Which surfaces to measure them on; the site's by default. */
    surfaces?: readonly TextSurface[];
    /** Which filled controls to measure; the site's by default. */
    controls?: readonly ControlLabel[];
  } = {},
): ContrastReport {
  const minimum = options.minimum ?? AA_NORMAL_TEXT;
  const minimumGap = options.minimumGap ?? MINIMUM_TIER_GAP;
  const tiers = options.tiers ?? TEXT_TIERS;
  const surfaces = options.surfaces ?? TEXT_SURFACES;
  const controls = options.controls ?? CONTROL_LABELS;
  const readings: ContrastReading[] = [];
  const problems: string[] = [];

  for (const theme of ["dark", "light"] as const) {
    // `html.light` only overrides; anything it leaves alone is the browser's
    // inheritance from `:root`, and the check measures what the browser would.
    const declared = theme === "dark" ? tokens.root : { ...tokens.root, ...tokens.light };

    for (const surface of surfaces) {
      const resolved = resolveSurface(declared, surface.chain);
      if ("problem" in resolved) {
        problems.push(`${theme}: ${surface.role} cannot be measured — ${resolved.problem}`);
        continue;
      }
      const background = resolved.colour;
      const onThisSurface: RankedReading[] = [];

      for (const tier of tiers) {
        const value = declared[tier.property];
        if (value === undefined) {
          problems.push(`${theme}: the stylesheet does not declare ${tier.property}, so ${tier.role} is unchecked`);
          continue;
        }
        const colour = parseColour(value);
        if (!colour) {
          problems.push(`${theme}: ${tier.property} is "${value}", which this check cannot read as a colour`);
          continue;
        }
        const painted = composite(colour, background);
        const ratio = contrastRatio(painted, background);
        const reading: ContrastReading = {
          theme,
          tier: tier.property,
          surface: surface.role,
          value,
          rendered: formatColour(painted),
          background: formatColour(background),
          ratio,
        };
        readings.push(reading);
        onThisSurface.push({ ...reading, ranked: tier.ranked });

        if (ratio < minimum) {
          problems.push(
            `${theme}: ${tier.property} (${tier.role}) is ${value} on ${surface.role} — ${reading.rendered} on ` +
              `${reading.background} measures ${ratio.toFixed(2)}:1, below the ${minimum}:1 WCAG AA asks for normal text`,
          );
        }
      }

      for (let index = 1; index < onThisSurface.length; index += 1) {
        const stronger = onThisSurface[index - 1];
        const weaker = onThisSurface[index];
        // Only ranked colours form the hierarchy: the accent is a hue, and a gap
        // rule against it would be a claim about rank that a colour has none of.
        if (stronger.ranked === false || weaker.ranked === false) continue;
        const gap = stronger.ratio - weaker.ratio;
        if (gap < minimumGap) {
          problems.push(
            `${theme}: ${weaker.tier} (${weaker.ratio.toFixed(2)}:1) is not ${minimumGap} below ${stronger.tier} ` +
              `(${stronger.ratio.toFixed(2)}:1) on ${surface.role} — the gap is ${gap.toFixed(2)}, so the two weights read as one`,
          );
        }
      }
    }

    // A filled control is a pair, not a surface plus a weight: one ink on one fill.
    for (const control of controls) {
      const resolved = resolveSurface(declared, [control.fill]);
      if ("problem" in resolved) {
        problems.push(`${theme}: ${control.role} cannot be measured — ${resolved.problem}`);
        continue;
      }
      const background = resolved.colour;
      const value = declared[control.label];
      if (value === undefined) {
        problems.push(`${theme}: the stylesheet does not declare ${control.label}, so ${control.role} is unchecked`);
        continue;
      }
      const colour = parseColour(value);
      if (!colour) {
        problems.push(`${theme}: ${control.label} is "${value}", which this check cannot read as a colour`);
        continue;
      }
      const painted = composite(colour, background);
      const ratio = contrastRatio(painted, background);
      readings.push({
        theme,
        tier: control.label,
        surface: control.role,
        value,
        rendered: formatColour(painted),
        background: formatColour(background),
        ratio,
      });
      if (ratio < minimum) {
        problems.push(
          `${theme}: ${control.label} (the label on ${control.role}) is ${value} — ${formatColour(painted)} on ` +
            `${formatColour(background)} measures ${ratio.toFixed(2)}:1, below the ${minimum}:1 WCAG AA asks for normal text`,
        );
      }
    }
  }

  // A clean report that measured nothing is a broken check, not a passing one.
  if (readings.length === 0) problems.push("no text weight was measured at all, so a clean report would prove nothing");

  return { readings, problems };
}
