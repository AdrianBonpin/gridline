import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";
import { gzipSync } from "node:zlib";

/**
 * Reading the built site's real script graph, so a budget claim is a measurement.
 *
 * The two budgets the site states — the page's first-party JavaScript before any
 * interaction, and any single lazily loaded panel — are properties of what the
 * build emitted, not of the source. The difference between "this panel is
 * deferred" and "this panel is deferred but still reachable statically" is exactly
 * the kind of thing a component test cannot see, so both contract tests
 * (`background-field-contract.test.ts`, `panel-payload.test.ts`) walk the same
 * graph through this module.
 *
 * **Static and dynamic imports are read separately, on purpose.** A "shipped"
 * script is every module `/` loads before an interaction: the `<script src>` tags,
 * the island's `component-url` / `renderer-url` / `opts-url` entry points, and
 * everything those import **statically**. A chunk reached only by `import(...)` is
 * deliberately not in that set — that is what deferring means — and a panel's own
 * cost is measured by following the dynamic edges it adds.
 */

/** The file a built URL names, relative to `dist`. */
const fileOf = (dist: string, url: string) => join(dist, url.replace(/^\//, ""));

export function readChunk(dist: string, url: string): string {
  const file = fileOf(dist, url);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

/** Gzip bytes of one file on disk, with the exact call the budget is quoted from. */
export function gzipFile(path: string): number {
  return gzipSync(readFileSync(path)).length;
}

/** Gzip bytes of one built file, by served URL. */
export function gzipBytes(dist: string, url: string): number {
  return gzipFile(fileOf(dist, url));
}

/**
 * Every module specifier a built chunk names *statically*.
 *
 * `from "./x.js"` and the bare side-effect `import "./x.js"` are static;
 * `import("./x.js")` is not, and a regex that accepts both is how a lazily
 * imported chunk silently rejoins the initial payload on paper.
 */
const STATIC_IMPORT = /(?:\bfrom\b|\bimport\b)\s*["'](\.{1,2}\/[^"']+\.js)["']/g;

/** Every module specifier a built chunk loads on demand, quoted or as a template. */
const DYNAMIC_IMPORT = /\bimport\s*\(\s*[`'"](\.{1,2}\/[^`'"]+\.js)[`'"]/g;

const matches = (source: string, pattern: RegExp): string[] =>
  [...source.matchAll(pattern)].map((match) => match[1]);

/** The ES module imports a built chunk names statically, as served URLs. */
export function importsOf(dist: string, url: string): string[] {
  return matches(readChunk(dist, url), STATIC_IMPORT).map((specifier) =>
    posix.resolve(posix.dirname(url), specifier),
  );
}

/** The chunks a built chunk fetches with `import()`, as served URLs. */
export function dynamicImportsOf(dist: string, url: string): string[] {
  return matches(readChunk(dist, url), DYNAMIC_IMPORT).map((specifier) =>
    posix.resolve(posix.dirname(url), specifier),
  );
}

/**
 * Every first-party script `/` loads before an interaction: the `<script src>`
 * tags, the island's own `component-url` / `renderer-url` / `opts-url` module
 * graph, and anything those modules import statically.
 */
export function shippedScripts(dist: string, html: string): Set<string> {
  const roots = new Set<string>();
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
    if (match[1].startsWith("/")) roots.add(match[1]);
  }
  for (const match of html.matchAll(/\b(?:component|renderer|opts)-url=["']([^"']+)["']/gi)) {
    if (match[1].startsWith("/")) roots.add(match[1]);
  }
  return walk(dist, roots, false);
}

/**
 * One chunk and everything it loads, as served URLs.
 *
 * `onDemand` includes the chunks it fetches with `import(...)`, which is what a
 * panel costs the visitor when it is displayed: its own module, the parts it
 * statically shares, and any second seam inside it.
 */
export function chunkGraph(dist: string, entry: string, onDemand = false): Set<string> {
  return walk(dist, [entry], onDemand);
}

function walk(dist: string, roots: Iterable<string>, onDemand: boolean): Set<string> {
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const url = queue.pop() as string;
    if (seen.has(url) || !url.endsWith(".js")) continue;
    seen.add(url);
    queue.push(...importsOf(dist, url));
    if (onDemand) queue.push(...dynamicImportsOf(dist, url));
  }
  return seen;
}

/** Every JavaScript file the build emitted, as served URLs. */
export function emittedChunks(dist: string): string[] {
  const assets = join(dist, "_astro");
  if (!existsSync(assets)) return [];
  return readdirSync(assets)
    .filter((name) => name.endsWith(".js"))
    .map((name) => `/_astro/${name}`);
}
